// Phần 3: nối các phần còn lại với nhau.

const state = { open: false, loc: null, auto: false, hidden: false };
const render = createPanel({ onAuto: toggleAuto });
const setAuto = createAuto();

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

document.addEventListener("keydown", (e) => {
  if (!e.altKey || e.repeat) return;
  const action = { KeyL: toggle, KeyA: toggleAuto, KeyH: toggleHidden }[e.code];
  if (!action) return;
  e.preventDefault();
  action();
});
