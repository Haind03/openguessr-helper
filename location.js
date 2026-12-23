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

function readLocation() {
  for (const frame of document.querySelectorAll("iframe")) {
    const loc = parseLocation(frame.src);
    if (loc) return loc;
  }
  return null;
}
