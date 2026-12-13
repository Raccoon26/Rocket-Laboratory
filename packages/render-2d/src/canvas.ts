import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import type { RenderSettings, RenderSnapshot, SceneRenderer, View } from "@rocket-laboratory/contracts/render";
import { bufferSize, initialCamera, move, project, qualities, viewAxes, zoom } from "./projection";
import type { Camera, Point, Size } from "./projection";
import { SnapshotConsumer } from "./scene";
import { drawScene } from "./drawing";
import type { DisplayLabels } from "./drawing";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { AssemblyLabels, ProjectedAssembly } from "./assembly-drawing";
import { pickAssembly, projectAssembly } from "./assembly-drawing";
import type { VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { defaultVehicleView, presentationFor } from "@rocket-laboratory/contracts/vehicle-view";
import type { VehiclePresentation, VehicleViewSettings } from "@rocket-laboratory/contracts/vehicle-view";
import type { LaunchDisplay } from "@rocket-laboratory/contracts/launch";
import type { SpaceportCapture } from "@rocket-laboratory/contracts/spaceport";
import type { SpaceportDrawing } from "./launch-drawing";
import type { CameraPlan } from "@rocket-laboratory/contracts/camera";
import type { CameraProjectionCache, FrameBatch } from "./workspace";
import { flightPartOffset } from "./flight-drawing";
import { recoveryOffset } from "./recovery-drawing";

export type CanvasFailure = "initialization" | "drawing" | "context-lost";
export type CameraGesture = { kind: "pan"; x: number; y: number } | { kind: "zoom"; factor: number } | { kind: "reset" };
export interface CanvasOptions {
  /** The caller owns the pixel dimensions and schedules every draw. */
  readonly manual?: boolean;
  /** Frame new assembly designs and the default view to the available space. */
  readonly fitAssembly?: boolean;
  readonly scheduler?: FrameBatch;
  readonly cache?: CameraProjectionCache;
  readonly source?: SnapshotConsumer;
  readonly gesture?: (action: CameraGesture) => void;
}

export class CanvasRenderer implements SceneRenderer {
  #context: CanvasRenderingContext2D | null = null;
  #observer: ResizeObserver | null = null;
  #scene: SnapshotConsumer;
  #unsubscribe: (() => void) | null = null;
  #size: Size = { width: 0, height: 0 };
  #dpr = 1;
  #camera: Camera = initialCamera;
  #plan: CameraPlan | null = null;
  #maxPixels = Infinity;
  #settings: RenderSettings = { view: "top", quality: "standard", theme: "dark", hiddenLayers: [] };
  #selected: string | null = null;
  #labels: DisplayLabels | null = null;
  #assembly: AssemblyScene | null = null;
  #viewSettings = defaultVehicleView;
  #presentation: VehiclePresentation | null = null;
  #projected: { view: View; size: Size; zoom: number; drawing: ProjectedAssembly } | null = null;
  #overviewCamera: Camera | null = null;
  #fitRequested = false;
  #launchDisplay: LaunchDisplay | null = null;
  #launchAnchor: VisualVector = [0, 0, 0];
  #siteCache: { source: SpaceportCapture; size: Size; zoom: number; view: View; facilities: boolean; targetId?: string;
    presentation: VehiclePresentation; drawing: ProjectedAssembly } | null = null;
  #assemblyLabels: AssemblyLabels | null = null;
  #logos: ReadonlyMap<string, CanvasImageSource> | undefined;
  #part: string | null = null;
  #parts: ReadonlySet<string> | undefined;
  #placementMode = false;
  #assemblyGrid: number | null = null;
  #pending: number | null = null;
  #lastDraw = -Infinity;
  #drag: { id: number; x: number; y: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onFailure: (reason: CanvasFailure) => void,
    private readonly options: CanvasOptions = {}) {
    this.#scene = options.source ?? new SnapshotConsumer();
  }

  initialize(): boolean {
    if (this.#context) return true;
    try {
      this.#context = this.canvas.getContext("2d");
      if (!this.#context) throw new Error("Canvas 2D unavailable");
      if (this.options.manual) {
        this.canvas.addEventListener("contextlost", this.#lost);
        return true;
      }
      this.#observer = new ResizeObserver(this.#measure);
      this.#observer.observe(this.canvas);
      window.addEventListener("resize", this.#measure);
      document.addEventListener("visibilitychange", this.#visibility);
      this.canvas.addEventListener("contextlost", this.#lost);
      this.canvas.addEventListener("pointerdown", this.#down);
      this.canvas.addEventListener("pointermove", this.#move);
      this.canvas.addEventListener("pointerup", this.#up);
      this.canvas.addEventListener("pointercancel", this.#up);
      this.canvas.addEventListener("lostpointercapture", this.#up);
      if (this.options.source) this.#unsubscribe = this.options.source.subscribe(this.#notify);
      this.#measure();
      return true;
    } catch {
      this.#fail("initialization");
      return false;
    }
  }

  begin(runId: string, frame: FrameDefinition): boolean {
    if (!this.#scene.begin(runId, frame)) return false;
    this.#selected = null;
    this.#invalidate();
    return true;
  }

  receive(snapshot: RenderSnapshot): boolean {
    if (!this.#scene.receive(snapshot)) return false;
    this.#selected ??= this.#scene.latest?.bodies[0]?.id ?? null;
    this.#invalidate();
    return true;
  }

  finish() { this.#scene.finish(); }

  resize(width: number, height: number, pixelRatio: number) {
    if (this.#size.width !== width || this.#size.height !== height) {
      this.#size = { width, height };
      this.#fitRequested ||= this.#viewSettings.mode === "component" || this.#launchDisplay !== null;
    } else if (this.#dpr === pixelRatio) return;
    this.#dpr = pixelRatio;
    this.#invalidate();
  }

  setSettings(settings: RenderSettings) {
    if (settings.view !== this.#settings.view) {
      this.#fitRequested ||= this.#viewSettings.mode === "component" || this.#launchDisplay !== null;
    }
    this.#settings = { ...settings, hiddenLayers: [...settings.hiddenLayers] };
    this.#invalidate();
  }

  setCameraPlan(plan: CameraPlan | null, maxPixels = Infinity) {
    if (plan === this.#plan && maxPixels === this.#maxPixels) return;
    this.#plan = plan;
    this.#maxPixels = maxPixels;
    if (this.canvas.width * this.canvas.height > maxPixels) this.canvas.width = this.canvas.height = 0;
    this.#invalidate();
  }

  cameraOffset() {
    const visible = this.#displayCamera();
    return { view: this.#settings.view, zoom: visible.zoom / this.#camera.zoom,
      pan: [visible.x - this.#camera.x, visible.y - this.#camera.y] as const };
  }

  setLabels(labels: DisplayLabels) {
    this.#labels = labels;
    this.#invalidate();
  }

  setAssembly(scene: AssemblyScene | null) {
    if (scene === this.#assembly) return;
    this.#fitRequested ||= this.options.fitAssembly === true && scene !== null && scene.designId !== this.#assembly?.designId;
    this.#assembly = scene;
    this.#fitRequested ||= this.#launchDisplay !== null;
    this.#invalidateAssembly();
  }

  setAssemblyLogos(logos?: ReadonlyMap<string, CanvasImageSource>) {
    if (this.#logos === logos) return;
    this.#logos = logos;
    this.#invalidate();
  }

  setLaunchDisplay(display: LaunchDisplay | null) {
    if (this.#launchDisplay === display) return;
    if (Boolean(display) !== Boolean(this.#launchDisplay)) this.#fitRequested = Boolean(display);
    if (display?.spaceport !== this.#launchDisplay?.spaceport) this.#siteCache = null;
    this.#launchDisplay = display;
    this.#invalidate();
  }

  setAssemblyView(settings: VehicleViewSettings) {
    if (settings === this.#viewSettings) return;
    if (settings.mode === "component" && this.#viewSettings.mode !== "component") {
      this.#overviewCamera = this.#camera;
      this.#fitRequested = true;
    } else if (settings.mode !== "component" && this.#overviewCamera) {
      this.#camera = this.#overviewCamera;
      this.#overviewCamera = null;
      this.#fitRequested = false;
    }
    this.#viewSettings = settings;
    this.#invalidateAssembly();
  }

  setAssemblyLabels(labels: AssemblyLabels) {
    this.#assemblyLabels = labels;
    this.#invalidate();
  }

  selectPart(id: string | null) {
    if (this.#part === id && !this.#parts) return;
    this.#part = id;
    this.#parts = undefined;
    this.#fitRequested ||= this.#viewSettings.mode === "component";
    this.#invalidateAssembly();
  }

  selectAssemblyParts(ids: readonly string[], primary: string | null) {
    if (this.#part === primary && ids.length === this.#parts?.size && ids.every(id => this.#parts?.has(id))) return;
    this.#part = primary;
    this.#parts = new Set(ids);
    this.#fitRequested ||= this.#viewSettings.mode === "component";
    this.#invalidateAssembly();
  }

  setPlacementMode(active: boolean, gridStep: number | null = null) {
    this.#placementMode = active;
    this.#assemblyGrid = gridStep !== null && Number.isFinite(gridStep) && gridStep > 0 ? gridStep : null;
    this.#invalidate();
  }

  pickPart(clientX: number, clientY: number) {
    if (!this.#assembly) return null;
    const { left, top } = this.canvas.getBoundingClientRect();
    const drawing = this.#assemblyDrawing(this.#display());
    return pickAssembly(drawing, { x: clientX - left - this.#camera.x, y: clientY - top - this.#camera.y });
  }

  displayDelta(x: number, y: number): VisualVector {
    const [horizontal, vertical] = viewAxes[this.#settings.view];
    const delta: [number, number, number] = [0, 0, 0];
    delta[horizontal] = x / this.#camera.zoom;
    delta[vertical] = -y / this.#camera.zoom;
    return delta;
  }

  displayPoint(clientX: number, clientY: number, reference: VisualVector): VisualVector {
    const start = this.canvas.getBoundingClientRect();
    const projected = project(reference, this.#settings.view, this.#size, this.#camera)!;
    const [dx, dy, dz] = this.displayDelta(clientX - start.left - projected.x, clientY - start.top - projected.y);
    return [reference[0] + dx, reference[1] + dy, reference[2] + dz];
  }

  pan(x: number, y: number) {
    if (this.options.gesture) { this.options.gesture({ kind: "pan", x, y }); return; }
    this.#camera = move(this.#camera, x, y);
    this.#invalidate();
  }

  zoom(factor: number) {
    if (this.options.gesture) { this.options.gesture({ kind: "zoom", factor }); return; }
    this.#camera = zoom(this.#camera, factor);
    this.#invalidate();
  }

  restoreView() {
    if (this.options.gesture) { this.options.gesture({ kind: "reset" }); return; }
    this.#camera = initialCamera;
    this.#fitRequested = this.#viewSettings.mode === "component" || this.#launchDisplay !== null || this.options.fitAssembly === true;
    this.#invalidate();
  }

  center() {
    if (this.#assembly) {
      if (this.#viewSettings.mode === "component") this.#fitRequested = true;
      else if (this.#part) {
        const reference = this.#assembly.parts.find(part => part.id === this.#part);
        const origin = { x: 0, y: 0, zoom: this.#camera.zoom };
        const point = this.#assemblyDrawing(this.#display()).centers.get(this.#part)
          ?? (reference && project(reference.position, this.#settings.view, this.#size, origin));
        if (point) this.#camera = move(origin, this.#size.width / 2 - point.x, this.#size.height / 2 - point.y);
      }
      this.#invalidate();
      return;
    }
    const body = this.#scene.latest?.bodies.find(body => body.id === this.#selected);
    if (!body) return;
    const zero = { x: 0, y: 0, zoom: this.#camera.zoom };
    const point = project(body.position, this.#settings.view, this.#size, zero);
    if (point) {
      this.#camera = move(zero, this.#size.width / 2 - point.x, this.#size.height / 2 - point.y);
      this.#invalidate();
    }
  }

  draw() {
    const ctx = this.#context;
    if (!ctx || (!this.options.manual && document.hidden)) return;
    const buffer = bufferSize(this.#size, this.#dpr, this.#settings.quality, this.#maxPixels);
    try {
      // Shrink one axis before increasing the other to bound intermediate allocations.
      if (buffer.width < this.canvas.width) this.canvas.width = buffer.width;
      if (this.canvas.height !== buffer.height) this.canvas.height = buffer.height;
      if (this.canvas.width !== buffer.width) this.canvas.width = buffer.width;
      if (!buffer.width || !buffer.height) return;
      ctx.setTransform(buffer.width / this.#size.width, 0, 0, buffer.height / this.#size.height, 0, 0);
      const view = this.#assembly ? this.#display() : null;
      if (view && this.#fitRequested) this.#fitSelection(view);
      const camera = this.#displayCamera();
      const assembly = view && { view, projected: this.#assemblyDrawing(view, camera.zoom), selected: this.#part,
        ...(this.#logos && { logos: this.#logos }),
        ...(this.#parts ? { selectedParts: this.#parts } : {}),
        ...(this.#assemblyGrid === null ? {} : { gridStep: this.#assemblyGrid }), labels: this.#assemblyLabels };
      const anchor = this.#launchDisplay && project(this.#launchAnchor, this.#settings.view, this.#size, camera);
      const recovery = this.#launchDisplay?.moment.recovery;
      const target = recovery?.capture?.facility;
      const site = anchor && this.#launchDisplay?.spaceport && !this.#launchDisplay.moment.flight &&
        (!recovery || (target && !recovery.reentry))
        ? this.#spaceportDrawing(this.#launchDisplay.spaceport, anchor, this.#launchDisplay.facilities, camera.zoom, target) : null;
      const launch = this.#launchDisplay && anchor ? { display: this.#launchDisplay, anchor, ...(site && { site }) } : undefined;
      drawScene(ctx, this.#size, camera, this.#settings, this.#scene, this.#selected, this.#labels, assembly, launch);
    } catch {
      this.#fail("drawing");
    }
  }

  reset() {
    if (!this.options.source) this.#scene.reset();
    this.#selected = null;
    this.#assembly = null;
    this.#clearAssemblyView();
    this.#part = null;
    this.#parts = undefined;
    this.restoreView();
  }

  dispose() {
    this.#cancelFrame();
    this.#observer?.disconnect();
    this.#observer = null;
    window.removeEventListener("resize", this.#measure);
    document.removeEventListener("visibilitychange", this.#visibility);
    this.canvas.removeEventListener("contextlost", this.#lost);
    this.canvas.removeEventListener("pointerdown", this.#down);
    this.canvas.removeEventListener("pointermove", this.#move);
    this.canvas.removeEventListener("pointerup", this.#up);
    this.canvas.removeEventListener("pointercancel", this.#up);
    this.canvas.removeEventListener("lostpointercapture", this.#up);
    if (this.#drag && this.canvas.hasPointerCapture(this.#drag.id)) this.canvas.releasePointerCapture(this.#drag.id);
    this.#drag = null;
    this.#context = null;
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    if (!this.options.source) this.#scene.reset();
    this.#selected = null;
    this.#assembly = null;
    this.#clearAssemblyView();
    this.#part = null;
    this.#parts = undefined;
    this.#placementMode = false;
    this.#assemblyGrid = null;
    this.#assemblyLabels = null;
    this.#lastDraw = -Infinity;
    this.#plan = null;
    this.canvas.width = this.canvas.height = 0;
  }

  #clearAssemblyView() {
    this.#viewSettings = defaultVehicleView;
    this.#presentation = null;
    this.#projected = null;
    this.#logos = undefined;
    this.#overviewCamera = null;
    this.#fitRequested = false;
    this.#launchDisplay = null;
    this.#launchAnchor = [0, 0, 0];
    this.#siteCache = null;
  }

  #invalidateAssembly() {
    this.#presentation = null;
    this.#projected = null;
    this.#invalidate();
  }

  #display() {
    return this.#presentation ??= presentationFor(this.#assembly!, this.#viewSettings,
      this.#parts ?? new Set(this.#part === null ? [] : [this.#part]));
  }

  #displayCamera(): Camera {
    const plan = this.#plan;
    const base = this.#camera;
    if (!plan) return base;
    const { width, height } = this.#size;
    const view = this.#settings.view;
    const pan = { x: plan.pan[0], y: plan.pan[1] };
    if (plan.fit?.length) {
      const [u, v] = viewAxes[view];
      const horizontal = plan.fit.map(point => point[u]);
      const vertical = plan.fit.map(point => point[v]);
      const left = Math.min(...horizontal), right = Math.max(...horizontal);
      const bottom = Math.min(...vertical), top = Math.max(...vertical);
      const scale = Math.min(width * 0.7 / Math.max(1e-9, right - left), height * 0.7 / Math.max(1e-9, top - bottom));
      const level = zoom({ ...base, zoom: scale }, plan.zoom).zoom;
      return { zoom: level, x: pan.x - (left + right) * level / 2, y: pan.y + (bottom + top) * level / 2 };
    }
    const level = zoom(base, plan.zoom).zoom;
    const target = plan.anchor;
    if (!target) return { zoom: level, x: base.x + pan.x, y: base.y + pan.y };
    const display = this.#launchDisplay;
    const reduced = display?.effects === "reduced";
    let position = target.kind === "body" ? this.#scene.latest?.bodies.find(body => body.id === target.id)?.position ?? target.position
      : target.position;
    let shift: Point = { x: 0, y: 0 };
    if (display && target.kind === "facility") {
      const reference = display.moment.recovery?.capture?.facility?.anchor ?? display.spaceport?.pad ?? [0, 0, 0];
      position = [position[0] + this.#launchAnchor[0] - reference[0], position[1] + this.#launchAnchor[1] - reference[1],
        position[2] + this.#launchAnchor[2] - reference[2]];
      if (display.moment.recovery?.scenario === "transport" && display.moment.recovery.capture?.facility?.id === target.id) {
        shift = recoveryOffset(this.#size, display.moment.recovery, reduced);
      }
    } else if (display) {
      if (display.moment.recovery) shift = recoveryOffset(this.#size, display.moment.recovery, reduced);
      else {
        const part = target.partKind && display.moment.flight
          ? flightPartOffset(this.#size, display.moment.flight, target.partKind, reduced) : null;
        shift = { x: part?.x ?? 0, y: (part?.y ?? 0) - display.moment.lift * height * 0.42 };
      }
    }
    const point = project(position, view, this.#size, { x: 0, y: 0, zoom: level });
    return point ? { zoom: level, x: width / 2 - point.x - shift.x + pan.x, y: height / 2 - point.y - shift.y + pan.y }
      : { ...base, zoom: level };
  }

  #assemblyDrawing(display: VehiclePresentation, displayZoom?: number) {
    const { view } = this.#settings;
    const size = this.#size;
    if (this.#fitRequested && size.width > 0 && size.height > 0) this.#fitSelection(display);
    const zoom = displayZoom ?? this.#camera.zoom;
    const cached = this.#projected;
    if (cached?.view === view && cached.size === size && cached.zoom === zoom) return cached.drawing;
    const create = () => projectAssembly(display, view, size, { x: 0, y: 0, zoom });
    const drawing = this.options.cache && this.#launchDisplay && this.#assembly && this.#viewSettings === defaultVehicleView && !this.#part
      ? this.options.cache.get(this.#assembly, [view, size.width, size.height, zoom].join("/"), create) : create();
    this.#projected = { view, size, zoom, drawing };
    return drawing;
  }

  #spaceportDrawing(source: SpaceportCapture, anchor: Point, facilities: boolean, zoom: number,
    target?: { readonly id: string; readonly anchor: VisualVector }): SpaceportDrawing {
    const size = this.#size;
    const { view } = this.#settings;
    const origin = { x: 0, y: 0, zoom };
    let cached = this.#siteCache;
    if (!cached || cached.source !== source || cached.size !== size || cached.view !== view || cached.targetId !== target?.id ||
      cached.zoom !== zoom || cached.facilities !== facilities) {
      let scene = source.scene;
      if (!facilities) {
        const pads = new Set(target ? [target.id] : source.design.facilities.filter(part => part.kind === "pad").map(part => part.id));
        scene = { ...scene, parts: scene.parts.filter(part => pads.has(part.id)) };
      }
      const presentation = presentationFor(scene, defaultVehicleView, new Set());
      const create = () => projectAssembly(presentation, view, size, origin);
      const drawing = this.options.cache?.get(source, [view, size.width, size.height, zoom, facilities, target?.id].join("/"), create) ?? create();
      cached = { source, size, zoom, view, facilities, ...(target && { targetId: target.id }),
        presentation, drawing };
      this.#siteCache = cached;
    }
    const pad = project(target?.anchor ?? source.pad ?? [0, 0, 0], view, size, origin)!;
    return { assembly: { view: cached.presentation, projected: cached.drawing, selected: null, labels: null },
      pan: { x: anchor.x - pad.x, y: anchor.y - pad.y } };
  }

  #fitSelection(display: VehiclePresentation) {
    const [horizontal, vertical] = viewAxes[this.#settings.view];
    let left = Infinity;
    let right = -Infinity;
    let bottom = Infinity;
    let top = -Infinity;
    for (const { source } of display.parts) {
      for (const point of source.appearance?.vertices ?? []) {
        left = Math.min(left, point[horizontal]);
        right = Math.max(right, point[horizontal]);
        bottom = Math.min(bottom, point[vertical]);
        top = Math.max(top, point[vertical]);
      }
    }
    if (Number.isFinite(left)) {
      const { width, height } = this.#size;
      const staged = this.#launchDisplay !== null;
      const target = Math.min(width * (staged ? 0.55 : 0.8) / Math.max(0.05, right - left),
        height * (staged ? 0.25 : 0.72) / Math.max(0.05, top - bottom), 240);
      const center = (left + right) / 2;
      this.#camera = { zoom: target, x: -center * target, y: staged ? height * 0.24 + bottom * target : (bottom + top) * target / 2 };
      if (staged) {
        const anchor: [number, number, number] = [0, 0, 0];
        anchor[horizontal] = center;
        anchor[vertical] = bottom;
        this.#launchAnchor = anchor;
      }
    }
    this.#fitRequested = false;
  }

  #measure = () => {
    const rect = this.canvas.getBoundingClientRect();
    this.resize(rect.width, rect.height, window.devicePixelRatio);
  };

  #visibility = () => {
    if (document.hidden) this.#cancelFrame();
    else this.#invalidate();
  };

  #invalidate() {
    if (!this.options.manual && this.#context && this.#pending === null && !document.hidden) {
      this.#pending = this.options.scheduler?.request(this.#frame) ?? requestAnimationFrame(this.#frame);
    }
  }

  #notify = () => this.#invalidate();

  #cancelFrame() {
    if (this.#pending !== null) {
      if (this.options.scheduler) this.options.scheduler.cancel(this.#pending);
      else cancelAnimationFrame(this.#pending);
    }
    this.#pending = null;
  }

  #frame = (now: number) => {
    this.#pending = null;
    if (!this.#context || document.hidden) return;
    if (now - this.#lastDraw < 1000 / qualities[this.#settings.quality].fps - 0.5) {
      this.#invalidate();
      return;
    }
    this.#lastDraw = now;
    this.draw();
  };

  #fail(reason: CanvasFailure) {
    this.dispose();
    this.onFailure(reason);
  }

  #lost = () => this.#fail("context-lost");
  #down = (event: PointerEvent) => {
    if (event.button !== 0 || this.#drag || this.#placementMode) return;
    this.canvas.setPointerCapture(event.pointerId);
    this.#drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  #move = (event: PointerEvent) => {
    const drag = this.#drag;
    if (!drag || event.pointerId !== drag.id) return;
    this.pan(event.clientX - drag.x, event.clientY - drag.y);
    this.#drag = { id: drag.id, x: event.clientX, y: event.clientY };
  };
  #up = (event: PointerEvent) => {
    if (event.pointerId === this.#drag?.id) this.#drag = null;
  };
}
