/* global document, matchMedia */
const mock = document.querySelector(".mock");
const options = document.querySelector(".review-options");
const modeDescription = document.getElementById("mode-description");
const modal = document.getElementById("part-picker");
const modalButton = document.getElementById("add-part");
const sheet = document.getElementById("property-sheet");
const sheetButton = document.getElementById("open-properties");
const sceneStatus = document.getElementById("scene-status");
const sceneNext = document.getElementById("scene-next");
const sceneStop = document.getElementById("scene-stop");

const modeDescriptions = {
  starter: "어린이·입문 시안 · 글이 짧은 큰 버튼과 다음 행동을 먼저 표시합니다.",
  standard: "일반 시안 · 주요 조작과 작업 상태를 표시하고 필요할 때 속성을 펼칩니다.",
  expert: "전문가 시안 · 위치·좌표축과 상세 관찰·근거를 한 작업 공간에 표시합니다.",
};
const assemblyInstructions = {
  starter: "부품을 고르고, 원하는 자리로 옮겨 보세요.",
  standard: "부품을 추가하거나 선택한 부품을 끌어 배치하세요.",
  expert: "선택한 부품을 배치하고 상대 좌표·회전축은 속성에서 확인하세요.",
};
const sceneStates = {
  ready: { title: "준비", detail: "이 로켓으로 장면을 시작할 수 있어요.", action: "발사 시작", next: "countdown" },
  countdown: { title: "카운트다운", detail: "발사가 곧 시작돼요.", action: "진행 상태 보기", next: "running" },
  running: { title: "가상 장면 재생 중", detail: "발사에서 다음 장면으로 움직이고 있어요.", action: "일시정지", next: "paused" },
  paused: { title: "일시정지", detail: "멈춘 곳에서 다시 이어 볼 수 있어요.", action: "계속 보기", next: "running" },
  finished: { title: "장면 종료", detail: "이 로켓의 발사 장면을 다시 볼 수 있어요.", action: "다시 보기", next: "countdown" },
};

let currentScene = "ready";
function displayScene(state) {
  currentScene = state;
  const view = sceneStates[state];
  sceneStatus.querySelector("strong").textContent = view.title;
  sceneStatus.querySelector("p").textContent = view.detail;
  sceneNext.textContent = view.action;
  sceneStop.hidden = state === "ready" || state === "finished";
}

function useScreen(screen, focus = false) {
  const input = options.querySelector('input[name="screen"][value="' + screen + '"]');
  input.checked = true;
  mock.querySelectorAll("[data-pane]").forEach(pane => { pane.hidden = pane.dataset.pane !== screen; });
  mock.querySelectorAll(".mock-navigation [data-go]").forEach(button => {
    if (button.dataset.go === screen) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (focus) {
    const title = mock.querySelector('[data-pane="' + screen + '"] h3');
    title.tabIndex = -1;
    title.focus();
  }
}

options.addEventListener("change", event => {
  const { name, value } = event.target;
  if (name === "screen") useScreen(value);
  if (name === "layout") mock.dataset.layout = value;
  if (name === "level") {
    mock.dataset.level = value;
    modeDescription.textContent = modeDescriptions[value];
    document.getElementById("assembly-instruction").textContent = assemblyInstructions[value];
  }
});

for (const button of mock.querySelectorAll("[data-go]")) {
  button.addEventListener("click", () => useScreen(button.dataset.go, true));
}

modalButton.addEventListener("click", () => {
  modal.returnValue = "";
  modal.dataset.sheet = mock.dataset.layout === "mobile" || matchMedia("(max-width: 710px)").matches;
  modal.showModal();
});
sheetButton.addEventListener("click", () => {
  sheet.dataset.sheet = "true";
  sheet.showModal();
});
sheet.addEventListener("close", () => sheetButton.focus());
modal.addEventListener("close", () => {
  const part = modal.returnValue;
  if (part) {
    for (const label of document.querySelectorAll("[data-selected-name]")) label.textContent = part;
    const art = mock.querySelector(".assembly-art");
    art.setAttribute("aria-label", part + " 선택. 이동, 회전, 크기 조절 위치를 표시한 시안.");
    art.dataset.part = part;
    document.getElementById("part-status").textContent = "선택한 부품 · " + part;
  }
  modalButton.focus();
});
const targets = mock.querySelectorAll("[data-target]");
for (const button of targets) {
  button.addEventListener("click", () => {
    for (const target of targets) target.setAttribute("aria-pressed", String(target === button));
    document.getElementById("launch-source").textContent = button.dataset.target === "mine" ? "내 로켓 · 현재 외형" : "기본 예제 · 가상 장면";
    displayScene("ready");
  });
}
sceneNext.addEventListener("click", () => displayScene(sceneStates[currentScene].next));
sceneStop.addEventListener("click", () => {
  displayScene("finished");
  sceneNext.focus();
});
