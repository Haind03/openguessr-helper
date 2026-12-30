// Phần 0: chạy trong thế giới của trang (MAIN world) ngay từ document_start.
// Bọc fetch và WebSocket để nghe những gì game tự lộ ra, tuyệt đối không đụng game.
//
// - PUT /locations (chơi đơn): trả về 5 vị trí sắp chơi kèm additionalData
//   của từng ván (imageUrl cho Image Guessr, country cho Country Guessr,
//   panoramaId, heading, pitch...). Giữ nguyên cả object để dùng cho mọi chế độ.
// - SingleImageSearch (Google): custom viewer của NMPZ tra pano theo đúng
//   tọa độ ván hiện tại khi ván đó không có panoramaId.
// - PlaySocket (phòng multiplayer, đấu division, giải đấu): mở phòng thì báo
//   sang bên kia, và đọc luôn tin nhắn socket để lấy vị trí ván hiện tại.
//   NMPZ trong phòng không có iframe, World lại luôn kèm panoramaId nên
//   không có SingleImageSearch — vị trí chỉ nằm trong tin nhắn socket.
//
// Kết quả chuyển qua postMessage cho content script (location.js). Script này
// tải sớm hơn content script nên giữ lại bản sao cuối, khi nhận lời chào
// "ogh-hello" thì gửi lại để phía kia không lỡ tin đầu tiên.

const TAG = "ogh-net";
const nativeFetch = window.fetch.bind(window);
const NativeSocket = window.WebSocket;
let lastBatch = null;
let lastSearch = null;
let lastRoomLocation = null;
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
  if (lastRoomLocation) send({ type: "mploc", location: lastRoomLocation });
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

// ---- Decoder MessagePack nhỏ gọn -------------------------------------------
// PlaySocket mã hóa tin nhắn bằng MessagePack. Chỉ cần đọc ra số, chuỗi,
// mảng, object và null là đủ cho các tin playsocket thực tế gửi.

const textDecoder = new TextDecoder();

function decodeMsgpack(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 0;

  function str(length) {
    const text = textDecoder.decode(bytes.subarray(i, i + length));
    i += length;
    return text;
  }

  function array(length) {
    const out = [];
    for (let k = 0; k < length; k++) out.push(any());
    return out;
  }

  function map(length) {
    const out = {};
    for (let k = 0; k < length; k++) {
      const key = any();
      out[String(key)] = any();
    }
    return out;
  }

  function any() {
    const b = bytes[i++];
    if (b <= 0x7f) return b; // số dương nhỏ
    if (b >= 0xe0) return b - 0x100; // số âm nhỏ
    if (b >= 0x80 && b <= 0x8f) return map(b & 0x0f); // map nhỏ
    if (b >= 0x90 && b <= 0x9f) return array(b & 0x0f); // mảng nhỏ
    if (b >= 0xa0 && b <= 0xbf) return str(b & 0x1f); // chuỗi nhỏ
    switch (b) {
      case 0xc0: return null;
      case 0xc2: return false;
      case 0xc3: return true;
      case 0xc4: return str(bytes[i++]); // bin8, đọc như chuỗi bytes
      case 0xc5: { const length = view.getUint16(i); i += 2; return str(length); }
      case 0xc6: { const length = view.getUint32(i); i += 4; return str(length); }
      case 0xca: { const value = view.getFloat32(i); i += 4; return value; }
      case 0xcb: { const value = view.getFloat64(i); i += 8; return value; }
      case 0xcc: return bytes[i++];
      case 0xcd: { const value = view.getUint16(i); i += 2; return value; }
      case 0xce: { const value = view.getUint32(i); i += 4; return value; }
      case 0xcf: { const value = view.getBigUint64(i); i += 8; return Number(value); }
      case 0xd0: { const value = view.getInt8(i); i += 1; return value; }
      case 0xd1: { const value = view.getInt16(i); i += 2; return value; }
      case 0xd2: { const value = view.getInt32(i); i += 4; return value; }
      case 0xd3: { const value = view.getBigInt64(i); i += 8; return Number(value); }
      case 0xd9: return str(bytes[i++]);
      case 0xda: { const length = view.getUint16(i); i += 2; return str(length); }
      case 0xdb: { const length = view.getUint32(i); i += 4; return str(length); }
      case 0xdc: { const length = view.getUint16(i); i += 2; return array(length); }
      case 0xdd: { const length = view.getUint32(i); i += 4; return array(length); }
      case 0xde: { const length = view.getUint16(i); i += 2; return map(length); }
      case 0xdf: { const length = view.getUint32(i); i += 4; return map(length); }
      default:
        throw new Error("msgpack không hiểu byte " + b);
    }
  }

  return any();
}

// ---- Đọc vị trí ván từ tin nhắn PlaySocket ----------------------------------
// State của phòng là CRDT: mỗi key giữ danh sách thao tác, thao tác "set" mang
// nguyên giá trị. Lấy thao tác set có đồng hồ cao nhất là ra vị trí hiện tại.

function latestSetValue(ops) {
  let best = null;
  let bestClock = -1;
  for (const op of ops ?? []) {
    const data = op?.data;
    if (data?.type !== "set" || !Array.isArray(data.value)) continue;
    const clock = (op.vectorClock ?? []).reduce((sum, pair) => sum + (Number(pair?.[1]) || 0), 0);
    if (clock >= bestClock) {
      bestClock = clock;
      best = data.value;
    }
  }
  return best;
}

function extractRoomLocation(message) {
  try {
    if (message?.type === "property_updated" && message.update?.key === "location") {
      const data = message.update.operation?.data;
      return data?.type === "set" && Array.isArray(data.value) ? data.value : null;
    }
    const state = message?.type === "reconnected" ? message.roomData?.state : message?.state;
    if (!Array.isArray(state?.keyOperations)) return null;
    const entry = state.keyOperations.find((pair) => pair?.[0] === "location");
    return latestSetValue(entry?.[1]);
  } catch {
    return null;
  }
}

// ---- Bọc WebSocket ---------------------------------------------------------
// Vào phòng thì báo trạng thái, và nghe tin nhắn để lấy vị trí ván multiplayer.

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
        this.addEventListener("message", (event) => {
          try {
            const message = decodeMsgpack(new Uint8Array(event.data));
            const location = extractRoomLocation(message);
            if (Array.isArray(location) && Number.isFinite(location[0]) && Number.isFinite(location[1])) {
              lastRoomLocation = [location[0], location[1], location[2] ?? null];
              send({ type: "mploc", location: lastRoomLocation });
            }
          } catch {
            // Tin khác định dạng thì bỏ qua, không đụng game
          }
        });
      }
    } catch {
      // URL lạ thì coi như socket thường của trang
    }
  }
};
