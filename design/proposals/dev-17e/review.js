/* global document, window, location, history, Path2D, HTMLInputElement, setTimeout, clearTimeout, requestAnimationFrame, cancelAnimationFrame, HTMLElement, getComputedStyle */
const { reviewCopy, reviewLayouts } = window;
const routes = [
  ["home", "home", "home"], ["projects", "folder", "more"], ["vehicle", "rocket", "vehicle"],
  ["parts", "tools", "vehicle"], ["section", "layers", "vehicle"], ["physics", "sliders", "experiment"],
  ["environment", "globe", "experiment"], ["spaceport", "site", "vehicle"], ["control", "play", "control"],
  ["cameras", "camera", "control"], ["space", "space", "control"], ["recovery", "return", "control"],
  ["history", "history", "more"], ["experiment", "science", "experiment"], ["analysis", "graph", "experiment"],
  ["compare", "compare", "experiment"], ["replay", "play", "more"], ["export", "file", "more"],
  ["library", "book", "experiment"], ["settings", "sliders", "more"],
];
const knownRoutes = new Set(routes.map(([key]) => key));
const icons = {
  rocket: "M12 3C8 6 7 11 9 17h6c2-6 1-11-3-14ZM9 13l-4 4v2l4-2m6-4 4 4v2l-4-2m-4 3 1 2 1-2M12 8h.02",
  home: "M3 10l9-7 9 7v10h-6v-6H9v6H3z",
  folder: "M3 6h7l2 2h9v11H3z",
  tools: "M14 6l4 4m-2-6 4 4-9 9-5 1 1-5zM5 7l2-2m12 14 1-1",
  layers: "M3 9l9-5 9 5-9 5zM3 13l9 5 9-5M3 17l9 5 9-5",
  sliders: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18m-9-9c5 5 5 13 0 18-5-5-5-13 0-18Z",
  site: "M3 20h18M4 17h15M8 17V6h8v11M6 9h12m-8 3h4",
  play: "M8 5v14l12-7z", pause: "M9 5v14M15 5v14",
  camera: "M3 6h13v12H3zM16 10l5-3v10l-5-3",
  space: "M12 3v7m0 4v7M3 12h7m4 0h7M5 5l3 3m8 8 3 3M19 5l-3 3m-8 8-3 3",
  return: "M9 7l-5 5 5 5m-5-5h11a4 4 0 0 1 4 4v3",
  history: "M3 12a9 9 0 1 1 9 9M3 7v5h5m4-5v6l4 2",
  science: "M7 4h10M9 4v6l-5 8v2h16v-2l-5-8V4M7 15h10",
  graph: "M4 4v16h16M7 16l4-5 4 2 5-6",
  compare: "M4 20V6m0 14h16M8 16l4-7 5 3 3-4M8 19l4-4 5 2 3-3",
  file: "M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6",
  book: "M3 5h8v14H3zm10 0h8v14h-8z",
  more: "M5 12h.1m6.9 0h.1m6.9 0h.1",
  plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  check: "M4 12l5 5 10-11",
  info: "M12 8h.01M12 11v6M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z",
  rotate: "M8 5a8 8 0 1 1-3 8M4 6v5h5",
  scale: "M7 17 17 7m-6 0h6v6M5 11v8h8",
  copy: "M8 8h12v12H8zM5 16H4V4h12v1",
  trash: "M4 6h16M7 6l1 14h8l1-14M10 3h4m-4 7v6m4-6v6",
  undo: "M9 5l-5 5 5 5m-5-5h10q5 0 5 6v2",
  redo: "M15 5l5 5-5 5m5-5H10q-5 0-5 6v2",
  target: "M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M12 9v6m-3-3h6",
  pin: "M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0ZM12 10h.01",
  close: "M6 6l12 12M18 6 6 18",
  hand: "M7 12V7q0-3 2-2v6m0-4V5q2-3 3 0v6m0-4q2-3 3 0v4m0-2q2-3 3 0v5q0 6-6 6-4 0-6-5l-2-3q0-2 3 0Z",
  stop: "M6 6h12v12H6z",
  image: "M4 5h16v14H4zM5 16l5-5 4 4 2-2 4 4M15 8h.01",
  table: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
  sun: "M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1m0-12-1 1M7 17l-1 1M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  download: "M12 4v11m-4-4 4 4 4-4M4 16v4h16v-4",
};
const kinds = ["nose", "body", "fin", "pod"];
const state = {
  route: knownRoutes.has(location.hash.slice(1)) ? location.hash.slice(1) : "vehicle",
  locale: "ko", level: "standard", frame: "desktop", theme: "dark", selected: 2,
  parts: [
    { id: 1, kind: "nose", x: 50, y: 27, angle: 0, scale: 1 },
    { id: 2, kind: "body", x: 50, y: 47, angle: 0, scale: 1 },
    { id: 3, kind: "fin", x: 39, y: 61, angle: 0, scale: 1 },
    { id: 4, kind: "fin", x: 61, y: 61, angle: 0, scale: 1, mirrored: true },
  ],
  view: { x: 0, y: 0, zoom: 1 },
  placing: false, saved: false, dirty: false, undo: [], redo: [], launchSource: "example",
  phase: "ready", remaining: 3, shape: "appearance", section: "inside", environment: "earth",
  facility: "pad", camera: "cameraSide", results: "graph", format: "fileImage", replayAt: 0, replaying: false,
};
const localeOrder = ["ko", "en", "ja", "zh-Hans", "zh-Hant"];
const preview = document.getElementById("workspace");
const surface = document.getElementById("surface");
const shellNav = document.getElementById("app-nav");
const sheet = document.getElementById("sheet");
const route = document.getElementById("route");
const saveStatus = document.getElementById("save-state");
const productButtons = [["home", "home", "home"], ["vehicle", "rocket", "build"], ["control", "play", "watch"], ["experiment", "science", "science"]];
const maxParts = 12;
const viewLimit = { min: 0.7, max: 2.1 };
let nextId = 5;
let launchTimer;
let sheetOpener;
let activePointer;
let previewFrame = null;
const pointers = new Map();
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const text = key => reviewCopy[key][localeOrder.indexOf(state.locale)];
const icon = name => '<span class="glyph" aria-hidden="true" data-icon="' + name + '"><canvas width="48" height="48"></canvas></span>';
const button = (glyph, key, action, value = "", css = "", extra = "") =>
  '<button class="control ' + css + '" type="button" data-action="' + action + '" data-value="' + value + '"' + extra + '>' +
  icon(glyph) + '<span>' + text(key) + '</span></button>';
const link = (glyph, key, target, css = "") =>
  '<a class="control ' + css + '" href="#' + target + '" data-go="' + target + '">' + icon(glyph) + '<span>' + text(key) + '</span></a>';

function paintIcons(scope) {
  for (const node of scope.querySelectorAll("[data-icon]")) {
    let canvas = node.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = 48; canvas.height = 48;
      node.append(canvas);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 24, 24);
    ctx.strokeStyle = getComputedStyle(node).color;
    ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.stroke(new Path2D(icons[node.dataset.icon]));
  }
}

function partArt(kind) {
  return '<span class="part-art part-' + kind + '" aria-hidden="true"></span>';
}

function art(view) {
  const rocket = '<span class="drawing-rocket">' + partArt("nose") + partArt("body") + partArt("fin") + partArt("fin") + '</span>';
  const scene = {
    rocket, shape: '<span class="solo-part">' + partArt("body") + '</span>',
    launch: rocket + '<i class="haunch"></i><i class="launch-pad"></i>',
    ground: rocket + '<i class="haunch"></i><i class="launch-pad"></i>',
    recovery: '<i class="parachute"></i><i class="water"></i><i class="return-pod"></i>',
    cutaway: rocket + '<i class="inner-part"></i>',
    apart: '<span class="drawing-rocket">' + partArt("nose") + partArt("body") + partArt("fin") + partArt("pod") + '</span>',
    orbit: '<i class="planet-disc"></i><i class="orbit-path"></i>' + partArt("pod"),
    planet: '<i class="planet-disc"></i><i class="orbit-path"></i>',
    science: '<i class="science-track"></i><i class="science-ball"></i><i class="force-arrow"></i>',
    motion: '<i class="science-track"></i><i class="science-ball"></i><i class="force-arrow"></i>',
    pushArt: '<i class="science-track"></i><i class="science-ball"></i><i class="force-arrow"></i>',
    air: '<i></i><i></i><i></i>',
    top: '<i class="site-map"></i><i class="map-pad"></i>',
    facility: '<i class="site-map"></i><i class="map-pad"></i><i class="map-shed"></i>',
    station: '<i class="site-map"></i><i class="map-shed"></i><i class="map-window"></i>',
    plot: '<i class="plot-line"></i>',
    comparePlot: '<i class="plot-line"></i><i class="plot-alt"></i>',
    timeline: '<i class="timeline-line"></i><i></i><i></i><i></i>',
    report: '<i class="report-paper"></i>',
    offline: '<i class="offline-screen">' + icon("download") + '</i>',
  };
  return '<div class="illustration art-' + view + '" aria-hidden="true">' + scene[view] + '</div>';
}

function panelHeader(key) {
  return '<h3>' + text(key) + '</h3>';
}

function boardPieces() {
  return state.parts.map(part => {
    const chosen = part.id === state.selected;
    return '<button class="piece" type="button" draggable="false" data-part="' + part.id + '" data-kind="' + part.kind +
      '" aria-label="' + text(part.kind) + '" aria-pressed="' + chosen + '"' + (part.mirrored ? ' data-mirror="true"' : "") +
      ' style="' + partPosition(part) + '">' + partArt(part.kind) + '</button>';
  }).join("");
}
function partPosition(part) {
  return "--x:" + part.x + "%;--y:" + part.y + "%;--angle:" + part.angle + "deg;--scale:" + part.scale;
}
function boardHandles(part) {
  return '<div class="outline" aria-hidden="true" data-kind="' + part.kind + '" style="' + partPosition(part) +
    '"><i></i><i></i><i></i><i></i></div>' +
    ['rotate', 'size'].map(action => '<button type="button" class="handle handle-' + action + '" data-handle="' + action +
      '" data-kind="' + part.kind + '" style="' + partPosition(part) + '" aria-label="' + text(action) + '">' +
      icon(action === "rotate" ? "rotate" : "scale") + '</button>').join("");
}
function selectedPart() {
  return state.parts.find(part => part.id === state.selected);
}
function precisionEditor(part) {
  if (!part) return "";
  return '<details class="extra precision"><summary>' + text("precision") + '</summary><p>' + text("relative") + '</p>' +
    '<div class="numbers">' +
    [["x", "X"], ["y", "Y"], ["angle", "°"], ["scale", "×"]].map(([field, label]) =>
      '<label>' + label + '<input type="number" data-field="' + field + '" step="' + (field === "scale" ? "0.1" : "1") +
      '" value="' + Number(part[field].toFixed(2)) + '"></label>').join("") + '</div></details>';
}
function assembly() {
  const part = selectedPart();
  const drawing = '<div class="board" aria-label="' + text("board") + '" role="region" tabindex="0"><div class="camera-layer">' +
    boardPieces() + (part ? boardHandles(part) : "") + '</div>' +
    (!state.parts.length ? '<p class="board-empty">' + text("emptyBoard") + '</p>' : "") +
    '<span class="board-axis" aria-hidden="true">Y<br>↑ └ → X</span></div>';
  const tray = '<aside class="tray">' + panelHeader("partsTray") + '<div class="part-grid">' + kinds.map(kind => {
    const chosen = part?.kind === kind;
    const addable = state.parts.length < maxParts;
    return '<button class="part-card" type="button" ' + (addable ? 'draggable="true"' : 'disabled') +
      ' data-action="add" data-value="' + kind + '" aria-label="' + text("add") + ' · ' + text(kind) +
      '" data-chosen="' + chosen + '">' + partArt(kind) + '<strong>' + text(kind) + '</strong><span>' +
      icon(chosen ? "check" : "plus") + text(chosen ? "selected" : addable ? "available" : "limit") + '</span></button>';
  }).join("") + '</div><p class="tray-tip">' + text("pick") + '</p></aside>';
  const view = '<div class="assembly-view">' + drawing + '<div class="board-tools">' +
    button("minus", "zoomOut", "zoom", "-") + button("plus", "zoomIn", "zoom", "+") + button("target", "fit", "fit") +
    button("pin",state.placing ? "cancel" : "tapPlace","place","",state.placing ? "is-current" : "",part ? "" : " disabled") +
    '<span class="board-hint">' + icon(state.placing ? "pin" : "hand") + text(state.placing ? "tapHint" : state.level === "starter" ? "dragShort" : "drag") +
    '</span></div></div>';
  const edit = '<aside class="part-tools"><div class="selection-header">' + icon(part ? "check" : "target") +
    '<strong role="status">' + (part ? text(part.kind) + ' · ' + text("selected") : text("emptyBoard")) + '</strong></div>' +
    '<div class="tool-grid">' +
    [["rotate","rotate","rotate"],["scale","size","size"],["copy","duplicate","duplicate"],["trash","delete","remove"]].map(([glyph,key,action]) =>
      button(glyph,key,action,"","",part ? "" : " disabled")).join("") +
    '</div>' + precisionEditor(part) + '<details class="extra optional"><summary>' + text("details") + '</summary><p>' + text("pan") +
    '</p>' + link("layers", "section", "section") + link("tools", "parts", "parts") + '</details></aside>';
  return '<div class="assembly-workflow"><div class="assembly-grid">' + tray + view + edit + '</div><div class="work-actions">' +
    button("undo","undo","undo","","",state.undo.length ? "" : " disabled") +
    button("redo","redo","redo","","",state.redo.length ? "" : " disabled") + button("folder","save","save") +
    '<div class="work-secondary">' + button("plus","blank","blank") + '</div></div></div>';
}

function launch(scenery) {
  const live = ["countdown", "playing", "paused"].includes(state.phase);
  const phase = state.phase === "blocked" ? "recoveryHint" : state.phase;
  const labels = { ready: "startLaunch", countdown: "pause", playing: "pause", paused: "resume", finished: "again", blocked: "add" };
  const current = labels[state.phase];
  const primary = current === "add" ? link("plus","add","vehicle","primary") :
    button(current === "pause" ? "pause" : "play",current,"launch-action","","primary");
  return '<div class="launch-grid"><div class="launch-workspace"><div class="launch-picture" data-phase="' + state.phase +
    '" role="img" aria-label="' + text("virtual") + '">' + art(scenery) +
    '<div class="scene-stamp">' + icon("play") + text("virtual") + '</div>' +
    (state.phase === "countdown" ? '<strong class="counter" aria-hidden="true">' + state.remaining + '</strong>' : "") +
    '</div><div class="launch-transport"><div class="phase-indicator" role="status">' + icon(state.phase === "blocked" ? "info" : "check") +
    '<div><strong>' + text(phase) + (state.phase === "countdown" ? ' · ' + state.remaining : "") +
    '</strong>' + (state.phase === "blocked" ? '<p>' + text("needsPart") + '</p>' : "") + '</div></div>' +
    '<div class="launch-actions">' + primary + (live ? button("stop","stop","stop") : "") + '</div></div></div>' +
    '<aside class="launch-side">' + panelHeader("choice") + '<div class="source-options">' +
    [["rocket","myRocket","mine"],["play","example","example"]].map(([glyph,key,value]) =>
      button(glyph,key,"launch-source",value,state.launchSource === value ? "is-current" : "",' aria-pressed="' + (state.launchSource === value) + '"')).join("") +
    '</div><details class="extra" ' + (state.level === "expert" ? "open" : "") + '><summary>' + text("events") +
    '</summary><ol class="event-list"><li>' + text("countdown") + '</li><li>' + text("playing") + '</li><li>' + text("finished") +
    '</li></ol></details><div class="context-links">' + link("camera","cameras","cameras") + link("science","experiment","experiment") +
    '</div></aside></div>';
}

const layouts = reviewLayouts({ text, icon, button, link, art, state, assembly, launch });
function updateSavedStatus() {
  const key = state.saved ? "saved" : state.dirty ? "edited" : "localSample";
  saveStatus.innerHTML = icon(state.saved ? "check" : state.dirty ? "info" : "folder") + '<span>' + text(key) + '</span>';
  paintIcons(saveStatus);
}
function saveFocus() {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !surface.contains(active)) return null;
  return { action: active.dataset.action, value: active.dataset.value, part: active.dataset.part, handle: active.dataset.handle };
}
function applyFocus(focus) {
  if (!focus) return;
  const found = [...surface.querySelectorAll("[data-action], [data-part], [data-handle]")].find(node =>
    (focus.action && node.dataset.action === focus.action && node.dataset.value === focus.value) ||
    (focus.part && node.dataset.part === focus.part) || (focus.handle && node.dataset.handle === focus.handle));
  if (found && !found.disabled) found.focus({ preventScroll: true });
  else surface.querySelector("h2").focus({ preventScroll: true });
}
function paintView(board) {
  const layer = board.querySelector(".camera-layer");
  const { x, y, zoom } = state.view;
  layer.style.transform = "translate(" + x + "%," + y + "%) scale(" + zoom + ")";
}
function render({ keepFocus = true } = {}) {
  const focus = keepFocus ? saveFocus() : null;
  document.documentElement.dataset.theme = state.theme;
  preview.dataset.frame = state.frame; preview.dataset.level = state.level;
  preview.lang = state.locale;
  route.value = state.route;
  shellNav.setAttribute("aria-label", text("navigation"));
  const [, , group] = routes.find(row => row[0] === state.route);
  shellNav.innerHTML = productButtons.map(([target,glyph,key]) => link(glyph,key,target,group === target ? "is-current" : "")).join("") +
    button("more","more","menu","",group === "more" ? "is-current" : "",' aria-haspopup="dialog"');
  if (group !== "more") shellNav.querySelector(".is-current").setAttribute("aria-current", "true");
  surface.dataset.route = state.route;
  surface.innerHTML = layouts[state.route]();
  const precision = surface.querySelector(".precision");
  if (precision && state.level === "expert") precision.open = true;
  const board = surface.querySelector(".board");
  if (board) paintView(board);
  updateSavedStatus();
  paintIcons(shellNav); paintIcons(surface); paintIcons(document.querySelector(".review-top")); paintIcons(document.querySelector(".app-brand"));
  applyFocus(focus);
}
function navigate(target, focus = false) {
  if (state.route === target) return;
  if (sheet.open) sheet.close();
  state.route = target;
  surface.scrollTop = 0;
  history.pushState(null, "", "#" + target);
  render({keepFocus: false});
  if (focus) surface.querySelector("h2").focus({preventScroll: true});
}
function notify(key) {
  openSheet(key, '<p>' + text("liveOnlyPreview") + '</p>', "close");
}
function openSheet(title, content, start = "close") {
  sheetOpener = document.activeElement;
  sheet.lang = state.locale;
  sheet.dataset.frame = state.frame;
  sheet.setAttribute("aria-labelledby","sheet-title");
  sheet.innerHTML = '<header><h2 id="sheet-title">' + text(title) + '</h2>' + button("close","close","close","","quiet") + '</header><div class="sheet-content">' + content + '</div>';
  paintIcons(sheet);
  sheet.showModal();
  const choice = sheet.querySelector('[data-action="' + start + '"]');
  if (choice) choice.focus();
}
function openIndex() {
  const content = '<div class="screen-index">' + routes.map(([key,glyph]) => link(glyph,key,key,key === state.route ? "is-current" : "")).join("") + '</div>';
  openSheet("more", content);
}
function confirmChoice(kind) {
  const single = kind === "remove";
  openSheet(single ? "confirmRemove" : "blankQuestion", '<div class="sheet-actions">' +
    button("return","cancel","close") + button("trash","delete",single ? "delete" : "clear","","primary") + '</div>');
  sheet.querySelector(".sheet-actions button").focus();
}
function snapshot() {
  return { parts: state.parts.map(part => ({ ...part })), selected: state.selected };
}
function changeParts(parts, selected) {
  state.undo.push(snapshot());
  if (state.undo.length > 24) state.undo.shift();
  state.redo.length = 0;
  state.parts = parts; state.selected = selected; state.dirty = true; state.saved = false; state.placing = false;
  render();
}
function restore(from, to) {
  if (!state[from].length) return;
  state[to].push(snapshot());
  Object.assign(state, state[from].pop());
  state.dirty = true; state.saved = false; state.placing = false;
  render();
}
function addPart(kind, at) {
  if (!kinds.includes(kind) || state.parts.length >= maxParts) return;
  const id = nextId++;
  const placement = at ?? { x: 68 + state.parts.length % 3 * 5, y: 42 };
  changeParts([...state.parts,{ id, kind, x: clamp(placement.x,12,88), y: clamp(placement.y,13,87), angle: 0, scale: 1 }], id);
}
function duplicatePart(part) {
  if (state.parts.length >= maxParts) return;
  const id = nextId++;
  changeParts([...state.parts,{ ...part, id, x:clamp(part.x+8,12,88), y:clamp(part.y+6,13,87) }],id);
}
function replacePart(changedPart) {
  changeParts(state.parts.map(part => part.id === changedPart.id ? changedPart : part), changedPart.id);
}
function choosePart(id) {
  if (state.selected === id) return;
  state.selected = id; state.placing = false;
  render({keepFocus:false});
  surface.querySelector('.piece[data-part="' + id + '"]').focus({preventScroll: true});
}
function scheduleScene() {
  clearTimeout(launchTimer);
  if (state.phase === "countdown") {
    launchTimer = setTimeout(() => {
      state.remaining--;
      if (!state.remaining) state.phase = "playing";
      renderScene(); scheduleScene();
    }, 650);
  } else if (state.phase === "playing") {
    launchTimer = setTimeout(() => { state.phase = "finished"; renderScene(); }, 2550);
  }
}
function renderScene() {
  if (state.route === "control" || state.route === "recovery") render();
}
function startScene() {
  state.remaining = 3;
  state.phase = state.launchSource === "mine" && !state.parts.length ? "blocked" : "countdown";
  render(); scheduleScene();
}
function setSource(source) {
  if (state.launchSource === source) return;
  state.launchSource = source; state.phase = "ready"; clearTimeout(launchTimer);
  render();
}
function launchCommand() {
  if (["countdown","playing"].includes(state.phase)) {
    state.pausedAt = state.phase; state.phase = "paused"; clearTimeout(launchTimer); render();
  } else if (state.phase === "paused") {
    state.phase = state.pausedAt; render(); scheduleScene();
  } else {
    startScene();
  }
}
function updateOption(option, setting) {
  state[option] = setting;
  render();
}
function runAction(action, value) {
  const part = selectedPart();
  switch (action) {
    case "menu": return openIndex();
    case "close": return sheet.close();
    case "route": return navigate(value,true);
    case "notice": return notify(value);
    case "add": return addPart(value);
    case "rotate": if (part) replacePart({ ...part, angle: (part.angle + 15) % 360 }); return;
    case "size": return openSheet("size", '<div class="sheet-actions">' + button("minus","shrink","shrink") + button("plus","grow","grow","","primary") + '</div>');
    case "grow":
    case "shrink":
      if (part) replacePart({ ...part, scale: clamp(part.scale + (action === "grow" ? 0.1 : -0.1), 0.55, 1.8) });
      return;
    case "duplicate": return part && duplicatePart(part);
    case "remove":
    case "blank": return confirmChoice(action);
    case "delete": sheet.close(); return changeParts(state.parts.filter(part => part.id !== state.selected), null);
    case "clear": sheet.close(); return changeParts([], null);
    case "undo": return restore("undo", "redo");
    case "redo": return restore("redo", "undo");
    case "save": state.saved = true; state.dirty = false; return updateSavedStatus();
    case "place": state.placing = !state.placing; return render();
    case "zoom": state.view.zoom = clamp(state.view.zoom * (value === "+" ? 1.15 : 1 / 1.15), viewLimit.min, viewLimit.max); return paintView(surface.querySelector(".board"));
    case "fit": state.view = { x: 0,y: 0,zoom: 1 }; return paintView(surface.querySelector(".board"));
    case "example": state.launchSource = "example"; navigate("control",true); return startScene();
    case "my-launch":
      setSource("mine");
      if (state.phase === "blocked" && state.parts.length) state.phase = "ready";
      return navigate("control",true);
    case "launch-source": return setSource(value);
    case "launch-action": return launchCommand();
    case "stop":
      state.phase = "finished"; clearTimeout(launchTimer); render();
      surface.querySelector('[data-action="launch-action"]').focus(); return;
    case "experiment": state.experimentDone = true; return render();
    case "setting": return updateOption(...value.split("/"));
    case "replay": state.replaying = !state.replaying; return render();
    case "theme": return document.getElementById("theme").focus();
    case "locale": return document.getElementById("locale").focus();
  }
}

function position(event, board, view = state.view) {
  const rect = board.getBoundingClientRect();
  return {
    x: 50 + (100 * (event.clientX - rect.left) / rect.width - 50 - view.x) / view.zoom,
    y: 50 + (100 * (event.clientY - rect.top) / rect.height - 50 - view.y) / view.zoom,
  };
}
function movement(event, board) {
  const rect = board.getBoundingClientRect();
  return { x: 100 * (event.clientX - activePointer.clientX) / rect.width, y: 100 * (event.clientY - activePointer.clientY) / rect.height };
}
function drawTemporary(board, part) {
  if (previewFrame !== null) cancelAnimationFrame(previewFrame);
  previewFrame = requestAnimationFrame(() => {
    previewFrame = null;
    const selector = '.piece[data-part="' + part.id + '"]' + (state.selected === part.id ? ", .outline, .handle" : "");
    for (const node of board.querySelectorAll(selector)) node.style.cssText = partPosition(part);
  });
}
function refreshHighlight(board, part) {
  for (const el of board.querySelectorAll(".outline,.handle")) el.remove();
  for (const piece of board.querySelectorAll(".piece")) piece.setAttribute("aria-pressed", String(Number(piece.dataset.part) === part.id));
  board.querySelector(".camera-layer").insertAdjacentHTML("beforeend",boardHandles(part));
  paintIcons(board);
}
function beginPinch(board) {
  const [a,b] = pointers.values();
  if (previewFrame !== null) { cancelAnimationFrame(previewFrame); previewFrame = null; }
  if (activePointer?.part) {
    const node = board.querySelector('.piece[data-part="' + activePointer.part.id + '"]');
    node.style.cssText = partPosition(activePointer.part);
    refreshHighlight(board,activePointer.part);
  }
  activePointer = { kind: "pinch", distance: Math.hypot(a.x - b.x,a.y - b.y), view: { ...state.view },
    clientX: (a.x+b.x)/2, clientY: (a.y+b.y)/2 };
}
function beginPointer(event) {
  const board = event.target.closest(".board");
  if (!board || event.button !== 0) return;
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  board.setPointerCapture(event.pointerId);
  if (pointers.size === 2) { beginPinch(board); return; }
  if (pointers.size !== 1) return;
  const node = event.target.closest("[data-part]");
  const handle = event.target.closest("[data-handle]");
  const part = node ? state.parts.find(part => part.id === Number(node.dataset.part)) : handle ? selectedPart() : null;
  const kind = part ? handle?.dataset.handle ?? "move" : "pan";
  activePointer = { board, id:event.pointerId, clientX:event.clientX, clientY:event.clientY, kind, part, view:{ ...state.view } };
  if (state.placing && selectedPart()) {
    activePointer.kind = "position";
    activePointer.part = selectedPart();
  } else if (part && part.id !== state.selected) {
    state.selected = part.id;
    refreshHighlight(board,part);
  }
}
function movePointer(event) {
  if (!pointers.has(event.pointerId) || !activePointer) return;
  const board = event.target.closest(".board");
  if (!board) return;
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const input = activePointer;
  if (input.kind === "pinch") {
    if (pointers.size < 2) return;
    const [a,b] = pointers.values();
    const delta = movement({clientX:(a.x+b.x)/2,clientY:(a.y+b.y)/2},board);
    state.view = { x: clamp(input.view.x+delta.x,-55,55), y: clamp(input.view.y+delta.y,-55,55),
      zoom: clamp(input.view.zoom * Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,input.distance),viewLimit.min,viewLimit.max) };
    paintView(board); return;
  }
  if (event.pointerId !== input.id || input.kind === "position") return;
  const distance = Math.hypot(event.clientX - input.clientX,event.clientY - input.clientY);
  if (distance < 4 && !input.moved) return;
  input.moved = true;
  const dx = movement(event,board);
  if (input.kind === "pan") {
    state.view.x = clamp(input.view.x+dx.x,-55,55); state.view.y = clamp(input.view.y+dx.y,-55,55);
    paintView(board); return;
  }
  const part = input.part;
  const point = position(event,board);
  switch (input.kind) {
    case "move":
      input.updated = { ...part, x: clamp(part.x+dx.x/state.view.zoom,12,88), y: clamp(part.y+dx.y/state.view.zoom,13,87) };
      break;
    case "rotate":
      input.updated = { ...part, angle: Math.round(Math.atan2(point.y-part.y,point.x-part.x)*180/Math.PI+90) };
      break;
    case "size":
      input.updated = { ...part, scale: clamp(part.scale+(dx.x+dx.y)/26,0.55,1.8) };
      break;
  }
  drawTemporary(board,input.updated);
}
function endPointer(event, cancelled = false) {
  if (!pointers.delete(event.pointerId) || !activePointer) return;
  const input = activePointer;
  if (input.kind === "pinch") {
    if (!pointers.size) activePointer = null;
    return;
  }
  if (input.id !== event.pointerId) return;
  activePointer = null;
  if (previewFrame !== null) { cancelAnimationFrame(previewFrame); previewFrame = null; }
  const box = input.board.getBoundingClientRect();
  const outside = event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
  if (cancelled || (outside && input.kind !== "pan")) {
    if (input.kind === "pan") state.view = input.view;
    render();
  } else if (input.kind === "position") {
    const drop = position(event,input.board);
    replacePart({ ...input.part, x:clamp(drop.x,12,88),y:clamp(drop.y,13,87) });
  } else if (input.updated) {
    replacePart(input.updated);
  } else if (input.part) {
    render({keepFocus:false});
    const target = surface.querySelector(input.kind === "move" ? '.piece[data-part="' + input.part.id + '"]' :
      '[data-handle="' + (input.kind === "size" ? "size" : "rotate") + '"]');
    target.focus({preventScroll:true});
  }
}
function keyboardBoard(event) {
  if (event.key === "Escape" && (state.placing || activePointer)) {
    event.preventDefault();
    state.placing = false;
    if (activePointer?.kind === "pan") state.view = activePointer.view;
    activePointer = null; pointers.clear();
    if (previewFrame !== null) { cancelAnimationFrame(previewFrame); previewFrame = null; }
    render();
    return;
  }
  const node = event.target.closest("[data-part]");
  const part = node ? state.parts.find(part => part.id === Number(node.dataset.part)) : selectedPart();
  if (!event.target.closest(".board") || !part) return;
  const offsets = { ArrowLeft: [-2,0], ArrowRight: [2,0], ArrowUp:[0,-2], ArrowDown:[0,2] };
  if (!Object.hasOwn(offsets,event.key)) return;
  const [x,y] = offsets[event.key];
  event.preventDefault();
  replacePart({ ...part, x:clamp(part.x+x,12,88), y:clamp(part.y+y,13,87) });
}

for (const [key] of routes) {
  const option = document.createElement("option"); option.value = key; option.textContent = reviewCopy[key][0]; route.append(option);
}
document.querySelector(".review-controls").addEventListener("change", event => {
  const select = event.target;
  if (select === route) navigate(select.value);
  else updateOption(select.id,select.value);
});
document.addEventListener("click", event => {
  const go = event.target.closest("[data-go]");
  if (go) {
    event.preventDefault();
    navigate(go.dataset.go,true);
    if (sheet.open) sheet.close();
    return;
  }
  const command = event.target.closest("[data-action]");
  if (command && !command.disabled) return runAction(command.dataset.action,command.dataset.value);
  const handle = event.target.closest("[data-handle]");
  if (handle && event.detail === 0) return runAction(handle.dataset.handle);
  const part = event.target.closest("[data-part]");
  if (part && event.detail === 0) choosePart(Number(part.dataset.part));
});
sheet.addEventListener("close", () => {
  const focused = document.activeElement;
  if (sheetOpener?.isConnected && (focused === document.body || sheet.contains(focused))) sheetOpener.focus();
});
surface.addEventListener("change", event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  if ("replayRange" in input.dataset) { state.replayAt = Number(input.value); return; }
  const part = selectedPart();
  const field = input.dataset.field;
  if (!part || !["x","y","angle","scale"].includes(field) || input.value === "" || !Number.isFinite(input.valueAsNumber)) return;
  const limits = { x:[12,88],y:[13,87],angle:[-360,360],scale:[0.55,1.8] };
  replacePart({ ...part, [field]:clamp(input.valueAsNumber,...limits[field]) });
  const next = surface.querySelector('[data-field="' + field + '"]');
  next.closest("details").open = true; next.focus();
});
surface.addEventListener("pointerdown",beginPointer);
surface.addEventListener("pointermove",movePointer);
surface.addEventListener("pointerup",event => endPointer(event));
surface.addEventListener("pointercancel",event => endPointer(event,true));
surface.addEventListener("lostpointercapture",event => endPointer(event,true));
surface.addEventListener("keydown",keyboardBoard);
surface.addEventListener("wheel",event => {
  const board = event.target.closest(".board");
  if (!board || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  state.view.zoom = clamp(state.view.zoom * (event.deltaY < 0 ? 1.09 : 1/1.09),viewLimit.min,viewLimit.max); paintView(board);
},{passive:false});
surface.addEventListener("dragstart",event => {
  const card = event.target.closest(".part-card");
  if (!card) return;
  card.classList.add("dragging"); event.dataTransfer.effectAllowed = "copy";
  event.dataTransfer.setData("application/x-rl-design-part",card.dataset.value);
});
surface.addEventListener("dragend",() => surface.querySelector(".dragging")?.classList.remove("dragging"));
surface.addEventListener("dragover",event => {
  const board = event.target.closest(".board");
  if (!board || !event.dataTransfer.types.includes("application/x-rl-design-part")) return;
  event.preventDefault(); event.dataTransfer.dropEffect = "copy";
  board.dataset.drop = "true";
});
surface.addEventListener("dragleave",event => {
  const board = event.target.closest(".board");
  if (board && !board.contains(event.relatedTarget)) delete board.dataset.drop;
});
surface.addEventListener("drop",event => {
  const board = event.target.closest(".board");
  if (!board) return;
  event.preventDefault(); delete board.dataset.drop;
  addPart(event.dataTransfer.getData("application/x-rl-design-part"),position(event,board));
});
window.addEventListener("hashchange",() => {
  const next = location.hash.slice(1);
  if (knownRoutes.has(next)) { state.route = next; surface.scrollTop = 0; render(); }
});
render();
