// Phần 3: nối các phần còn lại với nhau.

const state = { open: false, loc: null, auto: false, hidden: false, country: null, live: false };
const render = createPanel({ onAuto: toggleAuto });
const setAuto = createAuto();

function refreshLocation() {
  state.loc = readLocation();
  state.country = countryName(roundCountry());
  state.live = isWithOthers();
}

function renderState() {
  render(state);
}

function toggle() {
  refreshLocation();
  state.open = !state.open;
  renderState();
}

function toggleHidden() {
  state.hidden = !state.hidden;
  renderState();
}

function toggleAuto() {
  state.auto = !state.auto;
  setAuto(state.auto);
  refreshLocation();
  renderState();
}

// Sang ván mới, game đổi src của iframe. Tự ẩn đáp án để bạn đoán trước.
function onFrameChange() {
  const next = readLocation();
  const nextCountry = countryName(roundCountry());
  if (next?.lat === state.loc?.lat && next?.lng === state.loc?.lng && nextCountry === state.country) return;
  state.loc = next;
  state.country = nextCountry;
  state.live = isWithOthers();
  state.open = false;
  renderState();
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

// Country Guessr đổi ván mà iframe vẫn y nguyên src, nghe thêm lúc màn kết quả
// đóng lại để biết đã sang ván mới và ẩn đáp án của ván cũ.
function watchResultClose() {
  const holder = document.querySelector("#map-holder");
  if (!holder) return setTimeout(watchResultClose, 500);
  let hadResult = false;
  new MutationObserver(() => {
    const hasResult = holder.classList.contains("map-holder-to-result");
    if (hadResult && !hasResult) onFrameChange();
    hadResult = hasResult;
  }).observe(holder, { attributes: true, attributeFilter: ["class"] });
}
watchResultClose();

document.addEventListener("keydown", (e) => {
  if (!e.altKey || e.repeat) return;
  const action = { KeyL: toggle, KeyA: toggleAuto, KeyH: toggleHidden }[e.code];
  if (!action) return;
  e.preventDefault();
  action();
});
