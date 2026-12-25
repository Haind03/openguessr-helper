// Phần 1: đọc tọa độ. Không đụng tới giao diện.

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

// Nguồn phụ khi không có iframe (chế độ NMPZ): tin do inject.js nghe mạng gửi sang.
let batch = []; // 5 vị trí game vừa lấy, mỗi mục là [lat, lng, imageUrl]
let batchIndex = 0; // game tiêu từng mục của batch theo thứ tự, một mục mỗi ván
let searched = null; // tọa độ game vừa tra SingleImageSearch, một lần mỗi ván

window.addEventListener("message", (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (data?.source !== "ogh-net") return;
  if (data.type === "batch") {
    batch = data.locations;
    batchIndex = 0; // batch mới tới đúng lúc game tiêu mục đầu tiên
  }
  if (data.type === "search") searched = data.loc;
});

// inject.js chạy trước mình nên có thể đã gửi batch từ lúc trang vừa tải, xin gửi lại.
window.postMessage({ source: "ogh-net", type: "ogh-hello" }, "*");

// Màn hình kết quả biến mất là đã sang ván mới, batch tiêu thêm một mục.
// Map NMPZ có panoramaId nên game không tra theo tọa độ nữa, còn cách này để biết ván hiện tại là mục nào.
function watchRoundAdvance() {
  const holder = document.querySelector("#map-holder");
  if (!holder) return setTimeout(watchRoundAdvance, 500);
  let hadResult = false;
  new MutationObserver(() => {
    const hasResult = holder.classList.contains("map-holder-to-result");
    if (hadResult && !hasResult) batchIndex += 1;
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
  const hit = batch.find((l) => l[2] && (l[2] === shown || decodeURIComponent(l[2]) === decodeURIComponent(shown)));
  return usable(hit ?? []);
}

// Vị trí theo số ván đã chơi trong batch hiện tại.
function batchLocation() {
  return usable(batch[batchIndex] ?? []);
}

// Danh tính một ván: tọa độ cộng thêm ảnh đang hiện. Image Guessr có những ván
// khác nhau chung một tọa độ thành phố, chỉ lệch ảnh nên phải tính cả ảnh vào.
function roundKey() {
  const loc = readLocation();
  if (!loc) return null;
  const url = shownImage();
  return url ? `${loc.lat},${loc.lng}|${url}` : `${loc.lat},${loc.lng}`;
}

function readLocation() {
  for (const frame of document.querySelectorAll("iframe")) {
    const loc = parseLocation(frame.src);
    if (loc) return loc;
  }
  return matchImageLocation() ?? batchLocation() ?? usable([searched?.lat, searched?.lng]);
}
