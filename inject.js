// Phần 0: chạy trong thế giới của trang (MAIN world) ngay từ document_start.
// Ở chế độ NMPZ game bỏ iframe Street View, không còn src để đọc tọa độ,
// nên phần này bọc fetch để nghe 2 đường mạng game tự lộ vị trí:
// - PUT /locations: trả về 5 vị trí sắp chơi, kèm imageUrl từng ván Image Guessr
// - SingleImageSearch: custom viewer tra pano theo đúng tọa độ ván hiện tại
// Kết quả được chuyển qua postMessage cho content script (location.js).
// Script này tải sớm hơn content script nên giữ lại bản sao cuối, khi nhận
// lời chào "ogh-hello" thì gửi lại để phía kia không lỡ tin đầu tiên.

const TAG = "ogh-net";
const nativeFetch = window.fetch.bind(window);
let lastBatch = null;
let lastSearch = null;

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
});

window.fetch = async function (input, init) {
  const response = await nativeFetch(input, init);
  try {
    const url = new URL(input instanceof Request ? input.url : String(input));

    if (url.pathname.endsWith("/locations")) {
      const data = await response.clone().json();
      lastBatch = (data.locations ?? []).map((l) => [l[0], l[1], l[2]?.imageUrl ?? null]);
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
