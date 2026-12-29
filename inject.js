// Phần 0: chạy trong thế giới của trang (MAIN world) ngay từ document_start.
// Bọc fetch và WebSocket để nghe những gì game tự lộ ra, tuyệt đối không đụng game.
//
// - PUT /locations (chơi đơn): trả về 5 vị trí sắp chơi kèm additionalData
//   của từng ván (imageUrl cho Image Guessr, country cho Country Guessr,
//   panoramaId, heading, pitch...). Giữ nguyên cả object để dùng cho mọi chế độ.
// - SingleImageSearch (Google): custom viewer của NMPZ tra pano theo đúng
//   tọa độ ván hiện tại khi ván đó không có panoramaId.
// - WebSocket tới /socket (PlaySocket): phòng multiplayer, đấu division, giải
//   đấu. Còn phòng thì báo sang bên kia để tạm dừng tự chọn, không chơi với người khác.
//
// Kết quả chuyển qua postMessage cho content script (location.js). Script này
// tải sớm hơn content script nên giữ lại bản sao cuối, khi nhận lời chào
// "ogh-hello" thì gửi lại để phía kia không lỡ tin đầu tiên.

const TAG = "ogh-net";
const nativeFetch = window.fetch.bind(window);
const NativeSocket = window.WebSocket;
let lastBatch = null;
let lastSearch = null;
let liveSockets = 0;

function send(message) {
  window.postMessage({ source: TAG, ...message }, "*");
}

async function readBody(input, init) {
  if (init?.body) return init.body;
  if (input instanceof Request) return input.clone().text();
  return null;
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.data?.source !== TAG) return;
  if (event.data.type !== "ogh-hello") return;
  if (lastBatch) send({ type: "batch", locations: lastBatch });
  if (lastSearch) send({ type: "search", loc: lastSearch });
  send({ type: "live", on: liveSockets > 0 });
});

window.fetch = async function (input, init) {
  const response = await nativeFetch(input, init);
  try {
    const url = new URL(input instanceof Request ? input.url : String(input));

    if (url.pathname.endsWith("/locations")) {
      const data = await response.clone().json();
      lastBatch = (data.locations ?? []).map((l) => [l[0], l[1], l[2] ?? null]);
      send({ type: "batch", locations: lastBatch });
    } else if (url.hostname === "maps.googleapis.com" && url.pathname.includes("SingleImageSearch")) {
      const arr = JSON.parse((await readBody(input, init)) ?? "[]");
      const lat = arr?.[1]?.[0]?.[2];
      const lng = arr?.[1]?.[0]?.[3];
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        lastSearch = { lat, lng };
        send({ type: "search", loc: lastSearch });
      }
    }
  } catch {
    // Nghe hỏng thì thôi, tuyệt đối không làm ảnh hưởng game
  }
  return response;
};

// PlaySocket: vào phòng với người khác thì báo trạng thái sang content script.
window.WebSocket = class extends NativeSocket {
  constructor(url, protocols) {
    super(url, protocols);
    try {
      const target = new URL(String(url), location.href);
      if (target.hostname.endsWith("openguessr.com") && target.pathname === "/socket") {
        liveSockets += 1;
        send({ type: "live", on: true });
        this.addEventListener("close", () => {
          liveSockets = Math.max(0, liveSockets - 1);
          if (!liveSockets) send({ type: "live", on: false });
        });
      }
    } catch {
      // URL lạ thì coi như socket thường của trang
    }
  }
};
