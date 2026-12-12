import { componentKinds, defaultAppearance, legacyKinds } from "./component-shapes";
import { composeVisual, rotateVisual } from "./vehicle-scene";
import { VEHICLE_VERSION, decodeVehicle, encodeVehicle, reviseVehicle, vehicleId, vehicleLimits } from "./vehicle";
import type { PartKind, PhysicsProfile, VehicleDesign, VehicleErrorCode, VehiclePart, VehicleResult, VisualPose, VisualRotation, VisualSlot, VisualVector } from "./vehicle";
import { decodeEngineEducation, editEngineEducation, emptyEngineEducation, encodeEngineEducation,
  reconcileEngineEducation, restoreEngineEducation } from "./engine-education";
import type { EngineEducation, EngineEducationInput } from "./engine-education";
import { decodeScienceLinks, editScienceLink, emptyScienceLinks, encodeScienceLinks, reconcileScienceLinks, restoreScienceLinks } from "./science-link";
import type { ScienceLinks, ScienceOrigin } from "./science-link";

export const defaultPlacement: VisualPose = { offset: [0, 0, 0], orientation: [1, 0, 0, 0] };
export const assemblyHistoryLimits = { entries: 32, bytes: 512 * 1024 } as const;

type IdFactory = typeof vehicleId;
type Visual = VehicleDesign["visual"];

export type AssemblyEdit =
  | { readonly type: "add"; readonly parent: string; readonly kind: PartKind; readonly offset?: VisualVector }
  | { readonly type: "remove"; readonly ids: readonly string[] }
  | { readonly type: "replace"; readonly id: string }
  | { readonly type: "duplicate"; readonly ids: readonly string[]; readonly reflect?: boolean }
  | { readonly type: "visibility"; readonly ids: readonly string[]; readonly visible: boolean }
  | { readonly type: "rename"; readonly id: string; readonly name: string }
  | { readonly type: "metadata"; readonly name: string; readonly identifier: string }
  | { readonly type: "parent"; readonly id: string; readonly parent: string; readonly slot?: string; readonly before?: string }
  | { readonly type: "order"; readonly id: string; readonly before: string | null }
  | { readonly type: "addSlot"; readonly owner: string; readonly kind: PartKind; readonly offset: VisualVector }
  | { readonly type: "removeSlot"; readonly id: string }
  | { readonly type: "place"; readonly locations: ReadonlyMap<string, VisualPose> };

export interface AssemblyChange {
  readonly design: VehicleDesign;
  readonly selection?: readonly string[];
  readonly copiedParts?: ReadonlyMap<string, string>;
}

function issue<T>(code: VehicleErrorCode, path: string): VehicleResult<T> {
  return { ok: false, issue: { code, path } };
}

function frozen(design: VehicleDesign) {
  const encoded = encodeVehicle(design);
  return encoded.ok ? decodeVehicle(encoded.value) : encoded;
}

export function emptyAssembly(name: string, createId: IdFactory = vehicleId): VehicleResult<VehicleDesign> {
  const id = createId("part");
  return frozen({
    version: VEHICLE_VERSION, designId: createId("design"), name, identifier: "",
    visualRevision: 1, source: "Rocket Laboratory", license: "workspace-example",
    visual: { parts: [{ id, name: id, kind: "group", parentId: null, slotId: null, order: 0,
      pose: defaultPlacement, visible: true }], slots: [], assets: [] },
  });
}

export function siblingOrder(parts: readonly VehiclePart[], parent: string | null) {
  return parts.filter(part => part.parentId === parent).sort((a, b) => a.order - b.order);
}

export function topSelection(parts: readonly VehiclePart[], ids: readonly string[]): VehiclePart[] {
  const picked = new Set(ids);
  const parents = new Map(parts.map(part => [part.id, part.parentId]));
  return parts.filter(part => {
    if (!picked.has(part.id)) return false;
    for (let parent = part.parentId; parent !== null; parent = parents.get(parent) ?? null) {
      if (picked.has(parent)) return false;
    }
    return true;
  });
}

export function branchIds(parts: readonly VehiclePart[], ids: readonly string[]): ReadonlySet<string> {
  const children = new Map<string, string[]>();
  for (const part of parts) {
    if (part.parentId === null) continue;
    const peers = children.get(part.parentId) ?? [];
    peers.push(part.id);
    children.set(part.parentId, peers);
  }
  const branch = new Set<string>();
  const pending = [...ids];
  while (pending.length) {
    const id = pending.pop()!;
    if (branch.has(id)) continue;
    branch.add(id);
    pending.push(...children.get(id) ?? []);
  }
  return branch;
}

function orderSiblings(parts: readonly VehiclePart[], id: string, parent: string | null, before: string | null) {
  const siblings = siblingOrder(parts, parent);
  const ids = siblings.map(part => part.id).filter(value => value !== id);
  const position = before === null ? ids.length : ids.indexOf(before);
  if (position < 0 || !siblings.some(part => part.id === id)) return null;
  ids.splice(position, 0, id);
  if (ids.every((value, i) => siblings[i]?.id === value)) return parts;
  const order = new Map(ids.map((value, i) => [value, i]));
  return parts.map(part => order.has(part.id) ? { ...part, order: order.get(part.id)! } : part);
}

function inverse([w, x, y, z]: VisualRotation): VisualRotation { return [w, -x, -y, -z]; }
function subtract(a: VisualVector, b: VisualVector): VisualVector {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function relativeTo(anchor: VisualPose, frame: VisualPose): VisualPose {
  const rotation = inverse(anchor.orientation);
  return composeVisual({ offset: rotateVisual(subtract([0, 0, 0], anchor.offset), rotation), orientation: rotation }, frame);
}

function reflectPlacement({ offset: [x, y, z], orientation: [w, a, b, c] }: VisualPose): VisualPose {
  return { offset: [-x, y, z], orientation: [w, a, -b, -c] };
}

function uniqueCopyName(base: string, occupied: Set<string>) {
  let name = base;
  for (let index = 2; occupied.has(name); index++) {
    const suffix = " (" + index + ")";
    const head = base.slice(0, vehicleLimits.name - suffix.length).replace(/[\uD800-\uDBFF]$/u, "");
    name = head + suffix;
  }
  occupied.add(name);
  return name;
}

function frames(design: VehicleDesign) {
  const parts = new Map(design.visual.parts.map(part => [part.id, part]));
  const slots = new Map(design.visual.slots.map(slot => [slot.id, slot]));
  const cached = new Map<string, VisualPose>();
  function anchor(part: VehiclePart): VisualPose {
    if (part.parentId === null) return defaultPlacement;
    return composeVisual(world(parts.get(part.parentId)!), slots.get(part.slotId!)!.pose);
  }
  function world(part: VehiclePart): VisualPose {
    const item = cached.get(part.id);
    if (item) return item;
    const pose = composeVisual(anchor(part), part.pose);
    cached.set(part.id, pose);
    return pose;
  }
  return { anchor, world };
}

export function worldPlacementEdits(design: VehicleDesign, ids: readonly string[], target: (current: VisualVector, index: number) => VisualVector) {
  const placement = frames(design);
  const result = new Map<string, VisualPose>();
  for (const [index, part] of topSelection(design.visual.parts, ids).entries()) {
    if (part.parentId === null) continue;
    const current = placement.world(part).offset;
    const localDelta = rotateVisual(subtract(target(current, index), current), inverse(placement.anchor(part).orientation));
    const [x, y, z] = part.pose.offset;
    result.set(part.id, { ...part.pose, offset: [x + localDelta[0], y + localDelta[1], z + localDelta[2]] });
  }
  return result;
}

export function groupRelativePoint(design: VehicleDesign, group: VehiclePart, point: VisualVector): VisualVector {
  const frame = frames(design).world(group);
  return rotateVisual(subtract(point, frame.offset), inverse(frame.orientation));
}

export function axisRotation(axis: 0 | 1 | 2, degrees: number): VisualRotation {
  const angle = degrees * Math.PI / 360;
  const sine = Math.sin(angle);
  return [Math.cos(angle), axis === 0 ? sine : 0, axis === 1 ? sine : 0, axis === 2 ? sine : 0];
}

export function connectableSlots(design: VehicleDesign, id: string, owner: string): readonly VisualSlot[] {
  const part = design.visual.parts.find(item => item.id === id);
  const occupied = new Set(design.visual.parts.filter(item => item.id !== id).map(item => item.slotId));
  return part ? design.visual.slots.filter(slot => slot.ownerId === owner && slot.accepts.includes(part.kind) && !occupied.has(slot.id)) : [];
}

function appendPosition(parts: readonly VehiclePart[], parent: string) {
  const order = siblingOrder(parts, parent).at(-1)?.order ?? -1;
  return Math.min(255, order + 1);
}

export function editAssembly(design: VehicleDesign, edit: AssemblyEdit, createId: IdFactory = vehicleId,
  preview = false): VehicleResult<AssemblyChange> {
  const { parts, slots, assets } = design.visual;
  let visual: Visual = design.visual;
  let version = design.version;
  let selection: readonly string[] | undefined;
  let copiedParts: ReadonlyMap<string, string> | undefined;
  const find = (id: string) => parts.find(item => item.id === id);
  const root = parts.find(item => item.parentId === null)!;
  const used = new Set([design.designId, ...parts.map(part => part.id), ...slots.map(slot => slot.id), ...assets.map(asset => asset.id)]);
  const unique = (kind: "part" | "slot") => {
    const id = createId(kind);
    if (used.has(id)) return null;
    used.add(id);
    return id;
  };
  const overflow = () => issue<AssemblyChange>("limit", "visual");
  const invalidId = () => issue<AssemblyChange>("identifier", "visual.parts");
  const collision = () => issue<AssemblyChange>("duplicate", "visual");
  const invalidRoot = () => issue<AssemblyChange>("root", "visual.parts");
  const slotIssue = () => issue<AssemblyChange>("slot", "visual.slots");
  switch (edit.type) {
    case "metadata": {
      if (design.name === edit.name && design.identifier === edit.identifier) return { ok: true, value: { design } };
      const value = reviseVehicle(design, edit);
      return value.ok ? { ok: true, value: { design: value.value } } : value;
    }
    case "add": {
      const parent = find(edit.parent);
      if (!parent || parent.kind !== "group") return issue("parent", "visual.parts");
      if (!componentKinds.includes(edit.kind)) return issue("shape", "visual.parts.kind");
      const occupied = new Set(parts.map(part => part.slotId));
      const available = slots.find(slot => slot.ownerId === parent.id && !occupied.has(slot.id) && slot.accepts.includes(edit.kind)
        && edit.offset === undefined);
      if (parts.length >= vehicleLimits.nodes || (!available && slots.length >= vehicleLimits.slots)) return overflow();
      const id = unique("part");
      const slotId = available?.id ?? unique("slot");
      if (id === null || slotId === null) return collision();
      const spacing = siblingOrder(parts, parent.id).length;
      const offset: VisualVector = edit.offset ?? (edit.kind === "group"
        ? [0, 0, Math.max(-14, -spacing * 2)] : [((spacing % 5) - (spacing ? 2 : 0)) * 0.85, 0, -Math.floor(spacing / 5) * 1.15]);
      const appearance = defaultAppearance(edit.kind);
      const part: VehiclePart = { id, name: id, order: appendPosition(parts, parent.id), kind: edit.kind, slotId,
        parentId: parent.id, pose: { ...defaultPlacement, offset: available ? defaultPlacement.offset : offset },
        visible: true, ...(appearance ? { appearance } : {}) };
      const mounts = available ? slots : [...slots, { id: slotId, ownerId: parent.id, accepts: [edit.kind], pose: defaultPlacement }];
      if (!(legacyKinds as readonly PartKind[]).includes(edit.kind)) version = VEHICLE_VERSION;
      visual = { parts: [...parts, part], slots: mounts, assets };
      selection = [id];
      break;
    }
    case "rename": {
      const part = find(edit.id);
      if (!part) return invalidId();
      if (part.name !== edit.name) visual = { ...visual, parts: parts.map(item => item === part ? { ...item, name: edit.name } : item) };
      break;
    }
    case "replace": {
      const part = find(edit.id);
      if (!part) return invalidId();
      if (!part.appearance || part === root) return invalidRoot();
      const id = unique("part");
      if (id === null) return collision();
      visual = { ...visual,
        parts: parts.map(item => item === part ? { ...item, id, name: part.name === part.id ? id : part.name }
          : item.parentId === part.id ? { ...item, parentId: id } : item),
        slots: slots.map(slot => slot.ownerId === part.id ? { ...slot, ownerId: id } : slot) };
      selection = [id];
      break;
    }
    case "visibility":
    case "remove":
    case "duplicate": {
      if (edit.ids.some(id => !find(id))) return invalidId();
      const top = topSelection(parts, edit.ids);
      const picked = new Set(top.map(part => part.id));
      if (!top.length) break;
      if (edit.type === "visibility") {
        const selected = new Set(edit.ids);
        if (parts.some(part => selected.has(part.id) && part.visible !== edit.visible)) {
          visual = { ...visual, parts: parts.map(part => selected.has(part.id) ? { ...part, visible: edit.visible } : part) };
        }
        break;
      }
      if (picked.has(root.id)) return invalidRoot();
      const branch = branchIds(parts, [...picked]);
      if (edit.type === "remove") {
        visual = { ...visual, parts: parts.filter(part => !branch.has(part.id)), slots: slots.filter(slot => !branch.has(slot.ownerId)) };
        selection = [top[0]!.parentId!];
        break;
      }
      const branchParts = parts.filter(part => branch.has(part.id));
      const mountIds = new Set(top.map(part => part.slotId));
      const branchSlots = slots.filter(slot => branch.has(slot.ownerId) || mountIds.has(slot.id));
      if (parts.length + branchParts.length > vehicleLimits.nodes || slots.length + branchSlots.length > vehicleLimits.slots) return overflow();
      const remappedParts = new Map<string, string>();
      const remappedSlots = new Map<string, string>();
      for (const part of branchParts) {
        const key = unique("part");
        if (key === null) return collision();
        remappedParts.set(part.id, key);
      }
      for (const slot of branchSlots) {
        const key = unique("slot");
        if (key === null) return collision();
        remappedSlots.set(slot.id, key);
      }
      const placement = frames(design);
      const names = new Set(parts.map(part => part.name));
      const copies = branchParts.map(part => {
        const id = remappedParts.get(part.id)!;
        let pose = part.pose;
        if (picked.has(part.id)) {
          const originalLocal = part.pose.offset;
          pose = edit.reflect
            ? relativeTo(placement.anchor(part), reflectPlacement(placement.world(part)))
            : { ...pose, offset: [originalLocal[0] + (originalLocal[0] > vehicleLimits.offset - 0.4 ? -0.4 : 0.4),
              originalLocal[1], originalLocal[2]] };
        } else if (edit.reflect) pose = reflectPlacement(pose);
        const name = part.id === part.name ? id : picked.has(part.id) ? uniqueCopyName(part.name, names) : part.name;
        return { ...part, id, name, pose,
          parentId: remappedParts.get(part.parentId!) ?? part.parentId, slotId: remappedSlots.get(part.slotId!)! };
      });
      visual = { ...visual, parts: [...parts, ...copies], slots: [...slots, ...branchSlots.map(slot => ({
        ...slot, id: remappedSlots.get(slot.id)!, ownerId: remappedParts.get(slot.ownerId) ?? slot.ownerId,
        pose: edit.reflect && remappedParts.has(slot.ownerId) ? reflectPlacement(slot.pose) : slot.pose,
      }))] };
      selection = top.map(part => remappedParts.get(part.id)!);
      copiedParts = remappedParts;
      break;
    }
    case "order": {
      const part = find(edit.id);
      if (!part) return invalidId();
      if (!part.parentId) return invalidRoot();
      if (edit.before === edit.id) break;
      const sorted = orderSiblings(parts, part.id, part.parentId, edit.before);
      if (!sorted) return issue("parent", "visual.parts.order");
      if (sorted !== parts) visual = { ...visual, parts: sorted };
      break;
    }
    case "parent": {
      const part = find(edit.id);
      const parent = find(edit.parent);
      if (!part || !parent) return invalidId();
      if (part.parentId === null) return invalidRoot();
      if (branchIds(parts, [part.id]).has(parent.id)) return issue("cycle", "visual.parts.parentId");
      if (parent.id === part.parentId && (edit.slot === undefined || edit.slot === part.slotId)) {
        if (edit.before === undefined || edit.before === part.id) break;
        const sorted = orderSiblings(parts, part.id, parent.id, edit.before);
        if (!sorted) return issue("parent", "visual.parts.order");
        if (sorted !== parts) visual = { ...visual, parts: sorted };
        break;
      }
      if (edit.slot === undefined && parent.kind !== "group") return slotIssue();
      const available = connectableSlots(design, part.id, parent.id);
      const target = edit.slot === undefined ? available.find(slot => slot.pose.offset.every(value => !value)
        && slot.pose.orientation.every((value, i) => value === defaultPlacement.orientation[i])) : available.find(slot => slot.id === edit.slot);
      if (edit.slot !== undefined && !target) return slotIssue();
      if (!target && slots.length >= vehicleLimits.slots) return overflow();
      const slotId = target?.id ?? unique("slot");
      if (slotId === null) return collision();
      const placement = frames(design);
      const anchor = composeVisual(placement.world(parent), target?.pose ?? defaultPlacement);
      const previous = relativeTo(anchor, placement.world(part));
      const pose = edit.slot === undefined ? previous : { ...previous, offset: defaultPlacement.offset };
      const moved = parts.map(item => item === part ? { ...item, parentId: parent.id, slotId, pose,
        order: appendPosition(parts, parent.id) } : item);
      const sorted = edit.before === undefined ? moved : orderSiblings(moved, part.id, parent.id, edit.before);
      if (!sorted) return issue("parent", "visual.parts.order");
      visual = { ...visual, parts: sorted, slots: target ? slots : [...slots, { id: slotId, ownerId: parent.id,
        accepts: [part.kind], pose: defaultPlacement }] };
      break;
    }
    case "addSlot": {
      if (!find(edit.owner)) return invalidId();
      if (!componentKinds.includes(edit.kind)) return slotIssue();
      if (slots.length >= vehicleLimits.slots) return overflow();
      const id = unique("slot");
      if (id === null) return collision();
      if (!(legacyKinds as readonly PartKind[]).includes(edit.kind)) version = VEHICLE_VERSION;
      visual = { ...visual, slots: [...slots, { id, ownerId: edit.owner, accepts: [edit.kind],
        pose: { ...defaultPlacement, offset: edit.offset } }] };
      break;
    }
    case "removeSlot": {
      if (!slots.some(slot => slot.id === edit.id) || parts.some(part => part.slotId === edit.id)) return slotIssue();
      visual = { ...visual, slots: slots.filter(slot => slot.id !== edit.id) };
      break;
    }
    case "place": {
      if ([...edit.locations.keys()].some(id => !find(id))) return invalidId();
      if (edit.locations.has(root.id)) return invalidRoot();
      const relocated = parts.map(part => {
        const pose = edit.locations.get(part.id);
        return !pose || JSON.stringify(pose) === JSON.stringify(part.pose) ? part : { ...part, pose };
      });
      if (relocated.some((part, i) => part !== parts[i])) visual = { ...visual, parts: relocated };
      break;
    }
  }
  if (visual === design.visual) return { ok: true, value: { design } };
  const candidate = { ...design, version, visual, visualRevision: design.visualRevision + (preview ? 0 : 1) };
  // Preview data borrows the immutable design. Only the committed copy is retained.
  const result = preview ? encodeVehicle(candidate) : frozen(candidate);
  if (!result.ok) return result;
  return { ok: true, value: { design: typeof result.value === "string" ? candidate : result.value,
    ...(selection ? { selection } : {}), ...(copiedParts ? { copiedParts } : {}) } };
}

export interface AssemblyHistory {
  readonly present: VehicleDesign;
  readonly education: EngineEducation;
  readonly science: ScienceLinks;
  readonly past: readonly Uint8Array[];
  readonly future: readonly Uint8Array[];
}

const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
export function startAssemblyHistory(present: VehicleDesign, education = emptyEngineEducation(present)): AssemblyHistory {
  return { present, education, science: emptyScienceLinks(present), past: [], future: [] };
}

export function assemblyHistorySize(history: AssemblyHistory) {
  return [...history.past, ...history.future].reduce((sum, entry) => sum + entry.byteLength, 0);
}

function snapshot(history: AssemblyHistory): VehicleResult<Uint8Array> {
  const wire = encodeVehicle(history.present);
  if (!wire.ok) return wire;
  const education = encodeEngineEducation(history.education, history.present);
  if (!education.ok) return education;
  const science = encodeScienceLinks(history.science, history.present, history.education);
  if (!science.ok) return science;
  // Compact JSON escapes newlines inside values, so each document occupies one line.
  const includesScience = history.science.current !== null || history.science.revision !== 1;
  const documents = [wire.value];
  if (includesScience || history.education.engines.length || history.education.educationRevision !== 1) documents.push(education.value);
  if (includesScience) documents.push(science.value);
  return { ok: true, value: utf8.encode(documents.join("\n")) };
}

function recordHistory(history: AssemblyHistory, present: VehicleDesign, education: EngineEducation,
  science: ScienceLinks): VehicleResult<AssemblyHistory> {
  if (history.present === present && history.education === education && history.science === science) return { ok: true, value: history };
  const entry = snapshot(history);
  if (!entry.ok) return entry;
  const past = [...history.past, entry.value].slice(-assemblyHistoryLimits.entries);
  let bytes = past.reduce((total, item) => total + item.byteLength, 0);
  while (bytes > assemblyHistoryLimits.bytes) bytes -= past.shift()!.byteLength;
  return { ok: true, value: { present, education, science, past, future: [] } };
}

export function recordAssembly(history: AssemblyHistory, design: VehicleDesign,
  copiedParts?: ReadonlyMap<string, string>): VehicleResult<AssemblyHistory> {
  if (history.present === design) return { ok: true, value: history };
  if (history.present.designId !== design.designId) return issue("identifier", "designId");
  if (design.visualRevision !== history.present.visualRevision + 1 || design.visualRevision > vehicleLimits.revision) {
    return issue("numeric", "visualRevision");
  }
  const accepted = frozen(design);
  if (!accepted.ok) return accepted;
  const education = reconcileEngineEducation(history.education, accepted.value, copiedParts);
  if (!education.ok) return education;
  const science = reconcileScienceLinks(history.science, accepted.value, education.value);
  return science.ok ? recordHistory(history, accepted.value, education.value, science.value) : science;
}

export function recordEngineSetting(history: AssemblyHistory, partId: string,
  input: EngineEducationInput | null): VehicleResult<AssemblyHistory> {
  const education = editEngineEducation(history.education, history.present, partId, input);
  if (!education.ok) return education;
  const science = reconcileScienceLinks(history.science, history.present, education.value);
  return science.ok ? recordHistory(history, history.present, education.value, science.value) : science;
}

export function recordScienceLink(history: AssemblyHistory, profile: PhysicsProfile | null,
  origin: ScienceOrigin | null = null): VehicleResult<AssemblyHistory> {
  const science = editScienceLink(history.science, history.present, history.education, profile, origin);
  return science.ok ? recordHistory(history, history.present, history.education, science.value) : science;
}

export function travelAssembly(history: AssemblyHistory, direction: "undo" | "redo"): VehicleResult<AssemblyHistory> {
  const undo = direction === "undo";
  const source = undo ? history.past : history.future;
  const entry = source.at(-1);
  if (!entry) return { ok: true, value: history };
  let wire: string;
  try { wire = decoder.decode(entry); } catch { return issue("invalidJson", "$"); }
  const documents = wire.split("\n", 4);
  if (documents.length > 3) return issue("invalidJson", "$");
  const [visualWire, educationWire, scienceWire] = documents;
  const previous = decodeVehicle(visualWire!);
  if (!previous.ok) return previous;
  if (previous.value.designId !== history.present.designId) return issue("identifier", "designId");
  const previousEducation = educationWire === undefined ? { ok: true as const, value: emptyEngineEducation(previous.value) }
    : decodeEngineEducation(educationWire, previous.value);
  if (!previousEducation.ok) return previousEducation;
  const previousScience = scienceWire === undefined ? { ok: true as const, value: emptyScienceLinks(previous.value) }
    : decodeScienceLinks(scienceWire, previous.value, previousEducation.value);
  if (!previousScience.ok) return previousScience;
  const currentVisualRevision = history.present.visualRevision;
  const comparable = { ...previous.value, visualRevision: currentVisualRevision };
  const restored = JSON.stringify(comparable) === JSON.stringify(history.present)
    ? { ok: true as const, value: history.present } : frozen({ ...comparable, visualRevision: currentVisualRevision + 1 });
  if (!restored.ok) return restored;
  const education = restoreEngineEducation(history.education, previousEducation.value, restored.value);
  if (!education.ok) return education;
  const science = restoreScienceLinks(history.science, previousScience.value, restored.value, education.value);
  if (!science.ok) return science;
  const current = snapshot(history);
  if (!current.ok) return current;
  const past = undo ? source.slice(0, -1) : [...history.past, current.value];
  const future = undo ? [...history.future, current.value] : source.slice(0, -1);
  let bytes = [...past, ...future].reduce((sum, item) => sum + item.byteLength, 0);
  const protectedStack = undo ? future : past;
  const distantStack = undo ? past : future;
  while (bytes > assemblyHistoryLimits.bytes) bytes -= (distantStack.shift() ?? protectedStack.shift()!).byteLength;
  return { ok: true, value: { present: restored.value, education: education.value, science: science.value, past, future } };
}
