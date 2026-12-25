// Phần 4: tự cắm ghim lệch ngẫu nhiên 100 - 200 km và submit.

const STABLE_MS = 1500; // tọa độ phải đứng yên chừng này mới bấm, tránh dùng nhầm tọa độ ván trước
const PIN_ZOOM = 7; // zoom đủ để cắm ghim chính xác quanh điểm thật
const OFFSET_MIN_KM = 0.1; // ghim gần sát vị trí thật, chỉ lệch 100 - 500 m
const OFFSET_MAX_KM = 0.5;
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

// Mỗi ô ảnh bản đồ có x, y, z trong URL. Biết ô đó nằm đâu trên màn hình là suy ra được mọi điểm khác.
function toScreen(loc) {
  for (const tile of document.querySelectorAll("#map .leaflet-tile-loaded")) {
    const num = (k) => Number(tile.src.match(new RegExp(`[?&]${k}=(\\d+)`))?.[1] ?? NaN);
    const [x, y, z] = [num("x"), num("y"), num("z")];
    const box = tile.getBoundingClientRect();
    if ([x, y, z].some(Number.isNaN) || Math.abs(box.width - 256) > 0.5) continue; // bỏ qua ô đang co giãn
    const p = project(loc);
    return { x: box.left + (p.x * 2 ** z - x) * box.width, y: box.top + (p.y * 2 ** z - y) * box.height, zoom: z };
  }
  return null;
}

function fire(EventType, name, point, extra) {
  const init = { bubbles: true, cancelable: true, view: window, clientX: point.x, clientY: point.y, ...extra };
  document.querySelector("#map").dispatchEvent(new EventType(name, init));
}

// Lăn chuột giả ngay tại điểm cần tới, bản đồ sẽ phóng to quanh điểm đó. Sau mỗi lần thì tính lại vị trí.
async function placePin(loc, stillValid) {
  for (let i = 0; i < 12; i++) {
    const point = toScreen(loc);
    if (point?.zoom >= PIN_ZOOM) break;
    if (point) fire(WheelEvent, "wheel", point, { deltaY: -400 });
    await sleep(500);
    if (!stillValid()) return false;
  }
  await sleep(200);
  const point = toScreen(loc);
  if (!point) return false;
  fire(MouseEvent, "click", point);
  return true;
}

function inActiveRound() {
  return (
    document.querySelector("#confirm-button") !== null &&
    !document.querySelector(".map-holder-to-result") // đang ở màn hình kết quả
  );
}

function createAuto() {
  let timer = null;
  let key = null; // tọa độ gốc đang theo dõi
  let since = 0;
  let doneKey = null; // ván đã submit
  let busy = false;

  async function tick() {
    if (busy) return;
    const loc = inActiveRound() ? readLocation() : null;
    const nextKey = loc && roundKey(); // kể cả ảnh để phân biệt các ván chung tọa độ
    if (nextKey !== key) {
      key = nextKey;
      since = Date.now();
    }
    if (!key || key === doneKey || Date.now() - since < STABLE_MS) return;

    const targetLoc = offsetLocation(loc); // tính tọa độ lệch 100 - 200 km cho ván này
    const run = timer;
    const stillValid = () => {
      const now = readLocation();
      return timer === run && inActiveRound() && now?.lat === loc.lat && now?.lng === loc.lng;
    };
    busy = true;
    try {
      if (!(await placePin(targetLoc, stillValid))) return; // bản đồ chưa tải xong, lần sau thử lại
      await sleep(400);
      if (!stillValid()) return;
      document.querySelector("#confirm-button").click();
      doneKey = nextKey;
    } finally {
      busy = false;
    }
  }

  return function setAuto(on) {
    clearInterval(timer);
    timer = on ? setInterval(tick, 300) : null;
    key = doneKey = null;
  };
}