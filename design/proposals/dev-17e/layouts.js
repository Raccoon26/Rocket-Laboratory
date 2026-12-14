/* global window */
window.reviewLayouts = function reviewLayouts(ui) {
  const { text, icon, button, link, art, state, assembly, launch } = ui;
  const heading = (key, hint = "", actions = "") =>
    '<header class="screen-heading"><div><h2 tabindex="-1">' + text(key) + '</h2>' +
    (hint ? '<p>' + text(hint) + '</p>' : "") + '</div>' + (actions ? '<div class="heading-actions">' + actions + '</div>' : "") + '</header>';
  const panel = (content, modifier = "") => '<section class="panel ' + modifier + '">' + content + '</section>';
  const subhead = key => '<h3>' + text(key) + '</h3>';
  const chip = key => '<span class="context-chip">' + text(key) + '</span>';
  const detail = (key, contents) => '<details class="extra"><summary>' + text(key) + '</summary><div>' + contents + '</div></details>';
  const actionChip = (iconName, key) => button(iconName, key, "notice", key);
  const pages = (entries) => '<div class="context-links">' +
    entries.map(([glyph, key]) => link(glyph, key, key)).join("") + '</div>';
  const tabs = (entries, active, group) => '<div class="tabs" role="group">' +
    entries.map(([glyph, key]) => button(glyph, key, "setting", group + "/" + key, key === active ? "is-current" : "", ' aria-pressed="' + (key === active) + '"')).join("") + '</div>';
  const meta = (lines) => '<dl class="facts">' + lines.map(([label, value]) => '<div><dt>' + text(label) + '</dt><dd>' + value + '</dd></div>').join("") + '</dl>';
  const two = (big, small) => '<div class="split">' + big + small + '</div>';
  const graphic = (name, title, modifier = "") => '<div class="feature-art ' + modifier + '" role="img" aria-label="' + text(title) + '">' + art(name) + '</div>';
  const artIcons = { launch: "play", pushArt: "graph", air: "globe", orbit: "space" };
  const previewAction = (key, illustration, command, value, css = "") =>
    '<article class="task-card">' + graphic(illustration, key) + '<div>' +
    button(artIcons[illustration] ?? illustration, key, command, value, css) + '</div></article>';
  const expert = (content = "") => '<section class="expert-only expert-box">' + subhead("advanced") +
    '<p>' + text("criteria") + '</p>' + content + '</section>';
  const records = entries =>
    '<div class="record-list">' + entries.map(([glyph, name, target]) =>
      '<div class="record"><span class="record-icon">' + icon(glyph) + '</span><div><strong>' + text(name) +
      '</strong><small>' + text("recorded") + '</small></div>' + link("arrow", "open", target) + '</div>').join("") + '</div>';
  const chart = (comparison = false) => {
    if (state.results === "table") {
      const numbers = comparison ? [[0, 0, 0], [1, 1, 2], [2, 3, 4]] : [[0, 0], [1, 1], [2, 3]];
      return '<div class="chart-table"><table><thead><tr><th scope="col">' + text("time") + '</th><th scope="col">' +
        text(comparison ? "recordA" : "position") + '</th>' + (comparison ? '<th scope="col">' + text("recordB") + '</th>' : "") +
        '</tr></thead><tbody>' + numbers.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join("") + '</tr>').join("") +
        '</tbody></table></div>';
    }
    return '<div class="chart-figure" role="img" aria-label="' + text("sampleData") + ' · ' + text("graph") + '"><span>' + text("position") +
      '</span><div class="chart-grid">' + art(comparison ? "comparePlot" : "plot") + '</div><small>' + text("time") + ' →</small></div>';
  };
  const safetyLabel = () => '<span class="example-label">' + icon("info") + text("sampleData") + '</span>';
  const formatTabs = () => tabs([["image", "fileImage"], ["table", "fileTable"], ["play", "fileVideo"]], state.format, "format");

  return {
    home: () => heading("home", "startTip") + '<div class="task-grid">' +
      previewAction("vehicle", "rocket", "route", "vehicle", "primary") +
      previewAction("exampleLaunch", "launch", "example", "", "") +
      previewAction("experiment", "science", "route", "experiment", "") + '</div>' +
      panel(subhead("recent") + records([["rocket", "practice", "vehicle"], ["graph", "recordA", "analysis"]])) +
      expert(pages([["book", "library"], ["sliders", "physics"]])),
    projects: () => heading("projects", "localWork", button("plus", "newProject", "blank", "", "primary")) +
      two(panel(subhead("recent") + records([["rocket", "practice", "vehicle"], ["history", "recorded", "history"]])),
        panel(graphic("rocket", "practice", "project-preview") + subhead("practice") + pages([["tools", "vehicle"], ["play", "replay"]]))) +
      expert(meta([["relative", text("localSample")], ["details", ".rlproject"]])),

    vehicle: () => heading("vehicle", "", button("play", "viewLaunch", "my-launch", "", "primary launch-entry")) + assembly(),
    parts: () => heading("parts", "relative", link("rocket", "vehicle", "vehicle")) +
      two(panel(graphic("shape", "appearance", "part-showcase") + tabs([["layers", "appearance"], ["layers", "inside"]], state.shape, "shape")),
        panel(subhead("adjust") + '<div class="action-grid">' + button("rotate", "rotate", "rotate") +
          button("scale", "grow", "grow") + button("scale", "shrink", "shrink") + '</div>' + detail("details", text("relative")))) +
      expert(meta([["relative", text("precision")], ["size", "×1.00"]])),

    section: () => heading("section", "", link("rocket", "vehicle", "vehicle")) +
      panel(tabs([["rocket", "appearance"], ["layers", "inside"], ["scale", "exploded"]], state.section, "section") +
        graphic(state.section === "inside" ? "cutaway" : state.section === "exploded" ? "apart" : "rocket", state.section, "cutaway-pane")) +
      expert(meta([["details", text("relative")]])),

    physics: () => heading("physics", "exampleConditions", link("science", "experiment", "experiment", "primary")) +
      two(panel(subhead("push") + graphic("motion", "push", "motion-pane") + chip("edu")),
        panel(subhead("exampleConditions") + meta([["units", "SI"], ["details", "F = m × a"]]) +
          actionChip("check", "check") + detail("details", text("criteria")))) +
      expert('<p>F = m × a · N · kg · m/s²</p>'),

    environment: () => heading("environment", "environmentHint") +
      two(panel(tabs([["globe", "earth"], ["space", "fictional"]], state.environment, "environment") +
          graphic(state.environment === "earth" ? "planet" : "orbit", state.environment, "planet-pane")),
        panel(subhead(state.environment) + actionChip("check", "check") + pages([["science", "physics"], ["book", "library"]]))) +
      expert(meta([["units", "m"], ["sources", text("library")]])),

    spaceport: () => heading("spaceport", "relative", link("play", "control", "control", "primary")) +
      two(panel(graphic(state.facility === "pad" ? "facility" : "station", state.facility, "site-pane")),
        panel(subhead("choice") + tabs([["site", "pad"], ["camera", "station"]], state.facility, "facility") + pages([["play", "control"]]))) +
      expert(meta([["relative", text(state.facility)]])),

    control: () => heading("control") + launch("ground"),
    cameras: () => heading("cameras", "virtual", link("play", "control", "control")) +
      panel('<div class="camera-board">' + graphic(state.camera === "cameraAbove" ? "top" : "ground", "cameraSide") +
        graphic("top", "cameraAbove", "camera-alt") + '</div>' +
        tabs([["camera", "cameraSide"], ["globe", "cameraAbove"], ["scale", "cameraWide"]], state.camera, "camera")) +
      expert(meta([["details", text("virtual")]])),

    space: () => heading("space", "virtual", link("play", "control", "control")) +
      two(panel(graphic("orbit", "space", "sky-pane")),
        panel(subhead("events") + '<ol class="event-list"><li>' + text("playing") + '</li><li>' + text("panels") +
          '</li><li>' + text("finished") + '</li></ol>')) + expert(meta([["details", text("virtual")]])),

    recovery: () => heading("recovery", "virtual") + launch("recovery"),

    history: () => heading("history", "recorded", link("play", "replay", "replay")) +
      two(panel(records([["play", "virtual", "replay"], ["site", "landing", "recovery"], ["science", "edu", "analysis"]])),
        panel(graphic("timeline", "history", "history-pane") + pages([["arrow", "projects"], ["rocket", "vehicle"]]))) +
      expert(meta([["timeline", text("recorded")]])),

    experiment: () => heading("experiment", "push", button("play", "run", "experiment", "", "primary")) +
      two(panel(graphic("motion", "push", "motion-pane") + chip("edu") +
          (state.experimentDone ? link("graph", "analysis", "analysis", "primary") : "")),
        panel(subhead("exampleConditions") + pages([["sliders", "physics"], ["book", "library"]]) + detail("details", text("criteria")))) +
      expert('<p>F = m × a · N · kg · m/s²</p>' + link("book", "sources", "library")),

    analysis: () => heading("analysis", "edu", link("graph", "compare", "compare")) +
      two(panel(safetyLabel() + tabs([["graph", "graph"], ["table", "table"]], state.results, "results") + chart()),
        panel(subhead("recordA") + pages([["play", "replay"], ["file", "export"]]) + detail("details", text("criteria")))) +
      expert(meta([["units", "m · s"], ["sources", text("sampleData")]])),

    compare: () => heading("compare", "edu", link("graph", "analysis", "analysis")) +
      panel('<div class="compare-keys"><span>' + icon("check") + text("recordA") + '</span><span>' +
        icon("check") + text("recordB") + '</span></div>' + safetyLabel() +
        tabs([["graph", "graph"], ["table", "table"]], state.results, "results") + chart(true)) +
      expert(meta([["units", "m · s"], ["sources", text("sampleData")]])),

    replay: () => heading("replay", "recorded", link("file", "export", "export")) +
      panel(graphic(state.replaying ? "orbit" : "ground", "recorded", "sky-pane") +
        '<div class="replay-controls">' + button(state.replaying ? "pause" : "play", state.replaying ? "pause" : "resume", "replay", "", "primary") +
        '<label>' + text("time") + '<input type="range" min="0" max="100" value="' + state.replayAt + '" data-replay-range></label>' +
        link("file", "export", "export") + '</div>') + expert(meta([["timeline", text("sampleData")]])),

    export: () => heading("export", "recorded") +
      two(panel(subhead("choice") + formatTabs() + graphic(state.format === "fileTable" ? "report" : "orbit", state.format, "export-pane")),
        panel(meta([["timeline", text("recordA")], ["details", text(state.format)]]) + button("file", "export", "notice", "export", "primary"))) +
      expert(meta([["details", "PNG · CSV · WebM"], ["relative", text("localSample")]])),

    library: () => heading("library", "choice") + '<div class="task-grid">' +
      previewAction("topicMotion", "pushArt", "notice", "topicMotion", "") +
      previewAction("topicAir", "air", "notice", "topicAir", "") +
      previewAction("topicSpace", "orbit", "notice", "topicSpace", "") + '</div>' +
      panel(pages([["science", "experiment"], ["sliders", "physics"]])) + expert(meta([["sources", text("criteria")]])),

    settings: () => heading("settings", "localWork") +
      two(panel(graphic("offline", "offline", "offline-pane") + subhead("offline") +
        '<p class="simple-copy">' + text("offlineCopy") + '</p>' + button("download", "offline", "notice", "offline", "primary")),
      panel(subhead("theme") + '<div class="action-grid">' + button("sun", "theme", "theme") + button("globe", "language", "locale") +
        '</div>' + detail("details", text("localSample")))) + expert(meta([["details", "CPU · WASM"], ["relative", text("localSample")]])),
  };
};
