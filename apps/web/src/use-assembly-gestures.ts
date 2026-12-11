import { useRef, useState } from "react";
import type { DragEvent, PointerEvent, RefObject } from "react";
import { editAssembly, groupRelativePoint, worldPlacementEdits } from "@rocket-laboratory/contracts/assembly-editor";
import type { AssemblyEdit } from "@rocket-laboratory/contracts/assembly-editor";
import type { VehicleDesign, VehiclePart, VisualVector } from "@rocket-laboratory/contracts/vehicle";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { AssemblyPart, AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { CanvasRenderer } from "@rocket-laboratory/render-2d";
import type { AssemblyDrag } from "./assembly-controls";

interface Gesture {
  pointer: number;
  document: string;
  revision: number;
  x: number;
  y: number;
  hit: string | null;
  targets: readonly string[];
  toggle: boolean;
}

export function moveTarget(current: VisualVector, delta: VisualVector, snap: boolean, step: number): VisualVector {
  return current.map((value, i) => {
    const amount = delta[i]!;
    if (!amount) return value;
    const next = value + amount;
    return snap ? Math.round(next / step) * step : Number(next.toFixed(6));
  }) as unknown as VisualVector;
}

export function useAssemblyGestures({ design, scene, baseScene, renderer, canvas, placementMode, dirty, multi,
  selected, movable, root, destination, snap, step, select, chooseParts, edit, perform }: {
  design: VehicleDesign; scene: AssemblyScene; baseScene: AssemblyScene;
  renderer: RefObject<CanvasRenderer | null>; canvas: RefObject<HTMLCanvasElement | null>;
  placementMode: boolean; dirty: boolean; multi: boolean; selected: ReadonlySet<string>; movable: readonly string[];
  root: string; destination: VehiclePart; snap: boolean; step: number;
  select: (id: string, toggle: boolean) => void; chooseParts: (ids: readonly string[]) => void;
  edit: (action: AssemblyEdit) => void; perform: (action: AssemblyEdit) => boolean;
}) {
  const gesture = useRef<Gesture | null>(null);
  const frame = useRef<number | null>(null);
  const drag = useRef<AssemblyDrag | null>(null);
  const [marker, setMarker] = useState<string | null>(null);

  function resetFrame() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }

  function cancelPointer() {
    if (!gesture.current) return;
    resetFrame();
    const input = gesture.current;
    gesture.current = null;
    if (canvas.current?.hasPointerCapture(input.pointer)) canvas.current.releasePointerCapture(input.pointer);
    if (input.targets.length) renderer.current?.setAssembly(scene);
  }

  function stopDrag() {
    if (drag.current) {
      resetFrame();
      renderer.current?.setAssembly(scene);
    }
    drag.current = null;
    setMarker(null);
  }

  function cancel() {
    const active = Boolean(gesture.current || drag.current);
    if (active) { cancelPointer(); stopDrag(); }
    return active;
  }

  function dragStart(event: DragEvent, value: AssemblyDrag) {
    cancelPointer();
    drag.current = value;
    event.dataTransfer.setData("application/x-rocket-assembly", "part");
    event.dataTransfer.effectAllowed = "kind" in value ? "copy" : "move";
  }

  function treeTarget(event: DragEvent, target: AssemblyPart) {
    const payload = drag.current;
    if (!payload) return null;
    if ("kind" in payload) return target.kind === "group" ? { marker: target.id + "/inside",
      action: { type: "add", parent: target.id, kind: payload.kind } satisfies AssemblyEdit } : null;
    if (target.id === payload.part || target.ancestors.includes(payload.part)) return null;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (target.kind === "group" && (!target.parentId || event.clientY > bounds.top + bounds.height * 0.32)) {
      return { marker: target.id + "/inside", action: { type: "parent", id: payload.part, parent: target.id } satisfies AssemblyEdit };
    }
    return target.parentId ? { marker: target.id + "/before",
      action: { type: "parent", id: payload.part, parent: target.parentId, before: target.id } satisfies AssemblyEdit } : null;
  }

  function treeDragOver(event: DragEvent, target: AssemblyPart) {
    if (!drag.current) return;
    const intent = treeTarget(event, target);
    if (!intent) { setMarker(null); return; }
    event.preventDefault();
    event.dataTransfer.dropEffect = "kind" in drag.current ? "copy" : "move";
    setMarker(intent.marker);
  }

  function treeDrop(event: DragEvent, target: AssemblyPart) {
    if (!drag.current) return;
    event.preventDefault();
    const intent = treeTarget(event, target);
    stopDrag();
    if (intent) edit(intent.action);
  }

  function dropAction(x: number, y: number): AssemblyEdit | null {
    const payload = drag.current;
    const draw = renderer.current;
    if (!payload || !draw || !("kind" in payload)) return null;
    const origin = baseScene.parts.find(part => part.id === destination.id)!.position;
    const point = draw.displayPoint(x, y, origin);
    const snapped = moveTarget(origin, [point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]], snap, step);
    return { type: "add", kind: payload.kind, parent: destination.id, offset: groupRelativePoint(design, destination, snapped) };
  }

  function showGesturePreview(action: AssemblyEdit) {
    const result = editAssembly(design, action, undefined, true);
    renderer.current?.setAssembly(result.ok ? buildAssemblyScene(result.value.design) : scene);
  }

  function canvasDragOver(event: DragEvent) {
    const action = dropAction(event.clientX, event.clientY);
    if (!action) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setMarker("canvas");
    if (dirty || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (drag.current) showGesturePreview(action);
    });
  }

  function canvasDrop(event: DragEvent) {
    if (!drag.current) return;
    event.preventDefault();
    const action = dropAction(event.clientX, event.clientY);
    stopDrag();
    if (action) edit(action);
  }

  function canvasLeave(event: DragEvent) {
    if (!drag.current || (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) return;
    resetFrame();
    setMarker(null);
    renderer.current?.setAssembly(scene);
  }

  function placeFromGesture(input: Gesture, x: number, y: number): AssemblyEdit {
    const delta = renderer.current?.displayDelta(x - input.x, y - input.y) ?? [0, 0, 0];
    return { type: "place", locations: worldPlacementEdits(design, input.targets, current => moveTarget(current, delta, snap, step)) };
  }

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || !event.isPrimary || gesture.current) return;
    const hit = renderer.current?.pickPart(event.clientX, event.clientY) ?? null;
    const hitPart = baseScene.parts.find(part => part.id === hit);
    const toggle = multi || event.ctrlKey || event.metaKey || event.shiftKey;
    const moving = placementMode && hit && !dirty && !(event.ctrlKey || event.metaKey || event.shiftKey);
    const belongs = selected.has(hit ?? "") || hitPart?.ancestors.some(id => selected.has(id) && id !== root);
    const targets = moving ? belongs ? movable : [hit] : [];
    gesture.current = { document: design.designId, revision: design.visualRevision, pointer: event.pointerId,
      x: event.clientX, y: event.clientY, hit, targets, toggle };
    if (moving) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const input = gesture.current;
    if (!input || input.pointer !== event.pointerId || !input.targets.length) return;
    resetFrame();
    const { clientX, clientY } = event;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (gesture.current === input && input.revision === design.visualRevision && input.document === design.designId) {
        showGesturePreview(placeFromGesture(input, clientX, clientY));
      }
    });
  }

  function pointerUp(event: PointerEvent<HTMLCanvasElement>) {
    const input = gesture.current;
    if (!input || input.pointer !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const inside = event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    const moved = Math.hypot(event.clientX - input.x, event.clientY - input.y) >= 3;
    cancelPointer();
    if (!inside || input.document !== design.designId || input.revision !== design.visualRevision) return;
    if (moved && input.targets.length) {
      if (perform(placeFromGesture(input, event.clientX, event.clientY))) chooseParts(input.targets);
    } else if (!moved && input.hit) select(input.hit, input.toggle);
  }

  return { marker, cancel, cancelPointer, dragStart, stopDrag, treeDragOver, treeDrop, canvasDragOver, canvasDrop, canvasLeave,
    pointerDown, pointerMove, pointerUp };
}
