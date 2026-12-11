import type { FrameDefinition } from "@rocket-laboratory/contracts/science";
import type { RenderSettings, RenderSnapshot, SceneRenderer } from "@rocket-laboratory/contracts/render";
import { bufferSize, initialCamera, move, project, qualities, viewAxes, zoom } from "./projection";
import type { Camera, Size } from "./projection";
import { SnapshotConsumer } from "./scene";
import { drawScene } from "./drawing";
import type { DisplayLabels } from "./drawing";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { AssemblyLabels } from "./assembly-drawing";
import { pickAssembly } from "./assembly-drawing";
import type { VisualVector } from "@rocket-laboratory/contracts/vehicle";

export type CanvasFailure = "initialization" | "drawing" | "context-lost";

export class CanvasRenderer implements SceneRenderer {
  #context: CanvasRenderingContext2D | null = null;
  #observer: ResizeObserver | null = null;
  #scene = new SnapshotConsumer();
  #size: Size = { width: 0, height: 0 };
  #dpr = 1;
  #camera: Camera = initialCamera;
  #settings: RenderSettings = { view: "top", quality: "standard", theme: "dark", hiddenLayers: [] };
  #selected: string | null = null;
  #labels: DisplayLabels | null = null;
  #assembly: AssemblyScene | null = null;
  #assemblyLabels: AssemblyLabels | null = null;
  #part: string | null = null;
  #parts: ReadonlySet<string> | undefined;
  #placementMode = false;
  #assemblyGrid: number | null = null;
  #pending: number | null = null;
  #lastDraw = -Infinity;
  #drag: { id: number; x: number; y: number } | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onFailure: (reason: CanvasFailure) => void) {}

  initialize(): boolean {
    if (this.#context) return true;
    try {
      this.#context = this.canvas.getContext("2d");
      if (!this.#context) throw new Error("Canvas 2D unavailable");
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
    this.#size = { width, height };
    this.#dpr = pixelRatio;
    this.#invalidate();
  }

  setSettings(settings: RenderSettings) {
    this.#settings = { ...settings, hiddenLayers: [...settings.hiddenLayers] };
    this.#invalidate();
  }

  setLabels(labels: DisplayLabels) {
    this.#labels = labels;
    this.#invalidate();
  }

  setAssembly(scene: AssemblyScene | null) {
    this.#assembly = scene;
    this.#invalidate();
  }

  setAssemblyLabels(labels: AssemblyLabels) {
    this.#assemblyLabels = labels;
    this.#invalidate();
  }

  selectPart(id: string | null) {
    this.#part = id;
    this.#parts = undefined;
    this.#invalidate();
  }

  selectAssemblyParts(ids: readonly string[], primary: string | null) {
    this.#part = primary;
    this.#parts = new Set(ids);
    this.#invalidate();
  }

  setPlacementMode(active: boolean, gridStep: number | null = null) {
    this.#placementMode = active;
    this.#assemblyGrid = gridStep !== null && Number.isFinite(gridStep) && gridStep > 0 ? gridStep : null;
    this.#invalidate();
  }

  pickPart(clientX: number, clientY: number) {
    const { left, top } = this.canvas.getBoundingClientRect();
    return this.#assembly ? pickAssembly(this.#assembly, { x: clientX - left, y: clientY - top },
      this.#settings.view, this.#size, this.#camera) : null;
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
    this.#camera = move(this.#camera, x, y);
    this.#invalidate();
  }

  zoom(factor: number) {
    this.#camera = zoom(this.#camera, factor);
    this.#invalidate();
  }

  restoreView() {
    this.#camera = initialCamera;
    this.#invalidate();
  }

  center() {
    const body = this.#assembly ? this.#assembly.parts.find(part => part.id === this.#part)
      : this.#scene.latest?.bodies.find(body => body.id === this.#selected);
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
    if (!ctx || document.hidden) return;
    const buffer = bufferSize(this.#size, this.#dpr, this.#settings.quality);
    try {
      // Shrink one axis before increasing the other to bound intermediate allocations.
      if (buffer.width < this.canvas.width) this.canvas.width = buffer.width;
      if (this.canvas.height !== buffer.height) this.canvas.height = buffer.height;
      if (this.canvas.width !== buffer.width) this.canvas.width = buffer.width;
      if (!buffer.width || !buffer.height) return;
      ctx.setTransform(buffer.width / this.#size.width, 0, 0, buffer.height / this.#size.height, 0, 0);
      const assembly = this.#assembly && { scene: this.#assembly, selected: this.#part,
        ...(this.#parts ? { selectedParts: this.#parts } : {}),
        ...(this.#assemblyGrid === null ? {} : { gridStep: this.#assemblyGrid }), labels: this.#assemblyLabels };
      drawScene(ctx, this.#size, this.#camera, this.#settings, this.#scene, this.#selected, this.#labels, assembly);
    } catch {
      this.#fail("drawing");
    }
  }

  reset() {
    this.#scene.reset();
    this.#selected = null;
    this.#assembly = null;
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
    this.#scene.reset();
    this.#selected = null;
    this.#assembly = null;
    this.#part = null;
    this.#parts = undefined;
    this.#placementMode = false;
    this.#assemblyGrid = null;
    this.#assemblyLabels = null;
    this.#lastDraw = -Infinity;
    this.canvas.width = this.canvas.height = 0;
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
    if (this.#context && this.#pending === null && !document.hidden) {
      this.#pending = requestAnimationFrame(this.#frame);
    }
  }

  #cancelFrame() {
    if (this.#pending !== null) cancelAnimationFrame(this.#pending);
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
