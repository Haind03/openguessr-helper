// Phần 1: đọc tọa độ và nhận diện chế độ chơi. Không đụng tới giao diện.
//
// Nguồn tọa độ theo thứ tự tin cậy, ván nào có nguồn tốt hơn thì dùng nguồn đó:
// 1. src của iframe Street View (chế độ thường, Meta Guessr, Country Guessr,
//    Image Guessr đều vẫn có iframe này nằm dưới lớp phủ của mình).
// 2. Ảnh đang hiện trên màn hình khớp với mục nào trong batch (Image Guessr).
// 3. SingleImageSearch game vừa tra cho ván NMPZ không có panoramaId.
// 4. mploc nghe từ PlaySocket: vị trí ván trong phòng multiplayer (NMPZ trong
//    phòng không iframe, World luôn kèm panoramaId nên không có nguồn 3).
// 5. Batch theo số ván đã chơi (Country Guessr, NMPZ có panoramaId).
//    Chỉ dùng khi đang chơi đơn, phòng multiplayer không tiêu batch này.
// Sang ván mới (màn kết quả đóng lại) thì bỏ nguồn 3 và batch tiêu thêm một mục.

// Nhận src của iframe Street View, trả về { lat, lng } hoặc null.
function parseLocation(src) {
  let url;
  try {
    url = new URL(src);
  } catch {
    return null; // src rỗng hoặc không phải URL
  }
  if (!url.hostname.endsWith("google.com") || !url.pathname.startsWith("/maps/embed")) return null;

  const parts = (url.searchParams.get("location") ?? "").split(",");
  if (parts.length !== 2 || parts.some((p) => p.trim() === "")) return null;

  const [lat, lng] = parts.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat === 0 && lng === 0) return null; // game để tạm 0,0 khi chưa tải ván
  return { lat, lng };
}

// Tin do inject.js nghe mạng gửi sang.
let batch = []; // 5 vị trí game vừa lấy, mỗi mục là [lat, lng, additionalData]
let batchIndex = 0; // game tiêu từng mục của batch theo thứ tự, một mục mỗi ván
let searched = null; // tọa độ game vừa tra SingleImageSearch, chỉ dùng trong ván đó
let roomLocation = null; // [lat, lng, additionalData] nghe từ PlaySocket, chỉ có trong phòng
let withOthers = false; // đang có phòng multiplayer (PlaySocket)

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (data?.source !== "ogh-net") return;
  if (data.type === "batch") {
    batch = data.locations;
    batchIndex = 0; // batch mới tới đúng lúc game tiêu mục đầu tiên
    searched = null; // tọa độ tra của ván cũ hết giá trị
  }
  if (data.type === "search") searched = data.loc;
  if (data.type === "mploc") roomLocation = data.location; // phòng vừa đổi vị trí ván
  if (data.type === "live") {
    withOthers = data.on;
    if (!withOthers) roomLocation = null; // rời phòng thì bỏ dữ liệu của phòng
  }
});

// inject.js chạy trước mình nên có thể đã gửi tin từ lúc trang vừa tải, xin gửi lại.
window.postMessage({ source: "ogh-net", type: "ogh-hello" }, "*");

// Màn hình kết quả đóng lại là đã sang ván mới: batch tiêu thêm một mục,
// tọa độ SingleImageSearch của ván cũ cũng bỏ đi. Ván trong phòng multiplayer
// không tiêu batch của chơi đơn.
function watchRoundAdvance() {
  const holder = document.querySelector("#map-holder");
  if (!holder) return setTimeout(watchRoundAdvance, 500);
  let hadResult = false;
  new MutationObserver(() => {
    const hasResult = holder.classList.contains("map-holder-to-result");
    if (hadResult && !hasResult) {
      if (!withOthers) batchIndex += 1;
      searched = null;
    }
    hadResult = hasResult;
  }).observe(holder, { attributes: true, attributeFilter: ["class"] });
}
watchRoundAdvance();

// Ảnh Wikimedia đang hiện trên màn hình (Image Guessr mỗi ván một ảnh riêng).
function shownImage() {
  const el = document.querySelector(".image-guessr-image, .image-guessr-background");
  return el && /url\(["']?([^"')]+)["']?\)/.exec(el.style.backgroundImage)?.[1];
}

function usable([lat, lng]) {
  return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { lat, lng } : null;
}

// Ảnh nào trùng mục nào trong batch thì mục đó chính là ván hiện tại.
function matchImageLocation() {
  const shown = shownImage();
  if (!shown) return null;
  const hit = batch.find((l) => {
    const url = l[2]?.imageUrl;
    return url && (url === shown || decodeURIComponent(url) === decodeURIComponent(shown));
  });
  return usable(hit ?? []);
}

// Vị trí theo số ván đã chơi trong batch hiện tại.
function batchLocation() {
  if (withOthers) return null; // phòng multiplayer không tiêu batch của chơi đơn
  return usable(batch[batchIndex] ?? []);
}

// Mã nước ISO của ván Country Guessr: additionalData của mục batch khi chơi đơn,
// additionalData trong tin nhắn socket khi ở phòng.
function roundCountry() {
  if (withOthers) return roomLocation?.[2]?.country ?? null;
  return batch[batchIndex]?.[2]?.country ?? null;
}

// Bảng tên vùng game dùng riêng cho cờ (getCountryName của game có bảng này).
const flagRegionNames = {
  EsCt: "Catalonia",
  EsGa: "Galicia",
  EsPv: "Basque Country",
  GbEng: "England",
  GbNir: "Northern Ireland",
  GbSct: "Scotland",
  GbWls: "Wales",
};

let regionNames;
// Tên nước như game hiển thị: y hệt getCountryName của game (bảng vùng riêng
// trước, Intl.DisplayNames sau) để so khớp nút cờ không bao giờ lệch chuỗi.
function countryName(code) {
  if (!code) return null;
  const iso = String(code).toUpperCase();
  const region = Object.entries(flagRegionNames).find(([key]) => key.toUpperCase() === iso);
  if (region) return region[1];
  try {
    regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    const name = regionNames.of(iso);
    return name === iso ? null : name;
  } catch {
    return null;
  }
}

// Danh tính một ván: tọa độ, cộng ảnh đang hiện (Image Guessr có những ván
// khác nhau chung một tọa độ thành phố) và mã nước (Country Guessr đổi nước
// mỗi ván, phải tính vào để không nhầm ván cũ).
function roundKey() {
  const loc = readLocation();
  if (!loc) return null;
  const parts = [`${loc.lat},${loc.lng}`];
  const url = shownImage();
  if (url) parts.push(url);
  const code = roundCountry();
  if (code) parts.push(code);
  return parts.join("|");
}

function readLocation() {
  for (const frame of document.querySelectorAll("iframe")) {
    const loc = parseLocation(frame.src);
    if (loc) return loc;
  }
  // Trong phòng, mploc từ socket là nguồn chính (NMPZ không iframe, không tra
  // SingleImageSearch vì World luôn kèm panoramaId).
  return matchImageLocation() ?? usable([searched?.lat, searched?.lng]) ?? usable(roomLocation ?? []) ?? batchLocation();
}

// Cho auto.js: đang ở phòng với người khác thì không tự chọn.
function isWithOthers() {
  return withOthers;
}
