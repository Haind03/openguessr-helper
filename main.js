// Phần 3: nối các phần còn lại với nhau.

const state = { open: false, loc: null, auto: false, hidden: false, hint: false };
const render = createPanel({ onAuto: toggleAuto });
const setAuto = createAuto();
const setHint = createHint();

function toggle() {
  state.open = !state.open;
  state.loc = readLocation();
  render(state);
}

function toggleHidden() {
  state.hidden = !state.hidden;
  render(state);
}

function toggleAuto() {
  state.auto = !state.auto;
  setAuto(state.auto);
  render(state);
}

function toggleHint() {
  state.hint = !state.hint;
  setHint(state.hint);
}

// Sang ván mới, game đổi src của iframe. Tự ẩn đáp án để bạn đoán trước.
function onFrameChange() {
  const next = readLocation();
  if (next?.lat === state.loc?.lat && next?.lng === state.loc?.lng) return;
  state.loc = next;
  state.open = false;
  render(state);
}

new MutationObserver(onFrameChange).observe(document.body, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["src"],
});

// Chế độ NMPZ không còn iframe, mỗi ván inject.js nghe được một tín hiệu mạng mới.
// location.js đăng ký nghe trước nên khi tới lượt đây thì tọa độ đã kịp cập nhật.
window.addEventListener("message", (event) => {
  if (event.source === window && event.data?.source === "ogh-net") onFrameChange();
});

document.addEventListener("keydown", (e) => {
  if (!e.altKey || e.repeat) return;
  const action = { KeyL: toggle, KeyA: toggleAuto, KeyH: toggleHidden, KeyP: toggleHint }[e.code];
  if (!action) return;
  e.preventDefault();
  action();
});
