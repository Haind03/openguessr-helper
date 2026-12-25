// Phần 5: chấm đen trên bản đồ đoán, nằm đúng vị trí thật để tự cắm ghim.
// Chấm không bắt chuột nên bấm gần nó, game vẫn nhận cú click và cắm ghim của bạn.

function createHint() {
  const dot = document.createElement("div");
  dot.id = "ogh-hint";
  Object.assign(dot.style, {
    position: "absolute",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background: "#000",
    border: "2px solid #fff",
    boxSizing: "border-box",
    boxShadow: "0 0 2px rgba(0, 0, 0, 0.8)",
    pointerEvents: "none",
    zIndex: "800",
    transform: "translate(-50%, -50%)",
    display: "none",
  });

  let running = false;

  // Bản đồ Leaflet trượt và phóng liên tục nên tính lại vị trí chấm mỗi khung hình.
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const map = document.querySelector("#map");
    const loc = inActiveRound() ? readLocation() : null;
    const point = map && loc && toScreen(loc);
    if (!point) {
      dot.style.display = "none";
      return;
    }
    const box = map.getBoundingClientRect();
    const x = point.x - box.left;
    const y = point.y - box.top;
    if (x < 0 || y < 0 || x > box.width || y > box.height) {
      dot.style.display = "none"; // vị trí đang ngoài tầm nhìn, thu nhỏ bản đồ để thấy lại
      return;
    }
    dot.style.display = "";
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
  }

  return function setHint(on) {
    if (on && !running) {
      document.querySelector("#map")?.append(dot);
      running = true;
      requestAnimationFrame(frame);
    } else if (!on && running) {
      running = false;
      dot.remove();
    }
  };
}
