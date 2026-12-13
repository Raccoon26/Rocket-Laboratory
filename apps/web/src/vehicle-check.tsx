import { productText } from "@rocket-laboratory/i18n/product";
import { useProductScreen, useWorkspaceHeader } from "./product-screen";
import { setProductTheme, useDisplayTheme } from "./product-theme";
import { ProductInspector } from "./product-inspector";
import { ProductViewTools } from "./product-view-tools";
import { fragmentParams } from "./local-address";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { KeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import { assemblyHistorySize, branchIds, editAssembly, emptyAssembly, recordAssembly, recordEngineSetting, recordScienceLink, siblingOrder, startAssemblyHistory, topSelection,
  travelAssembly, worldPlacementEdits } from "@rocket-laboratory/contracts/assembly-editor";
import type { AssemblyEdit, AssemblyHistory } from "@rocket-laboratory/contracts/assembly-editor";
import { cloneEngineEducation, emptyEngineEducation } from "@rocket-laboratory/contracts/engine-education";
import type { EngineEducationInput } from "@rocket-laboratory/contracts/engine-education";
import { enginePresets, propulsionLessons } from "@rocket-laboratory/contracts/propulsion-catalog";
import type { PropulsionClass } from "@rocket-laboratory/contracts/propulsion-catalog";
import type { ExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import { retainLinkedRun } from "@rocket-laboratory/contracts/science-link";
import type { LinkedRun, ScienceOrigin } from "@rocket-laboratory/contracts/science-link";
import { cloneVehicle, decodeVehicle, encodeVehicle, reviseVehicle, vehicleLimits } from "@rocket-laboratory/contracts/vehicle";
import { storageLimits } from "@rocket-laboratory/contracts/project";
import type { ProjectImage } from "@rocket-laboratory/contracts/project";
import type { PhysicsProfile, VehicleDesign, VehicleIssue, VisualPose, VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { componentRegistry } from "@rocket-laboratory/contracts/component-shapes";
import { vehicleExamples, vehicleFixture } from "@rocket-laboratory/contracts/vehicle-fixtures";
import type { VehicleExample } from "@rocket-laboratory/contracts/vehicle-fixtures";
import { cameraPixels } from "@rocket-laboratory/contracts/camera";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { defaultVehicleView, presentationFor, vehicleViewModes } from "@rocket-laboratory/contracts/vehicle-view";
import type { QuantityView, VehicleViewMode } from "@rocket-laboratory/contracts/vehicle-view";
import type { Quality, RenderSettings, View } from "@rocket-laboratory/contracts/render";
import { productName, uiText } from "@rocket-laboratory/i18n/ui";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";
import { propulsionText } from "@rocket-laboratory/i18n/propulsion";
import { scienceLinkText } from "@rocket-laboratory/i18n/science-link";
import { launchText } from "@rocket-laboratory/i18n/launch";
import { spaceportText } from "@rocket-laboratory/i18n/spaceport";
import { spaceportLimits } from "@rocket-laboratory/contracts/spaceport";
import { vehicleViewText } from "@rocket-laboratory/i18n/vehicle-view";
import type { VehicleKey } from "@rocket-laboratory/i18n/vehicle";
import { vehicleHistoryText } from "@rocket-laboratory/i18n/vehicle-history";
import { restoreMissionExterior } from "@rocket-laboratory/contracts/vehicle-history";
import type { ServiceRequest } from "@rocket-laboratory/contracts/vehicle-history";
import { LanguageSelect, useSiteLocale } from "./site-language";
import { operateView } from "./view-keyboard";
import { PartEditor } from "./part-editor";
import { AssemblyConfirm, AssemblyTree, ConnectionEditor, PartLibrary, PlacementForm, RocketMetadata } from "./assembly-controls";
import { useAssemblyCanvas } from "./use-assembly-canvas";
import { moveTarget, useAssemblyGestures } from "./use-assembly-gestures";
import type { ScienceRequest } from "./science-link-panel";
import { VehicleQuantityView, VehicleViewChooser, VehicleViewControls } from "./vehicle-observation";
import { useVehicleHistory } from "./use-vehicle-history";
import { ProjectProvider, useProject, useProjectChange, useProjectLogos } from "./project-context";
import { ProjectLibrary } from "./project-library";
import { useOfflineActivity } from "./offline-activity";
import "./render-check.css";
import "./vehicle-check.css";

const EngineEducationEditor = lazy(async () => ({ default: (await import("./engine-education")).EngineEducationEditor }));
const ScienceLinkPanel = lazy(async () => ({ default: (await import("./science-link-panel")).ScienceLinkPanel }));
const LaunchReview = lazy(async () => ({ default: (await import("./launch-review")).LaunchReview }));
const VehicleHistoryPanel = lazy(async () => ({ default: (await import("./vehicle-history-panel")).VehicleHistoryPanel }));
const views = ["side", "front", "top"] as const;
const pairedViewport = matchMedia("(min-width: 1200px)");
const subscribePaired = (change: () => void) => {
  pairedViewport.addEventListener("change", change);
  return () => pairedViewport.removeEventListener("change", change);
};
const noGesture = () => {};
const axes = { side: [0, 2], front: [1, 2], top: [0, 1] } as const;
const qualities = ["low", "standard", "high"] as const;
const initialSettings: RenderSettings = { view: "side", quality: "standard", theme: "dark", hiddenLayers: [] };
const maxOpenRockets = 8;
const partNames: Readonly<Record<string, VehicleKey>> = {
  root: "root", body: "body", cap: "cap", "fin-left": "fin-left", "fin-right": "fin-right",
  "lower-group": "lower-group", "lower-body": "lower-body",
};

interface OpenRocket { history: AssemblyHistory; example?: VehicleExample }
type Editor = "shape" | "placement" | "metadata" | "education";
type Confirmation =
  | { action: "discard"; resume: () => void }
  | { action: "remove"; ids: readonly string[]; count: number }
  | { action: "close"; name: string };

function readExample(example: VehicleExample) {
  const encoded = encodeVehicle(vehicleFixture(example));
  return encoded.ok ? decodeVehicle(encoded.value) : encoded;
}

function initialRockets(): OpenRocket[] {
  const result = readExample("single");
  if (!result.ok) throw new Error(result.issue.code);
  return [{ history: startAssemblyHistory(result.value), example: "single" }];
}

function VehicleReview() {
  const { locale, choose } = useSiteLocale("vehicleTitle");
  const text = uiText(locale);
  const vehicle = vehicleText(locale);
  const component = componentText(locale);
  const assembly = assemblyText(locale);
  const propulsion = propulsionText(locale);
  const scienceText = scienceLinkText(locale);
  const launch = launchText(locale);
  const portText = spaceportText(locale);
  const viewText = vehicleViewText(locale);
  const historyText = vehicleHistoryText(locale);
  const project = useProject();
  const initialProject = project?.initial;
  const setDraftBlocked = project?.setDraftBlocked;
  const journal = useVehicleHistory();
  const [showJournal, setShowJournal] = useState(false);
  const [rockets, setRockets] = useState<OpenRocket[]>(() => initialProject ? initialProject.rockets.map(rocket =>
    ({ history: { ...startAssemblyHistory(rocket.design, rocket.education), science: rocket.science } })) : initialRockets());
  const [active, setActive] = useState(() => initialProject?.activeVehicle ?? rockets[0]!.history.present.designId);
  const tab = rockets.find(item => item.history.present.designId === active)!;
  const { history, example } = tab;
  const design = history.present;
  const { parts } = design.visual;
  const root = parts.find(part => part.parentId === null)!;
  const [selected, setSelected] = useState<readonly string[]>(["body"]);
  const [multi, setMulti] = useState(false);
  const [destinationId, setDestination] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  useOfflineActivity(editor !== null);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<VehicleDesign | null>(null);
  const [issue, setIssue] = useState<VehicleIssue | null>(null);
  const [openLimit, setOpenLimit] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [applied, setApplied] = useState(false);
  const [educationApplied, setEducationApplied] = useState(false);
  const [showEducationDocument, setShowEducationDocument] = useState(false);
  const [scienceRequest, setScienceRequest] = useState<ScienceRequest | null>(null);
  const scienceOrigin = scienceRequest?.origin;
  const scienceSource = scienceOrigin
    && design.visual.parts.some(part => part.id === scienceOrigin.partId && part.kind === "engine")
    && (!scienceOrigin.settingId || history.education.engines.some(setting => setting.id === scienceOrigin.settingId
      && setting.partId === scienceOrigin.partId && setting.lesson.id === scienceOrigin.lessonId));
  const [scienceRecords, setScienceRecords] = useState<readonly LinkedRun[]>(() => initialProject?.records ?? []);
  const scienceOpener = useRef<HTMLButtonElement>(null);
  const [storedSettings, setSettings] = useState(() => initialProject?.views.assembly ?? initialSettings);
  const settings = useDisplayTheme(storedSettings);
  const screen = useProductScreen();
  const productAssembly = useWorkspaceHeader() && (screen === "vehicle" || screen === "parts" || screen === "section" || screen === "history");
  const product = productText(locale);
  const properties = useRef<HTMLDialogElement>(null);
  const [confirmed, setConfirmed] = useState<VehicleDesign | null>(null);
  const [shapeSection, setShapeSection] = useState<"shape" | "surface" | "logo" | "connections">("shape");
  const [view, setView] = useState(defaultVehicleView);
  const [wantPair, setWantPair] = useState(true);
  const wide = useSyncExternalStore(subscribePaired, () => pairedViewport.matches);
  const [editorOpen, setEditorOpen] = useState(false);
  const historyWorkspace = productAssembly && screen === "history";
  const canPair = productAssembly && screen === "section" && wide && settings.quality !== "low";

  const [advanced, setAdvanced] = useState(false);
  const [launchOpened, setLaunchOpened] = useState(false);
  const [launchActive, setLaunchActive] = useState(false);
  const [startInDesigner, setStartInDesigner] = useState(false);
  const paired = canPair && wantPair && view.mode === "cutaway" && !launchActive;
  const [placementMode, setPlacementMode] = useState(false);
  const [snap, setSnap] = useState(false);
  const [step, setStep] = useState(0.25);
  const projectRockets = useMemo(() => rockets.map(({ history }) => ({ design: history.present, education: history.education, science: history.science })), [rockets]);
  const assemblySettings = useMemo(() => ({ assembly: storedSettings }), [storedSettings]);
  const requestedScreen = useRef<typeof screen>(null);
  useEffect(() => {
    if (dirty || screen === requestedScreen.current) return;
    requestedScreen.current = screen;
    if (screen === "parts") setEditor("shape");
    if (screen === "section") setView(value => ({ ...value, mode: "cutaway" }));
    if (screen === "history") setShowJournal(true);
  }, [screen, dirty]);
  useProjectChange(useMemo(() => ({ rockets: projectRockets, activeVehicle: active, records: scienceRecords }), [projectRockets, active, scienceRecords]));
  const projectUpdate = project?.update;
  const projectRead = project?.read;
  useEffect(() => { if (projectUpdate && projectRead) projectUpdate({ views: { ...projectRead().views, ...assemblySettings } }); }, [assemblySettings, projectUpdate, projectRead]);
  useEffect(() => { setDraftBlocked?.(dirty); return () => setDraftBlocked?.(false); }, [dirty, setDraftBlocked]);
  const logos = useProjectLogos();
  const openedExamples = useRef(new Set<VehicleExample>(["single"]));
  const cancelGestures = useRef<() => void>(() => {});
  const engineButton = useRef<HTMLButtonElement>(null);
  const launchButton = useRef<HTMLButtonElement>(null);
  const portButton = useRef<HTMLButtonElement>(null);
  const launchOpener = useRef<HTMLButtonElement | null>(null);
  const approvedScience = history.science.current?.profile.approved;
  const historyAvailable = useMemo(() => Math.max(0, spaceportLimits.sharedHistoryBytes -
    rockets.reduce((total, item) => total + assemblyHistorySize(item.history), 0)), [rockets]);
  const baseScene = useMemo(() => buildAssemblyScene(design), [design]);
  const scene = useMemo(() => preview ? buildAssemblyScene(preview) : baseScene, [baseScene, preview]);
  const picked = useMemo(() => new Set(selected), [selected]);
  const visualMode = vehicleViewModes[view.mode].visual;
  const canvasPlacement = visualMode && view.mode !== "exploded";
  const movingOnCanvas = canvasPlacement && placementMode;
  const presentation = useMemo(() => advanced || view.mode !== "exterior" ? presentationFor(scene, view, picked) : null,
    [advanced, scene, view, picked]);
  const sourcePart = parts.find(part => part.id === selected.at(-1));
  const engineSetting = history.education.engines.find(entry => entry.partId === sourcePart?.id);
  const movable = selected.filter(id => id !== root.id);
  const shownPart = scene.parts.find(part => part.id === sourcePart?.id);
  const parent = scene.parts.find(part => part.id === sourcePart?.parentId);
  const groups = parts.filter(part => part.kind === "group");
  const destination = groups.find(group => group.id === destinationId) ?? (sourcePart?.kind === "group" ? sourcePart :
    groups.find(group => group.id === sourcePart?.parentId) ?? root);
  const siblings = sourcePart ? siblingOrder(parts, sourcePart.parentId) : [];
  const siblingIndex = siblings.findIndex(part => part.id === sourcePart?.id);
  const labels = useMemo(() => {
    const translate = vehicleText(locale);
    const partText = componentText(locale);
    const editorText = assemblyText(locale);
    const number = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 });
    const names = new Map(parts.map(part => [part.id, part]));
    const stages = siblingOrder(parts, root.id).filter(part => part.kind === "group");
    return { part: (id: string, name: string) => {
      if (id !== name) return name;
      const part = names.get(id);
      if (!part) return name;
      const alias = Object.hasOwn(partNames, id) ? partNames[id] : undefined;
      if (alias) return translate(alias);
      if (part.parentId === null) return translate("root");
      if (part.kind === "group" && part.parentId === root.id) {
        return editorText("stage", { number: number.format(stages.indexOf(part) + 1) });
      }
      return partText(componentRegistry[part.kind].nameKey);
    }, scale: (units: number) => translate("scale").replace("{value}", number.format(units)) };
  }, [locale, parts, root.id]);

  const canvasInput = useMemo(() => ({ scene, labels, settings, view, ids: selected, primary: sourcePart?.id ?? null,
    placementMode: movingOnCanvas, gridStep: snap ? step : null, logos, ...(paired && { budget: cameraPixels(settings.quality, 2) }) }),
  [scene, labels, settings, view, selected, sourcePart?.id, movingOnCanvas, snap, step, logos, paired]);
  const explodedInput = useMemo(() => ({ ...canvasInput, view: { ...view, mode: "exploded" as const }, placementMode: false }), [canvasInput, view]);
  const exploded = useAssemblyCanvas(explodedInput, noGesture, paired, { fitAssembly: true });
  const cancelCanvas = useCallback(() => cancelGestures.current(), []);
  const { canvas, renderer, status } = useAssemblyCanvas(canvasInput, cancelCanvas, !historyWorkspace || editorOpen, {
    fitAssembly: fragmentParams().has("screen"),
  });
  const gestures = useAssemblyGestures({ design, scene, baseScene, renderer, canvas, placementMode: movingOnCanvas, dirty, multi,
    selected: picked, movable, root: root.id, destination, snap, step, select, chooseParts, edit, perform });
  useEffect(() => { cancelGestures.current = gestures.cancel; }, [gestures.cancel]);
  const ready = status === "ready";
  const returnFromLaunch = useCallback(() => {
    setLaunchActive(false);
    requestAnimationFrame(() => launchOpener.current?.focus());
  }, []);

  function openLaunch(editor: boolean) {
    gestures.cancel();
    launchOpener.current = editor ? portButton.current : launchButton.current;
    setStartInDesigner(editor);
    setLaunchOpened(true);
    setLaunchActive(true);
  }

  function labelRocket(item: OpenRocket) {
    const name = item.history.present.name;
    if (!item.example || name !== item.example) return name;
    return item.example === "catalog" ? component("catalog") : vehicle(item.example);
  }

  function closeEditor() {
    setEditor(null);
    setDirty(false);
    setPreview(null);
  }

  function guard(action: () => void) {
    if (dirty) setConfirm({ action: "discard", resume: action });
    else { closeEditor(); action(); }
  }

  function syncTab(next: AssemblyHistory) {
    journal.refresh(next.present);
    setRockets(all => all.map(item => item === tab ? { ...item, history: next } : item));
  }

  function service(request: ServiceRequest): VehicleIssue | null {
    if (request.kind === "replacement" && dirty) return { code: "shape", path: "history.pending" };
    const result = journal.service(history, request);
    if (!result.ok) return result.issue;
    if (result.value.assembly !== history) {
      gestures.cancel();
      closeEditor();
      syncTab(result.value.assembly);
      chooseParts([result.value.entry.replacementId!]);
      clearFault();
    }
    return null;
  }

  function restoreExterior(missionId: string): VehicleIssue | null {
    if (dirty) return { code: "shape", path: "history.pending" };
    const result = restoreMissionExterior(journal.value, history, missionId);
    if (!result.ok) return result.issue;
    if (result.value !== history) {
      gestures.cancel();
      closeEditor();
      syncTab(result.value);
      const restored = result.value.present.visual.parts;
      const keep = selected.filter(id => restored.some(part => part.id === id));
      chooseParts(keep.length ? keep : [restored.find(part => part.parentId === null)!.id]);
      clearFault();
    }
    return null;
  }

  function chooseParts(ids: readonly string[]) {
    setSelected(ids);
    setDestination(null);
    setApplied(false);
    setEducationApplied(false);
  }

  function clearFault() { setIssue(null); setOpenLimit(false); }

  function switchRocket(item: OpenRocket) {
    const next = item.history.present;
    setActive(next.designId);
    setScienceRequest(null);
    const defaultPart = item.example === "catalog" ? "nozzle" : "body";
    chooseParts([next.visual.parts.find(part => part.id === defaultPart)?.id ??
      next.visual.parts.find(part => part.parentId === null)!.id]);
    setPlacementMode(false);
    setView(defaultVehicleView);
    clearFault();
    gestures.cancel();
    renderer.current?.setAssemblyView(defaultVehicleView);
    renderer.current?.restoreView();
  }

  function openRocket(item: OpenRocket) {
    if (rockets.length >= maxOpenRockets) { setOpenLimit(true); return; }
    setRockets(all => [...all, item]);
    switchRocket(item);
  }

  function changeExample(next: VehicleExample) {
    if (!vehicleExamples.includes(next) || next === example) return;
    guard(() => {
      const loaded = rockets.find(item => item.example === next);
      if (loaded) { switchRocket(loaded); return; }
      const preset = readExample(next);
      if (!preset.ok) { setIssue(preset.issue); return; }
      const result = openedExamples.current.has(next) ? cloneVehicle(preset.value, preset.value.name) : preset;
      if (!result.ok) { setIssue(result.issue); return; }
      if (rockets.length >= maxOpenRockets) { setOpenLimit(true); return; }
      openedExamples.current.add(next);
      openRocket({ history: startAssemblyHistory(result.value), example: next });
    });
  }

  function createRocket(duplicate: boolean) {
    guard(() => {
      const result = duplicate ? cloneVehicle(design, labelRocket(tab)) : emptyAssembly(assembly("untitled"));
      if (!result.ok) { setIssue(result.issue); return; }
      const education = duplicate ? cloneEngineEducation(history.education, result.value)
        : { ok: true as const, value: emptyEngineEducation(result.value) };
      if (!education.ok) { setIssue(education.issue); return; }
      openRocket({ history: startAssemblyHistory(result.value, education.value) });
    });
  }

  function select(id: string, toggle = false) {
    if (!toggle && selected.length === 1 && selected[0] === id) return;
    guard(() => {
      chooseParts(toggle ? picked.has(id) ? selected.filter(value => value !== id) : [...selected, id] : [id]);
      if (example === "catalog" && !toggle) {
        renderer.current?.selectPart(id);
        renderer.current?.center();
      }
    });
  }

  function commit(value: VehicleDesign, selection?: readonly string[], copies?: ReadonlyMap<string, string>) {
    const result = recordAssembly(history, value, copies);
    if (!result.ok) { setIssue(result.issue); return false; }
    if (result.value !== history) syncTab(result.value);
    if (selection) chooseParts(selection);
    clearFault();
    return true;
  }

  function perform(edit: AssemblyEdit) {
    const result = editAssembly(design, edit);
    if (!result.ok) { setIssue(result.issue); return false; }
    return commit(result.value.design, result.value.selection, result.value.copiedParts);
  }

  function edit(action: AssemblyEdit) {
    guard(() => { setApplied(false); perform(action); });
  }

  function travel(direction: "undo" | "redo") {
    if (!(direction === "undo" ? history.past : history.future).length) return;
    guard(() => {
      const result = travelAssembly(history, direction);
      if (!result.ok) { setIssue(result.issue); return; }
      syncTab(result.value);
      const present = result.value.present;
      const keep = selected.filter(id => present.visual.parts.some(part => part.id === id));
      chooseParts(keep.length ? keep : [root.id]);
      clearFault();
    });
  }

  function removeParts() {
    if (!movable.length) return;
    guard(() => {
      setConfirm({ action: "remove", ids: movable, count: branchIds(parts, movable).size });
    });
  }

  function acceptConfirmation() {
    if (!confirm) return;
    setConfirm(null);
    switch (confirm.action) {
      case "discard": closeEditor(); confirm.resume(); break;
      case "remove": perform({ type: "remove", ids: confirm.ids }); break;
      case "close": {
        const open = rockets.filter(item => item !== tab);
        if (!open.length) return;
        setRockets(open);
        switchRocket(open[0]!);
        break;
      }
    }
  }

  function saveAppearance(value: VehicleDesign) {
    if (!commit(value)) return;
    closeEditor();
    setApplied(true);
  }

  function saveLogo(image: ProjectImage) {
    if (!project || dirty) return false;
    const assets = project.read().assets;
    const alreadyStored = assets.some(item => item.id === image.id);
    if ((!alreadyStored && assets.length >= storageLimits.images) || design.visual.assets.length >= vehicleLimits.assets) return false;
    if (!design.visual.assets.some(item => item.id === image.id)) {
      const next = reviseVehicle(design, { visual: { ...design.visual,
        assets: [...design.visual.assets, { id: image.id, catalogKey: image.id, kind: "logo" }] } });
      if (!next.ok || !commit(next.value)) return false;
    }
    if (!alreadyStored) project.update({ assets: [...assets, image] });
    return true;
  }

  function openScience(profile: ExperimentProfile, lessonId: PropulsionClass) {
    if (sourcePart?.kind !== "engine") return;
    const origin: ScienceOrigin = { partId: sourcePart.id, lessonId, lessonVersion: propulsionLessons[lessonId].version,
      ...(engineSetting?.lesson.id === lessonId ? { settingId: engineSetting.id } : {}) };
    guard(() => setScienceRequest({ profile, origin }));
  }

  function goToExperiments() {
    if (scienceRequest) {
      document.querySelector<HTMLSelectElement>("#vehicle-experiments .science-link-form select")?.focus();
      return;
    }
    guard(() => setScienceRequest({}));
  }

  function changeView(mode: VehicleViewMode) {
    if (mode === view.mode) return;
    gestures.cancel();
    setView(before => ({ ...before, mode }));
  }

  function saveScience(profile: PhysicsProfile | null, origin: ScienceOrigin | null): VehicleIssue | null {
    const result = recordScienceLink(history, profile, origin);
    if (!result.ok) return result.issue;
    if (result.value !== history) syncTab(result.value);
    clearFault();
    return null;
  }

  function saveScienceRecord(value: LinkedRun) {
    const limit = retainLinkedRun([], value);
    if (!limit.ok) { setIssue(limit.issue); return; }
    setScienceRecords(prior => {
      const saved = retainLinkedRun(prior, value);
      return saved.ok ? saved.value : prior;
    });
  }

  function closeEducation() {
    closeEditor();
    requestAnimationFrame(() => engineButton.current?.focus());
  }

  function saveEngineEducation(input: EngineEducationInput | null): VehicleIssue | null {
    if (!sourcePart) return { code: "parent", path: "education.partId" };
    const result = recordEngineSetting(history, sourcePart.id, input);
    if (!result.ok) return result.issue;
    if (result.value !== history) syncTab(result.value);
    clearFault();
    closeEducation();
    setEducationApplied(true);
    return null;
  }

  const previewPosition = useCallback((pose: VisualPose | null) => {
    if (!pose || !sourcePart) { setPreview(null); return; }
    const result = editAssembly(design, { type: "place", locations: new Map([[sourcePart.id, pose]]) }, undefined, true);
    setPreview(result.ok && result.value.design !== design ? result.value.design : null);
  }, [sourcePart, design]);

  function keyboard(event: KeyboardEvent<HTMLElement>) {
    if (confirm || event.nativeEvent.isComposing || (event.target instanceof HTMLElement &&
      event.target.closest("input, textarea, select, [contenteditable=true]"))) return;
    if (event.key === "Escape" && gestures.cancel()) { event.preventDefault(); return; }
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (key === "z" || key === "y") {
        event.preventDefault();
        travel(key === "y" || event.shiftKey ? "redo" : "undo");
      }
    }
  }

  function viewKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const offsets: Record<string, readonly [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
    };
    const direction = Object.hasOwn(offsets, event.key) ? offsets[event.key] : undefined;
    if (!event.nativeEvent.isComposing && movingOnCanvas && direction && movable.length && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const delta = [0, 0, 0] as [number, number, number];
      const [h, v] = axes[settings.view];
      delta[h] = direction[0] * step;
      delta[v] = direction[1] * step;
      edit({ type: "place", locations: worldPlacementEdits(design, movable, current => moveTarget(current, delta, snap, step)) });
      return;
    }
    operateView(event, renderer.current);
  }

  function align(horizontal: boolean) {
    const axis = axes[settings.view][horizontal ? 1 : 0];
    const first = topSelection(parts, movable)[0];
    const value = baseScene.parts.find(part => part.id === first?.id)?.position[axis];
    if (value === undefined) return;
    edit({ type: "place", locations: worldPlacementEdits(design, movable, position =>
      position.map((coordinate, i) => i === axis ? value : coordinate) as unknown as VisualVector) });
  }

  function changeOrder(up: boolean) {
    if (!sourcePart) return;
    const before = (up ? siblings[siblingIndex - 1] : siblings[siblingIndex + 2])?.id ?? null;
    edit({ type: "order", id: sourcePart.id, before });
  }
  const reportedIssue = openLimit ? assembly("openLimit") : issue?.path.startsWith("scienceLink")
    ? scienceText(issue.code === "limit" ? "limitError" : "referenceError") : issue?.path.startsWith("education")
    ? propulsion(issue.code === "limit" ? "limitError" : "error") : issue && (issue.code === "limit" ? assembly("limitError")
    : ["cycle", "slot", "parent", "root", "duplicate"].includes(issue.code) ? assembly("structureError")
    : issue.path === "name" || issue.path === "identifier" ? assembly("identityError") : assembly("revisionError"));
  const count = new Intl.NumberFormat(locale);
  const noVisibleSelection = presentation && (view.mode === "component" || visualMode && view.scope === "selected" && view.mode !== "exterior")
    && !presentation.parts.some(item => item.affected && item.source.appearance);
  function openProperties() {
    const dialog = properties.current;
    if (dialog && !dialog.open) dialog.showModal();
    else dialog?.querySelector<HTMLElement>(".assembly-properties button:not(:disabled)")?.focus();
  }
  function changeDirection(view: View) {
    gestures.cancel();
    setSettings({ ...settings, view });
  }
  const displayMode = <div className="editor-mode-switch">
    <span id="editor-mode-label">{viewText("detailsMode")}</span>
    <div role="group" aria-labelledby="editor-mode-label">
      <button type="button" aria-pressed={!advanced} onClick={() => setAdvanced(false)}>{viewText("basic")}</button>
      <button type="button" aria-pressed={advanced} onClick={() => setAdvanced(true)}>{viewText("advanced")}</button>
    </div>
  </div>;
  const addStage = <button type="button" onClick={() => edit({ type: "add", kind: "group", parent: root.id })}>{assembly("addStage")}</button>;
  const historyTools = <>
    <button type="button" onClick={() => travel("undo")} disabled={!history.past.length} aria-keyshortcuts="Control+Z Meta+Z">{assembly("undo")}</button>
    <button type="button" onClick={() => travel("redo")} disabled={!history.future.length} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y">{assembly("redo")}</button>
  </>;
  const examplePicker = <label>{vehicle("example")}<select value={example ?? ""} onChange={event => changeExample(event.target.value as VehicleExample)}>
    <option value="" disabled>{assembly("chooseExample")}</option>
    {vehicleExamples.map(id => <option key={id} value={id}>{id === "catalog" ? component(id) : vehicle(id)}</option>)}
  </select></label>;
  const inspectionModes = <div className="product-view-tools assembly-modes" role="group" aria-label={viewText("mode")}>
    {(["exterior", ...(screen === "section" ? ["transparent"] as const : []), "cutaway", "exploded", "wireframe"] as const).map(mode =>
      <button key={mode} type="button" aria-pressed={view.mode === mode} onClick={() => { setWantPair(false); changeView(mode); }}>{viewText(mode)}</button>)}
    {canPair && <button type="button" aria-pressed={paired} onClick={() => { setWantPair(!paired); changeView("cutaway"); }}>{product("compareViews")}</button>}
  </div>;
  const confirmExterior = <button type="button" className="primary" disabled={project?.status === "saving"} onClick={() => {
    if (screen === "section") { changeView("exterior"); return; }
    if (screen === "parts") {
      const form = document.getElementById("product-shape-form");
      if (dirty && form instanceof HTMLFormElement) form.requestSubmit();
      else { setEditor("shape"); openProperties(); }
      return;
    }
    if (dirty) { openProperties(); return; }
    if (project?.selected) void project.save();
    else setConfirmed(design);
  }}>{screen === "parts" ? component("apply") : screen === "section" ? viewText("restore") : product("confirmExterior")}</button>;
  const rocketActions =
    <section className="experiment-panel rocket-actions" aria-label={assembly("workspace")}>
      <div className="editor-actions">
        <button type="button" className="primary" onClick={() => createRocket(false)}>{assembly("newRocket")}</button>
        {!productAssembly && addStage}
        <button type="button" ref={scienceOpener} aria-expanded={scienceRequest !== null}
          onClick={() => { if (properties.current?.matches(":modal")) properties.current.close(); goToExperiments(); }}>{scienceText("open")}</button>
        <button type="button" ref={launchButton} onClick={() => { if (properties.current?.matches(":modal")) properties.current.close(); openLaunch(false); }}>{launch("open")}</button>
        <button type="button" ref={portButton} onClick={() => { if (properties.current?.matches(":modal")) properties.current.close(); openLaunch(true); }}>{portText("designer")}</button>
        <button type="button" onClick={() => guard(() => setEditor("metadata"))}>{assembly("documentDetails")}</button>
        {!productAssembly && historyTools}
      </div>
      <details>
        <summary>{assembly("openRocket")}</summary>
        <label>{assembly("workspace")}<select value={active} onChange={event => {
          const item = rockets.find(entry => entry.history.present.designId === event.target.value);
          if (item && item !== tab) guard(() => switchRocket(item));
        }}>{rockets.map(item => <option key={item.history.present.designId} value={item.history.present.designId}>{labelRocket(item)}</option>)}</select></label>
        <div className="editor-actions">
          <button type="button" onClick={() => createRocket(true)}>{assembly("duplicateRocket")}</button>
          <button type="button" disabled={rockets.length < 2}
            onClick={() => guard(() => setConfirm({ action: "close", name: labelRocket(tab) }))}>{assembly("closeRocket")}</button>
        </div>
      </details>
      {editor === "metadata" && <RocketMetadata key={design.designId} design={design} label={labelRocket(tab)} locale={locale}
        edit={(name, identifier) => {
          const ok = perform({ type: "metadata", name, identifier });
          if (ok) closeEditor();
          return ok;
        }} cancel={closeEditor} onDirty={setDirty} />}
    </section>;
  const journalPanel = <Suspense fallback={<p role="status">{text("loading")}</p>}>
    <VehicleHistoryPanel locale={locale} design={design} name={labelRocket(tab)} journal={journal.value} records={scienceRecords}
      labelPart={labels.part} submit={service} restore={restoreExterior} theme={settings.theme} />
  </Suspense>;
  return <><main className="review vehicle-review" data-workspace={screen ?? "vehicle"} data-product-assembly={productAssembly || undefined}
    hidden={launchActive} data-theme={settings.theme} data-editor-mode={advanced ? "advanced" : "basic"} onKeyDown={keyboard}
    onDragOver={event => { if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); event.dataTransfer.dropEffect = "none"; } }}
    onDrop={event => { if (event.dataTransfer.files.length) event.preventDefault(); }}>
    <header className="page-header">
      <div>{!productAssembly && <a href="./">{productName}</a>}<h1>{screen === "parts" || screen === "history" || screen === "section" ? product(screen) : text("vehicleTitle")}</h1><p className="intro">{historyWorkspace ? product("historyIntro") : productAssembly && screen === "section" ? product("sectionIntro") : assembly("intro")}</p></div>
      {!productAssembly && <div className="page-preferences">
        <LanguageSelect locale={locale} choose={choose} />
        <label>{text("theme")}<select value={settings.theme}
          onChange={event => setProductTheme(event.target.value as RenderSettings["theme"])}>
          <option value="dark">{text("dark")}</option><option value="light">{text("light")}</option>
        </select></label>
        {displayMode}
      </div>}
      {productAssembly && !historyWorkspace && <div className="assembly-header-action">{confirmExterior}</div>}
    </header>
    {reportedIssue && <p role="alert" className="assembly-error">{reportedIssue}</p>}
    {!productAssembly && rocketActions}
    {productAssembly && screen === "vehicle" && <div className="product-view-tools assembly-quick">
      <button type="button" aria-pressed={!placementMode && editor !== "placement"} onClick={() => {
        gestures.cancel();
        setPlacementMode(false);
        if (editor === "placement") guard(() => {});
      }}>{product("selectTool")}</button>
      <button type="button" disabled={!sourcePart?.parentId} aria-pressed={editor === "placement"} onClick={() => guard(() => {
        setEditor("placement");
        openProperties();
      })}>{product("rotateTool")}</button>
      {historyTools}{addStage}
    </div>}
    {productAssembly && screen === "section" && inspectionModes}
    {productAssembly && screen === "parts" && <div className="product-view-tools assembly-modes" role="group" aria-label={component("heading")}>
      {([["shape", component("preset")], ["surface", component("surface")], ["logo", component("logo")], ["connections", assembly("connections")]] as const)
        .map(([key, label]) => <button key={key} type="button" aria-pressed={shapeSection === key} onClick={() => {
          setShapeSection(key);
          if (editor !== "shape") guard(() => setEditor("shape"));
        }}>{label}</button>)}
    </div>}
    {productAssembly && confirmed === design && <p className="product-confirmed" role="status">{product("exteriorConfirmed")}</p>}
    {historyWorkspace && <label className="history-editor-toggle"><input type="checkbox" checked={editorOpen}
      onChange={event => setEditorOpen(event.currentTarget.checked)} /> {product("vehicle")}</label>}
    <div className="workspace" hidden={historyWorkspace && !editorOpen}>
      <section className="viewport-panel" aria-label={text("observation")}>
        {productAssembly && <div className="product-panel-title">
          <strong>{product(screen === "parts" ? "shapePreview" : "rocketView")}</strong><span>{product("relativeView")}</span>
        </div>}
        {!productAssembly && <div className="view-toolbar">
          {examplePicker}
          <VehicleViewChooser locale={locale} mode={view.mode} select={changeView} />
          <label>{text("direction")}<select value={settings.view} disabled={!ready || !visualMode}
            onChange={event => changeDirection(event.target.value as View)}>
            {views.map(view => <option key={view} value={view}>{text(view)}</option>)}
          </select></label>
          <div className="zoom-controls" role="group" aria-label={text("viewTools")}>
            <button disabled={!ready || !visualMode} onClick={() => renderer.current?.zoom(1.25)}>{text("zoomIn")}</button>
            <button disabled={!ready || !visualMode} onClick={() => renderer.current?.zoom(0.8)}>{text("zoomOut")}</button>
            <button disabled={!ready || !visualMode} onClick={() => renderer.current?.restoreView()}>{text("resetView")}</button>
            <button disabled={!ready || !visualMode || !sourcePart} onClick={() => renderer.current?.center()}>{text("center")}</button>
            <button type="button" disabled={!ready || !canvasPlacement} aria-pressed={movingOnCanvas} className="placement-toggle" onClick={() => {
              gestures.cancel(); setPlacementMode(value => !value);
            }}>{assembly("moveParts")}</button>
          </div>
        </div>}
        <div className="vehicle-view-pair" data-matched-views={paired || undefined} data-view-design={paired ? scene.designId : undefined}>
        {paired && <strong className="section-view-title">{viewText("cutaway")}</strong>}
        <div className="viewport" role="region" aria-label={paired ? viewText("cutaway") : text("viewport")} tabIndex={ready && visualMode ? 0 : undefined}
          data-view={view.mode} data-placement={movingOnCanvas || undefined} data-drop={gestures.marker === "canvas" || undefined}
          aria-describedby={ready && visualMode ? "vehicle-keys" : undefined} onKeyDown={visualMode ? viewKeyboard : undefined}
          onDragOver={canvasPlacement ? gestures.canvasDragOver : undefined} onDrop={canvasPlacement ? gestures.canvasDrop : undefined}
          onDragLeave={gestures.canvasLeave}>
          <canvas ref={canvas} aria-hidden="true" hidden={status === "unavailable" || !visualMode} onPointerDownCapture={gestures.pointerDown}
            onPointerMove={gestures.pointerMove} onPointerUp={gestures.pointerUp} onPointerCancel={gestures.cancelPointer}
            onLostPointerCapture={gestures.cancelPointer} />
          {visualMode && !ready && <p className="viewport-message" role="status">{status === "loading" ? text("loading") : vehicle("noCanvas")}</p>}
          {visualMode && ready && parts.length === 1 && <p className="viewport-message empty-assembly">{assembly("empty")}</p>}
          {visualMode && noVisibleSelection && <p className="viewport-message empty-assembly">{viewText("emptySelection")}</p>}
          {!visualMode && <VehicleQuantityView mode={view.mode as QuantityView} locale={locale}
            link={history.science.current} openExperiment={goToExperiments} />}
        </div>
        {paired && <>
          <strong className="exploded-view-title">{viewText("exploded")}</strong>
          <div className="viewport exploded-view" role="region" aria-label={viewText("exploded")} data-view="exploded">
            <canvas ref={exploded.canvas} aria-hidden="true" hidden={exploded.status === "unavailable"} />
            {exploded.status !== "ready" && <p className="viewport-message" role="status">
              {exploded.status === "loading" ? text("loading") : vehicle("noCanvas")}</p>}
          </div>
        </>}
        </div>
        {productAssembly ? <ProductViewTools locale={locale} view={settings.view} enabled={ready && visualMode} direction={changeDirection}
          zoom={factor => { renderer.current?.zoom(factor); exploded.renderer.current?.zoom(factor); }}
          reset={() => { renderer.current?.restoreView(); exploded.renderer.current?.restoreView(); }} />
          : <VehicleViewControls locale={locale} view={view} setView={setView} exterior={() => changeView("exterior")} />}
        {productAssembly && screen === "vehicle" && inspectionModes}
        <p className="help vehicle-view-status" aria-live="polite">{view.mode === "cutaway" ? viewText("cutHelp")
          : view.mode === "exploded" ? viewText("explodedHelp") : view.mode === "exterior" ? "" : viewText(view.mode)}</p>
        {ready && visualMode && <p id="vehicle-keys" className="help">{movingOnCanvas ? assembly("directHelp") : text("viewHelp")}
          {!canvasPlacement && <> {viewText("placementHelp")}</>}</p>}
        {parts.length === 1 && !ready && <p className="help">{assembly("empty")}</p>}
        {preview && <p className="help" role="status">{component("preview")}</p>}
      </section>
      <ProductInspector locale={locale} name={screen === "section" ? viewText("look") : product("partsSheet")}
        sheet={productAssembly} dialogRef={properties} actions={productAssembly ? confirmExterior : undefined}>
        <div className="assembly-library">
        <PartLibrary locale={locale} initiallyOpen={fragmentParams().has("screen")} groups={groups} destination={destination.id} onDestination={setDestination}
          name={labels.part} edit={edit} dragStart={gestures.dragStart} dragEnd={gestures.stopDrag} />
        {productAssembly && <details>
          <summary>{assembly("workspace")}</summary>{examplePicker}{displayMode}{rocketActions}
          <VehicleViewChooser locale={locale} mode={view.mode} select={changeView} />
          <button type="button" disabled={!ready || !canvasPlacement} aria-pressed={movingOnCanvas} onClick={() => {
            gestures.cancel(); setPlacementMode(value => !value);
            if (properties.current?.matches(":modal")) properties.current.close();
          }}>{assembly("moveParts")}</button>
          <button type="button" disabled={!ready || !visualMode || !sourcePart} onClick={() => renderer.current?.center()}>{text("center")}</button>
        </details>}
        </div>
        <div className="assembly-properties">
        {productAssembly && <VehicleViewControls locale={locale} view={view} setView={setView} exterior={() => changeView("exterior")} />}
        <AssemblyTree key={active} parts={scene.parts} locale={locale} name={labels.part} selected={picked} choose={select} advanced={advanced}
          multi={multi} setMulti={setMulti} clear={() => guard(() => chooseParts([]))} dragStart={gestures.dragStart}
          dragEnd={gestures.stopDrag} dragOver={gestures.treeDragOver} dropOn={gestures.treeDrop} dropMarker={gestures.marker} />
        {shownPart && sourcePart && <section aria-label={vehicle("selected")}>
          <h2>{labels.part(shownPart.id, shownPart.name)}</h2>
          {parent && <p className="help">{vehicle("parent")} · {labels.part(parent.id, parent.name)}</p>}
          {selected.length > 1 && <p className="help" aria-live="polite">{assembly("selectedCount", { count: count.format(selected.length) })}</p>}
          {advanced && <details className="advanced-assembly">
            <summary>{viewText("technical")}</summary>
            <dl className="facts">
              <dt>{text("objectId")}</dt><dd>{sourcePart.id}</dd>
              <dt>{assembly("connections")}</dt><dd>{sourcePart.slotId ?? "—"}</dd>
              <dt>{text("positionAxes")}</dt><dd>{sourcePart.pose.offset.join(", ")}</dd>
              <dt>{text("orientation")}</dt><dd>{sourcePart.pose.orientation.join(", ")}</dd>
            </dl>
            <p className="help">{assembly("placementHelp")}</p>
          </details>}
          {editor === "shape"
            ? <PartEditor key={sourcePart.id} design={design} part={sourcePart} locale={locale}
              {...(productAssembly && screen === "parts" && { section: shapeSection, formId: "product-shape-form" })}
              onPreview={setPreview} onApply={saveAppearance} onCancel={closeEditor} onDirty={setDirty} />
            : editor === "placement"
              ? <PlacementForm key={sourcePart.id} part={sourcePart} locale={locale} onDirty={setDirty} onPreview={previewPosition}
                onCancel={closeEditor} onApply={pose => {
                  if (perform({ type: "place", locations: new Map([[sourcePart.id, pose]]) })) closeEditor();
                }} />
              : editor === "education" && sourcePart.kind === "engine" ? <Suspense fallback={<p className="help">{text("loading")}</p>}>
                <EngineEducationEditor key={sourcePart.id} value={engineSetting} locale={locale}
                  onDirty={setDirty} onApply={saveEngineEducation} onCancel={closeEducation} onExperiment={openScience} />
              </Suspense> : <>
                <label className="check"><input type="checkbox" checked={sourcePart.visible}
                  onChange={event => edit({ type: "visibility", ids: [sourcePart.id], visible: event.target.checked })} />{vehicle("showPart")}</label>
                <div className="editor-actions">
                  <button type="button" onClick={() => guard(() => {
                    setEditor("shape"); setApplied(false); setEducationApplied(false);
                  })}>{component("edit")}</button>
                  {sourcePart.parentId !== null && <button type="button" onClick={() => guard(() => setEditor("placement"))}>{assembly("placement")}</button>}
                  {sourcePart.kind === "engine" && <button ref={engineButton} type="button" onClick={() => guard(() => {
                    setEditor("education"); setApplied(false); setEducationApplied(false);
                  })}>{propulsion("settings")}</button>}
                </div>
                {sourcePart.kind === "engine" && <p className="help engine-summary">
                  {propulsion("educationOnly")} · {engineSetting
                    ? engineSetting.customMethod || propulsion(enginePresets[engineSetting.preset.id].nameKey)
                    : propulsion("unconfigured")}
                  {engineSetting?.name ? " · " + engineSetting.name : ""}
                </p>}
                {applied && <p role="status">{component("applied")}</p>}
                {educationApplied && <p role="status">{propulsion("applied")}</p>}
              </>}
          <div className="editor-actions">
            <button type="button" onClick={() => edit({ type: "add", parent: destination.id, kind: "group" })}>{assembly("addGroup")}</button>
            <button type="button" disabled={!movable.length} onClick={() => edit({ type: "duplicate", ids: movable })}>{assembly("duplicate")}</button>
            <button type="button" disabled={!movable.length} onClick={removeParts}>{assembly("remove")}</button>
            <button type="button" disabled={siblingIndex < 1} onClick={() => changeOrder(true)}>{assembly("up")}</button>
            <button type="button" disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1} onClick={() => changeOrder(false)}>{assembly("down")}</button>
            {multi && <>
              <button type="button" onClick={() => edit({ type: "visibility", ids: selected, visible: true })}>{assembly("show")}</button>
              <button type="button" onClick={() => edit({ type: "visibility", ids: selected, visible: false })}>{assembly("hide")}</button>
            </>}
          </div>
          <ConnectionEditor key={sourcePart.id + "/" + sourcePart.parentId + "/" + sourcePart.slotId} expanded={shapeSection === "connections"}
            design={design} part={sourcePart} name={labels.part} locale={locale} edit={edit} />
        </section>}
        {advanced && <details className="advanced-assembly">
          <summary>{viewText("revisions")}</summary>
          <dl className="facts" data-assembly-revisions>
            <dt>{vehicle("data")}</dt><dd>v{design.version} · {count.format(design.visualRevision)}</dd>
            <dt>{propulsion("document")}</dt><dd>v{history.education.version} · {count.format(history.education.educationRevision)}</dd>
            <dt>{scienceText("linkData")}</dt><dd>v{history.science.version} · {count.format(history.science.revision)}</dd>
            {issue && <><dt>{text("errorCode")}</dt><dd>{issue.code} · {issue.path}</dd></>}
          </dl>
        </details>}
        {advanced && <details className="advanced-assembly">
          <summary>{viewText("viewBudget")}</summary>
          <dl className="facts">
            <dt>{viewText("vertices")}</dt><dd>{count.format(presentation?.parts.reduce((sum, item) =>
              sum + (item.source.appearance?.vertices.length ?? 0), 0) ?? 0)}</dd>
            <dt>{text("quality")}</dt><dd>{text(settings.quality)}</dd>
          </dl>
        </details>}
        <details>
          <summary>{text("display")}</summary>
          <div className="assembly-fields">
            <label>{text("quality")}<select value={settings.quality} disabled={!ready}
              onChange={event => setSettings({ ...settings, quality: event.target.value as Quality })}>
              {qualities.map(value => <option key={value} value={value}>{text(value)}</option>)}
            </select></label>
            <label className="check"><input type="checkbox" checked={!settings.hiddenLayers.includes("grid")}
              onChange={event => setSettings({ ...settings, hiddenLayers: event.target.checked ? [] : ["grid"] })} />{assembly("grid")}</label>
            <label className="check"><input type="checkbox" checked={snap}
              onChange={event => setSnap(event.target.checked)} />{assembly("snap")}</label>
            <label>{assembly("step")}<select value={step} onChange={event => setStep(Number(event.target.value))}>
              {[0.1, 0.25, 0.5, 1].map(value => <option key={value} value={value}>{count.format(value)}</option>)}
            </select></label>
            <div className="editor-actions">
              <button type="button" disabled={movable.length < 2} onClick={() => align(true)}>{assembly("alignH")}</button>
              <button type="button" disabled={movable.length < 2} onClick={() => align(false)}>{assembly("alignV")}</button>
              <button type="button" disabled={!movable.length} onClick={() => edit({ type: "duplicate", ids: movable, reflect: true })}>{assembly("reflect")}</button>
            </div>
          </div>
        </details>
        <details>
          <summary>{vehicle("data")}</summary>
          <p className="help">{vehicle("verified")}</p>
          <pre><code>{JSON.stringify(design, null, 2)}</code></pre>
        </details>
        {(history.education.educationRevision > 1 || history.education.engines.length > 0 || sourcePart?.kind === "engine") &&
          <details onToggle={event => setShowEducationDocument(event.currentTarget.open)}>
            <summary>{propulsion("document")}</summary>
            {showEducationDocument && <pre data-engine-education>{JSON.stringify(history.education, null, 2)}</pre>}
          </details>}
        </div>
      </ProductInspector>
    </div>
    {historyWorkspace ? <section className="vehicle-journal">{journalPanel}</section>
      : <details className="experiment-panel vehicle-journal" onToggle={event => { if (event.currentTarget.open) setShowJournal(true); }}>
        <summary>{historyText("history")}</summary>{showJournal && journalPanel}
      </details>}
    {scienceRequest && <div id="vehicle-experiments"><Suspense fallback={<p className="experiment-panel">{text("loading")}</p>}>
      <ScienceLinkPanel key={design.designId + "/" + (scienceRequest.origin?.partId ?? "") + "/" + (scienceRequest.profile ?? "")}
        locale={locale} theme={settings.theme} request={scienceSource ? scienceRequest : {
          ...(scienceRequest.profile && { profile: scienceRequest.profile }),
        }} vehicle={design} links={history.science}
        records={scienceRecords} onLink={saveScience} onRecord={saveScienceRecord} onClose={() => {
          setScienceRequest(null);
          requestAnimationFrame(() => scienceOpener.current?.focus());
        }} />
    </Suspense></div>}
    <ProjectLibrary locale={locale} onLogo={saveLogo} />
    {confirm && <AssemblyConfirm cancel={assembly(confirm.action === "discard" ? "stay" : "cancel")}
      accept={assembly(confirm.action === "discard" ? "discard" : confirm.action === "close" ? "closeRocket" : "remove")}
      onCancel={() => setConfirm(null)} onAccept={acceptConfirmation}>
      {confirm.action === "discard" ? <p>{assembly("pending")}</p> : confirm.action === "close"
        ? <p>{assembly("closePrompt", { name: confirm.name })}</p>
        : <><p>{assembly("removePrompt", { count: count.format(confirm.count) })}</p><p className="help">{assembly("removeLinks")}</p></>}
    </AssemblyConfirm>}
  </main>
    {launchOpened && <Suspense fallback={<p className="experiment-panel" role="status">{text("loading")}</p>}>
      <LaunchReview locale={locale} choose={choose} vehicle={design} active={launchActive} returnToAssembly={returnFromLaunch}
        startInDesigner={startInDesigner} historyAvailable={historyAvailable} journal={journal} scienceRecords={scienceRecords}
        {...(approvedScience && { science: {
          modelId: approvedScience.snapshot.modelId, version: approvedScience.snapshot.modelVersion,
          verification: approvedScience.verification,
        } })} />
    </Suspense>}
  </>;
}

createRoot(document.getElementById("vehicle-review")!).render(<ProjectProvider><VehicleReview /></ProjectProvider>);
