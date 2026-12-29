// Phần 2: giao diện. Đặt trong Shadow DOM để CSS của game và của mình không lẫn nhau.

const PANEL_HTML = `
  <style>
    .box { position: fixed; top: 80px; left: 16px; z-index: 2147483647; width: min(340px, calc(100vw - 32px));
           font: 14px/1.4 system-ui, sans-serif; color: #f4f4f5; }
    button { font: inherit; color: inherit; cursor: pointer; border: 0; box-sizing: border-box; border-radius: 10px;
             padding: 9px 14px; background: #27272a; }
    .copy:hover { background: #3f3f46; }
    /* Nút chỉ là chấm 8px, vùng bấm vẫn rộng 20px. Đổi độ mờ ở opacity. */
    .auto { width: 20px; height: 20px; padding: 6px; border-radius: 50%; background: #71717a content-box; opacity: 0.35; }
    .auto[aria-pressed="true"] { background-color: #22c55e; }
    .auto:hover, .auto:focus-visible { padding: 3px; opacity: 1; }
    button:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
    .body { margin-top: 8px; padding: 12px; border-radius: 14px; background: #18181b; }
    .body[hidden] { display: none; }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .coords { font-variant-numeric: tabular-nums; }
    iframe { display: block; width: 100%; height: 240px; margin-top: 10px; border: 0; border-radius: 8px; }
    iframe[hidden] { display: none; }
  </style>
  <div class="box">
    <button class="auto" aria-pressed="false" aria-label="Tự chọn" title="Tự chọn: Tắt (Alt+A)"></button>
    <div class="body" hidden>
      <div class="row">
        <span class="coords"></span>
        <button class="copy">Sao chép</button>
      </div>
      <iframe class="map" title="Bản đồ vị trí" hidden></iframe>
    </div>
  </div>`;

function createPanel({ onAuto }) {
  const host = document.createElement("div");
  host.id = "ogh-root";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = PANEL_HTML;
  document.body.append(host);

  const $ = (selector) => root.querySelector(selector);
  const copy = $(".copy");
  $(".auto").addEventListener("click", onAuto);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($(".coords").textContent);
      copy.textContent = "Đã chép";
    } catch {
      copy.textContent = "Không chép được";
    }
    setTimeout(() => (copy.textContent = "Sao chép"), 1200);
  });

  // Vẽ lại toàn bộ theo trạng thái. Muốn thêm tính năng hiển thị thì sửa ở đây.
  return function render({ open, loc, auto, hidden, country, live }) {
    host.style.display = hidden ? "none" : "";
    $(".auto").title = live
      ? auto
        ? "Tự chọn: Bật, tạm dừng trong phòng multiplayer (Alt+A)"
        : "Tự chọn: Tắt (Alt+A)"
      : auto
        ? "Tự chọn: Bật (Alt+A)"
        : "Tự chọn: Tắt (Alt+A)";
    $(".auto").setAttribute("aria-pressed", String(auto));
    $(".body").hidden = !open;
    if (!open) return;

    $(".coords").textContent = loc
      ? `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}${country ? ` — ${country}` : ""}`
      : "Chưa có ván nào";
    copy.hidden = !loc;
    const map = $(".map");
    map.hidden = !loc;
    const src = loc ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}&z=4&output=embed` : "about:blank";
    if (map.src !== src) map.src = src; // tránh tải lại bản đồ khi không đổi
  };
}
