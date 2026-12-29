// Phần 4: tự chọn đáp án cho đủ mọi chế độ chơi rồi submit.
//
// Bản đồ (Street View, NMPZ, Image Guessr, Meta Guessr): cắm ghim lệch ngẫu nhiên
// 100 - 500 m rồi submit, đủ điểm gần tối đa mà không ghim đúng tọa độ gốc.
// Cắm ghim bằng chính hệ ô ảnh (tile) của game. Ô làm mốc phải là ô đang hiện
// trong khung bản đồ — ô nằm ngoài khung có thể là bản sao thế giới ở mép đường
// đổi ngày, lấy làm mốc thì ghim lệch nguyên một vòng Trái Đất (game tính điểm
// bằng hiệu kinh độ thô, không tự cuộn về ±180 độ). Cắm xong còn soi lại marker
// game vừa đặt có đúng chỗ chưa, đúng mới bấm Guess — không bao giờ submit ghim lệch.
//
// Country Guessr không có bản đồ: bấm thẳng nút cờ đúng nước trong 6 lựa chọn,
// xác nhận bằng màn hình kết quả hiện lên mới coi như xong.

const STABLE_MS = 1500; // tọa độ phải đứng yên chừng này mới bấm, tránh dùng nhầm tọa độ ván trước
const PIN_ZOOM = 7; // zoom đủ để nhìn thấy ghim rơi xuống sát vị trí thật
const OFFSET_MIN_KM = 0.1; // ghim gần sát vị trí thật, chỉ lệch 100 - 500 m
const OFFSET_MAX_KM = 0.5;
const MARKER_TOL_PX = 3; // ghim được chấp nhận nếu lệch mục tiêu chừng này pixel (sai số vẽ marker)
const MAX_PIN_ATTEMPTS = 3; // cắm lại bao nhiêu lần trước khi chịu, bỏ qua ván chứ không submit ghim lệch
const COUNTRY_WAIT_MS = 700; // chờ game nhận nút cờ bấm xong bao lâu thì thử lại
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Tạo tọa độ mới cách vị trí gốc từ minKm đến maxKm theo một hướng ngẫu nhiên
function offsetLocation({ lat, lng }, minKm = OFFSET_MIN_KM, maxKm = OFFSET_MAX_KM) {
  const R = 6371; // bán kính Trái Đất (km)
  const distKm = minKm + Math.random() * (maxKm - minKm);
  const bearing = Math.random() * 2 * Math.PI; // góc phương vị ngẫu nhiên (rad)
  const d = distKm / R;

  const lat1 = (lat * Math.PI) / 180;
  const lng1 = (lng * Math.PI) / 180;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

  // Chuẩn hóa kinh độ về [-180, 180]
  const normLng = ((((lng2 * 180) / Math.PI) + 540) % 360) - 180;
  return { lat: (lat2 * 180) / Math.PI, lng: normLng };
}

// Đổi lat/lng ra vị trí trên thế giới Web Mercator, mỗi trục từ 0 đến 1.
function project({ lat, lng }) {
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
}

// Đọc chỉ số x, y, z từ URL ô ảnh của game (Google tiles).
function tileParams(tile) {
  const num = (k) => Number(tile.src.match(new RegExp(`[?&]${k}=(\\d+)`))?.[1] ?? NaN);
  return { x: num("x"), y: num("y"), z: num("z") };
}

// Các ô ảnh đang hiện trong khung bản đồ, đã qua kiểm tra hợp lệ.
function visibleTiles() {
  const map = document.querySelector("#map");
  if (!map) return null;
  const mapRect = map.getBoundingClientRect();
  if (mapRect.width <= 0 || mapRect.height <= 0) return null;

  const tiles = [];
  for (const tile of map.querySelectorAll(".leaflet-tile-loaded")) {
    const { x, y, z } = tileParams(tile);
    if ([x, y, z].some(Number.isNaN)) continue;
    const box = tile.getBoundingClientRect();
    if (Math.abs(box.width - 256) > 0.5) continue; // ô đang co giãn lúc zoom
    if (box.right < mapRect.left || box.left > mapRect.right) continue; // ô ngoài khung
    if (box.bottom < mapRect.top || box.top > mapRect.bottom) continue;
    tiles.push({ box, x, y, z });
  }
  return { mapRect, tiles };
}

// Chọn một ô làm mốc để quy đổi tọa độ ra màn hình. Ưu tiên ô nằm cùng "band"
// với điểm cần cắm (cùng chỉ số x sau khi cuộn về một vòng thế giới) rồi mới tới
// ô giữa khung. Bản đồ gần đường đổi ngày hiện đồng thời cả ô thật lẫn bản sao
// thế giới, lấy nhầm ô bản sao thì ghim lệch nguyên một vòng Trái Đất.
function mapAnchor(loc) {
  const view = visibleTiles();
  if (!view?.tiles.length) return null;
  const rectCx = (view.mapRect.left + view.mapRect.right) / 2;
  const rectCy = (view.mapRect.top + view.mapRect.bottom) / 2;
  const wantX = Math.floor(project(loc).x * 2 ** view.tiles[0].z);

  let best = null;
  let bestDist = Infinity;
  let bestMatching = null;
  let bestMatchingDist = Infinity;
  for (const tile of view.tiles) {
    const cx = (tile.box.left + tile.box.right) / 2 - rectCx;
    const cy = (tile.box.top + tile.box.bottom) / 2 - rectCy;
    const dist = cx * cx + cy * cy;
    if (dist < bestDist) {
      bestDist = dist;
      best = tile;
    }
    if (tile.x === wantX && dist < bestMatchingDist) {
      bestMatchingDist = dist;
      bestMatching = tile;
    }
  }
  return bestMatching ?? best;
}

// Biết ô đó nằm đâu trên màn hình là suy ra được mọi điểm khác.
function anchorPoint(anchor, loc) {
  const p = project(loc);
  const scale = 2 ** anchor.z;
  return {
    x: anchor.box.left + (p.x * scale - anchor.x) * anchor.box.width,
    y: anchor.box.top + (p.y * scale - anchor.y) * anchor.box.height,
    zoom: anchor.z,
  };
}

function toScreen(loc) {
  const anchor = mapAnchor(loc);
  return anchor && anchorPoint(anchor, loc);
}

function fire(target, EventType, name, point, extra) {
  const init = { bubbles: true, cancelable: true, view: window, clientX: point.x, clientY: point.y, ...extra };
  target.dispatchEvent(new EventType(name, init));
}

// Lăn chuột giả ngay tại điểm cần tới, bản đồ sẽ phóng to quanh điểm đó.
// Sau mỗi lần thì tính lại vị trí. Điểm có nằm ngoài khung bản đồ cũng không
// sao: Leaflet vẫn xử lý, phóng mãi điểm đó cũng lọt vào khung.
async function placePin(target, stillValid) {
  for (let i = 0; i < 12; i++) {
    const point = toScreen(target);
    if (point?.zoom >= PIN_ZOOM) break;
    if (point) fire(document.querySelector("#map"), WheelEvent, "wheel", point, { deltaY: -400 });
    await sleep(500);
    if (!stillValid()) return false;
  }
  await sleep(200);
  const point = toScreen(target);
  if (!point) return false; // ô ảnh chưa tải xong, lần sau thử lại
  fire(document.querySelector("#map"), MouseEvent, "click", point);
  return true;
}

// Soi lại marker ghim game vừa đặt có nằm đúng chỗ định cắm chưa.
// So ngay trên màn hình nên mọi thứ cuộn co giãn chung thì không sao.
async function verifyPin(target) {
  const deadline = Date.now() + 1200;
  while (Date.now() < deadline) {
    const anchor = mapAnchor(target);
    const pins = [...document.querySelectorAll("#map img.leaflet-marker-icon[src*='player_pin']")];
    if (anchor && pins.length) {
      const want = anchorPoint(anchor, target);
      const box = pins[pins.length - 1].getBoundingClientRect();
      const got = { x: box.left + 17.5, y: box.top + 34 }; // iconAnchor của pin game
      if (Math.abs(want.x - got.x) <= MARKER_TOL_PX && Math.abs(want.y - got.y) <= MARKER_TOL_PX) return true;
    }
    await sleep(100);
  }
  return false;
}

// Đang ở màn chính của game (không phải menu, không phải màn kết quả).
function inMenu() {
  const overlay = document.querySelector(".fullscreen-navigation-overlay");
  return Boolean(overlay && overlay.style.display !== "none");
}

// Một ván đang chơi: có chỗ để đặt đáp án và không phải menu / màn kết quả.
// Country Guessr không có nút Guess, chỗ đặt đáp án là 6 nút cờ.
function inActiveRound() {
  if (document.querySelector(".map-holder-to-result")) return false; // màn kết quả
  if (inMenu()) return false;
  return Boolean(document.querySelector("#confirm-button") || document.querySelector(".country-guessr-holder"));
}

function inCountryRound() {
  return Boolean(document.querySelector(".country-guessr-holder"));
}

// Trên màn hình dọc, game thu bản đồ lại và nút Guess đổi thành nút "Map".
// Phải bấm nút đó thì bản đồ mới mở ra để cắm ghim được.
function expandMapIfCollapsed() {
  const button = document.querySelector("#confirm-button");
  if (!button || button.textContent.trim() !== "Map") return false;
  button.click();
  return true;
}

// Country Guessr: tìm đúng nút cờ trong 6 lựa chọn. Tên trên nút do game cắt
// ngắn trên 17 ký tự nên phải cắt y hệt rồi mới so. Tên mà khớp nhiều hơn một
// nút, hoặc batch chưa khớp nút nào, thì thôi không bấm bừa.
function countryButton(code) {
  const name = countryName(code);
  if (!name) return null;
  const shown = name.length > 17 ? name.slice(0, 14) + "..." : name;
  const tags = [...document.querySelectorAll(".country-guessr-holder .country-guessr-tag")].filter(
    (tag) => tag.textContent === shown
  );
  return tags.length === 1 ? tags[0].closest(".country-guessr-holder") : null;
}

async function pickCountry() {
  const button = countryButton(roundCountry());
  if (!button) return false; // chưa đọc được mã nước của ván này, đợi lần sau
  const box = button.getBoundingClientRect();
  const point = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  for (let attempt = 0; attempt < MAX_PIN_ATTEMPTS; attempt++) {
    fire(button, MouseEvent, "click", point); // bấm xong game tự chấm luôn
    for (let waited = 0; waited < COUNTRY_WAIT_MS; waited += 100) {
      if (document.querySelector(".map-holder-to-result")) return true; // game đã nhận đáp án
      await sleep(100);
    }
  }
  return false;
}

function createAuto() {
  let timer = null;
  let key = null; // danh tính ván đang theo dõi
  let since = 0;
  let doneKey = null; // ván đã submit
  let stuckKey = null; // ván thử hết lần vẫn chưa cắm được, để dành ván sau
  let busy = false;

  async function tick() {
    if (busy) return;
    if (!inActiveRound()) {
      key = null;
      return;
    }
    const nextKey = roundKey(); // kể cả ảnh và mã nước để không nhầm ván chung tọa độ
    if (nextKey !== key) {
      key = nextKey;
      since = Date.now();
    }
    if (!key || key === doneKey || key === stuckKey || Date.now() - since < STABLE_MS) return;
    if (isWithOthers()) return; // đang ở phòng với người khác, chỉ luyện tập một mình

    busy = true;
    try {
      const run = timer;
      const stillValid = () => timer === run && inActiveRound() && roundKey() === key;

      // Country Guessr: chọn nước xong game tự submit, xác nhận bằng màn kết quả.
      if (inCountryRound()) {
        if (await pickCountry()) doneKey = key;
        else stuckKey = key; // bấm mãi không ăn, bỏ qua ván này
        return;
      }

      // Các chế độ có bản đồ: cắm ghim lệch nhỏ, soi lại rồi mới submit.
      if (expandMapIfCollapsed()) return; // tick sau bản đồ đã mở ra
      const target = offsetLocation(readLocation()); // tính tọa độ lệch 100 - 500 m cho ván này
      for (let attempt = 0; attempt < MAX_PIN_ATTEMPTS; attempt++) {
        if (!(await placePin(target, stillValid))) return; // bản đồ chưa sẵn sàng, lần sau thử lại
        await sleep(400);
        if (!stillValid()) return;
        if (await verifyPin(target)) {
          document.querySelector("#confirm-button")?.click();
          doneKey = key;
          return;
        }
        // ghim chưa đúng chỗ: tính lại vị trí rồi cắm lại
      }
      stuckKey = key; // cắm mãi vẫn lệch, bỏ qua ván này chứ không submit ghim sai
    } finally {
      busy = false;
    }
  }

  return function setAuto(on) {
    clearInterval(timer);
    timer = on ? setInterval(tick, 300) : null;
    key = doneKey = stuckKey = null;
  };
}
