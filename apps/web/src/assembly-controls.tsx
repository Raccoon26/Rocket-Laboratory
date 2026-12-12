import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DragEvent, FormEvent, ReactNode } from "react";
import { axisRotation, branchIds, connectableSlots, defaultPlacement } from "@rocket-laboratory/contracts/assembly-editor";
import type { AssemblyEdit } from "@rocket-laboratory/contracts/assembly-editor";
import { componentKinds, componentRegistry } from "@rocket-laboratory/contracts/component-shapes";
import { decimalFor, parseNumber } from "@rocket-laboratory/contracts/inputs";
import { vehicleLimits } from "@rocket-laboratory/contracts/vehicle";
import type { PartKind, VehicleDesign, VehiclePart, VisualPose, VisualVector } from "@rocket-laboratory/contracts/vehicle";
import type { AssemblyPart } from "@rocket-laboratory/contracts/vehicle-scene";
import { composeVisual } from "@rocket-laboratory/contracts/vehicle-scene";
import { assemblyText } from "@rocket-laboratory/i18n/assembly";
import { componentText } from "@rocket-laboratory/i18n/components";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { vehicleText } from "@rocket-laboratory/i18n/vehicle";
import { productText } from "@rocket-laboratory/i18n/product";

export type NameOfPart = (id: string, name: string) => string;
export type EditAssembly = (edit: AssemblyEdit) => void;
export type AssemblyDrag = { kind: PartKind } | { part: string };
export const officialKinds = componentKinds.filter(kind => kind !== "group" && kind !== "cap");

export function AssemblyConfirm({ children, cancel, accept, onCancel, onAccept }: {
  children: ReactNode; cancel: string; accept: string; onCancel: () => void; onAccept: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const label = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return <dialog ref={ref} className="assembly-confirm" aria-labelledby={label}
    onCancel={event => { event.preventDefault(); onCancel(); }}>
    <div id={label}>{children}</div>
    <div className="editor-actions">
      <button type="button" onClick={onCancel}>{cancel}</button>
      <button type="button" className="primary" onClick={onAccept}>{accept}</button>
    </div>
  </dialog>;
}

const partCategories = ["structure", "attachment", "recovery", "payload", "decoration"] as const;
const categoryLabels = ["catalogStructure", "catalogAttachment", "catalogRecovery", "catalogPayload", "catalogDecoration"] as const;

export function PartLibrary({ locale, groups, destination, onDestination, name, edit, dragStart, dragEnd, initiallyOpen }: {
  locale: Locale; groups: readonly VehiclePart[]; destination: string; onDestination: (id: string) => void;
  name: NameOfPart; edit: EditAssembly; dragStart: (event: DragEvent, value: AssemblyDrag) => void; dragEnd: () => void;
  initiallyOpen: boolean;
}) {
  const text = assemblyText(locale);
  const component = componentText(locale);
  const [kind, setKind] = useState<PartKind>("body");
  const [open, setOpen] = useState(initiallyOpen);
  const [query, search] = useState("");
  const [category, chooseCategory] = useState<(typeof partCategories)[number] | "">("");
  const product = productText(locale);
  const term = query.normalize("NFKC").toLocaleLowerCase(locale).trim();
  const matches = officialKinds.filter(item => (!category || componentRegistry[item].category === category) &&
    component(`part.${item}`).normalize("NFKC").toLocaleLowerCase(locale).includes(term));
  const current = matches.some(item => item === kind) ? kind : matches[0];
  return <details className="part-library" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{text("catalog")}</summary>
    {initiallyOpen && <div className="catalog-filters">
      <label>{product("catalogSearch")}<input type="search" value={query} onChange={event => search(event.currentTarget.value)} /></label>
      <label>{product("catalogCategory")}<select value={category} onChange={event => chooseCategory(event.currentTarget.value as typeof category)}>
        <option value="">{product("catalogAll")}</option>
        {partCategories.map((value, i) => <option key={value} value={value}>{product(categoryLabels[i]!)}</option>)}
      </select></label>
    </div>}
    <div className="assembly-fields">
      <label>{text("type")}<select value={current ?? ""} disabled={!current} onChange={event => setKind(event.target.value as PartKind)}>
        {!current && <option value="">{product("catalogEmpty")}</option>}
        {matches.map(item => <option key={item} value={item}>{component(`part.${item}`)}</option>)}
      </select></label>
      <label>{text("destination")}<select value={destination} onChange={event => onDestination(event.target.value)}>
        {groups.map(group => <option key={group.id} value={group.id}>{name(group.id, group.name)}</option>)}
      </select></label>
      <button type="button" className="primary" draggable={!!current} disabled={!current}
        onDragStart={event => { if (current) dragStart(event, { kind: current }); }} onDragEnd={dragEnd}
        onClick={() => { if (current) edit({ type: "add", parent: destination, kind: current }); }}>{text("addPart")}</button>
    </div>
    <p className="help">{text("dragLibrary")}</p>
  </details>;
}

export function AssemblyTree({ parts, locale, name, selected, choose, multi, setMulti, clear, dragStart, dragEnd, advanced = false,
  dragOver, dropOn, dropMarker }: {
  parts: readonly AssemblyPart[]; locale: Locale; name: NameOfPart; selected: ReadonlySet<string>;
  choose: (id: string, toggle: boolean) => void; multi: boolean; setMulti: (value: boolean) => void; clear: () => void;
  dragStart: (event: DragEvent, value: AssemblyDrag) => void; dragEnd: () => void;
  dragOver: (event: DragEvent, part: AssemblyPart) => void; dropOn: (event: DragEvent, part: AssemblyPart) => void;
  dropMarker: string | null; advanced?: boolean;
}) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const text = assemblyText(locale);
  const vehicle = vehicleText(locale);
  useEffect(() => {
    const paths = new Set(parts.filter(part => selected.has(part.id)).flatMap(part => part.ancestors));
    setClosed(old => [...paths].some(id => old.has(id)) ? new Set([...old].filter(id => !paths.has(id))) : old);
  }, [parts, selected]);
  const children = useMemo(() => {
    const result = new Map<string | null, AssemblyPart[]>();
    for (const part of parts) {
      const siblings = result.get(part.parentId) ?? [];
      siblings.push(part);
      result.set(part.parentId, siblings);
    }
    return result;
  }, [parts]);
  function renderTree(parent: string | null) {
    return <ol className={parent === null ? "part-list" : "part-children"}>
      {(children.get(parent) ?? []).map(part => {
        const partName = name(part.id, part.name);
        const expanded = !closed.has(part.id);
        return <li key={part.id}>
          <div className="tree-row" data-drop={dropMarker?.startsWith(part.id + "/") ? dropMarker.split("/").at(-1) : undefined}
            onDragOver={event => dragOver(event, part)} onDrop={event => dropOn(event, part)}>
            {children.has(part.id) && <button type="button" className="tree-toggle" aria-expanded={expanded}
              aria-label={text(expanded ? "collapse" : "expand", { name: partName })}
              onClick={() => setClosed(old => {
                const next = new Set(old);
                if (expanded) next.add(part.id); else next.delete(part.id);
                return next;
              })}>{expanded ? "−" : "+"}</button>}
            <button className="part-choice" type="button" data-part-id={part.id} aria-pressed={selected.has(part.id)}
              draggable={part.parentId !== null} onDragStart={event => dragStart(event, { part: part.id })} onDragEnd={dragEnd}
              onClick={event => choose(part.id, multi || event.ctrlKey || event.metaKey || event.shiftKey)}>
              <span>{partName}</span><small>{vehicle(part.visible ? "shown" : "hidden")}</small>
            </button>
          </div>
          {advanced && <code className="tree-part-id">{part.id}</code>}
          {expanded && children.has(part.id) && renderTree(part.id)}
        </li>;
      })}
    </ol>;
  }
  return <section aria-labelledby="part-list-heading">
    <h2 id="part-list-heading">{vehicle("partList")}</h2>
    <div className="selection-controls">
      <label className="check"><input type="checkbox" checked={multi} onChange={event => setMulti(event.target.checked)} />{text("multi")}</label>
      {multi && <button type="button" onClick={clear}>{text("clear")}</button>}
    </div>
    {renderTree(null)}
    {parts.length > 1 && <p className="help">{text("dragTree")}</p>}
  </section>;
}

export function PlacementForm({ part, locale, onPreview, onApply, onCancel, onDirty }: {
  part: VehiclePart; locale: Locale; onPreview: (pose: VisualPose | null) => void;
  onApply: (pose: VisualPose) => void; onCancel: () => void; onDirty: (value: boolean) => void;
}) {
  const text = assemblyText(locale);
  const common = componentText(locale);
  const [offsets, setOffsets] = useState(() => part.pose.offset.map(String));
  const [angle, setAngle] = useState("0");
  const [axis, setAxis] = useState<0 | 1 | 2>(1);
  const [reset, setReset] = useState(false);
  const [dirty, setDirty] = useState(false);
  const id = useId();
  const parsed = useMemo(() => {
    const decimal = decimalFor(locale);
    const values = [...offsets, angle].map(field => parseNumber(field, decimal));
    const bad = values.map((value, index) => !value.ok || Math.abs(value.value) > (index === 3 ? 180 : vehicleLimits.offset));
    if (bad.some(Boolean)) return { bad, pose: null };
    const numbers = values.map(value => value.ok ? value.value : 0);
    const base = reset ? defaultPlacement.orientation : part.pose.orientation;
    const orientation = numbers[3] === 0 ? base : composeVisual({ ...defaultPlacement, orientation: axisRotation(axis, numbers[3]!) },
      { ...defaultPlacement, orientation: base }).orientation;
    const pose: VisualPose = { offset: numbers.slice(0, 3) as unknown as VisualVector, orientation };
    return { bad, pose };
  }, [locale, offsets, angle, reset, axis, part]);
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => { onPreview(dirty ? parsed.pose : null); }, [dirty, parsed, onPreview]);
  function field(index: number) {
    return { "aria-invalid": parsed.bad[index] || undefined,
      "aria-describedby": parsed.bad[index] ? id + " " + id + "-error" : id };
  }
  return <form className="shape-editor" aria-labelledby={id + "-title"} onSubmit={event => {
    event.preventDefault();
    if (dirty && parsed.pose) onApply(parsed.pose);
  }}>
    <h3 id={id + "-title"}>{text("placement")}</h3>
    <p id={id} className="help">{text("placementHelp")}</p>
    <div className="shape-grid">
      {(["posX", "posY", "posZ"] as const).map((key, index) => <label key={key}>{text(key)}
        <input inputMode="decimal" value={offsets[index]} {...field(index)}
          onChange={event => {
            setOffsets(old => old.map((value, i) => i === index ? event.target.value : value));
            setDirty(true);
          }} />
      </label>)}
      <label>{text("axis")}<select value={axis} onChange={event => setAxis(Number(event.target.value) as 0 | 1 | 2)}>
        <option value={0}>X</option><option value={1}>Y</option><option value={2}>Z</option>
      </select></label>
      <label>{text("turn")}<input inputMode="decimal" value={angle} {...field(3)}
        onChange={event => { setAngle(event.target.value); setDirty(true); }} /></label>
    </div>
    {parsed.bad.some(Boolean) && <p role="alert" id={id + "-error"}>{text("invalidNumber")}</p>}
    <div className="editor-actions">
      <button type="button" onClick={() => { setReset(true); setAngle("0"); setDirty(true); }}>{text("resetTurn")}</button>
      <button type="submit" className="primary" disabled={!dirty || !parsed.pose}>{common("apply")}</button>
      <button type="button" onClick={onCancel}>{common("cancel")}</button>
    </div>
  </form>;
}

export function ConnectionEditor({ design, part, locale, name, edit, expanded }: {
  design: VehicleDesign; part: VehiclePart; locale: Locale; name: NameOfPart; edit: EditAssembly;
  expanded?: boolean;
}) {
  const text = assemblyText(locale);
  const component = componentText(locale);
  const [owner, setOwner] = useState(part.parentId ?? "");
  const [point, setPoint] = useState("");
  const [kind, setKind] = useState<PartKind>("body");
  const { parts, slots } = design.visual;
  const branch = useMemo(() => branchIds(parts, [part.id]), [parts, part.id]);
  const possible = parts.filter(item => !branch.has(item.id));
  const root = parts.find(item => item.parentId === null)!;
  const target = possible.find(item => item.id === owner) ?? root;
  const choices = connectableSlots(design, part.id, target.id);
  const activeSlot = choices.some(slot => slot.id === point) ? point : "";
  const occupied = new Map(parts.map(item => [item.slotId, item]));
  const owned = slots.filter(slot => slot.ownerId === part.id);
  const number = new Intl.NumberFormat(locale);
  return <details className="connection-editor" open={expanded}>
    <summary>{text("connections")}</summary>
    <p className="help">{text("connectionHelp")}</p>
    {part.parentId !== null && <div className="assembly-fields">
      <label>{text("slotOwner")}<select value={target.id} onChange={event => { setOwner(event.target.value); setPoint(""); }}>
        {possible.map(item => <option value={item.id} key={item.id}>{name(item.id, item.name)}</option>)}
      </select></label>
      <label>{text("availableSlot")}<select value={activeSlot} onChange={event => setPoint(event.target.value)}>
        <option value="">{text("autoSlot")}</option>
        {choices.map(slot => <option value={slot.id} key={slot.id}>{text("slotName",
          { number: number.format(slots.filter(item => item.ownerId === target.id).indexOf(slot) + 1) })}</option>)}
      </select></label>
      <div className="editor-actions">
        <button type="button" disabled={!activeSlot && target.kind !== "group"}
          onClick={() => edit({ type: "parent", id: part.id, parent: target.id, ...(activeSlot ? { slot: activeSlot } : {}) })}>{text("connect")}</button>
        <button type="button" disabled={part.parentId === root.id}
          onClick={() => edit({ type: "parent", id: part.id, parent: root.id })}>{text("disconnect")}</button>
      </div>
    </div>}
    {owned.length > 0 && <ol className="mount-list">
      {owned.map((slot, i) => {
        const occupant = occupied.get(slot.id);
        const label = { number: number.format(i + 1) };
        return <li key={slot.id}><div>{text("slotName", label)} · {slot.accepts.map(kind => component(`part.${kind}`)).join(", ")}</div>
          <small>{occupant ? text("occupiedSlot", { name: name(occupant.id, occupant.name) }) : text("emptySlot")}</small>
          {!occupant && <button type="button" onClick={() => edit({ type: "removeSlot", id: slot.id })}>{text("removeSlot", label)}</button>}
        </li>;
      })}
    </ol>}
    <div className="assembly-fields">
      <label>{text("type")}<select value={kind} onChange={event => setKind(event.target.value as PartKind)}>
        {["group" as const, ...officialKinds, "cap" as const].filter(kind => kind !== "cap" || design.version === 1)
          .map(type => <option key={type} value={type}>{component(`part.${type}`)}</option>)}
      </select></label>
      <button type="button" onClick={() => edit({ type: "addSlot", owner: part.id, kind, offset: [0, 0, 0] })}>{text("addSlot")}</button>
    </div>
  </details>;
}

export function RocketMetadata({ locale, design, label, edit, cancel, onDirty }: {
  locale: Locale; design: VehicleDesign; label: string; edit: (name: string, identifier: string) => boolean;
  cancel: () => void; onDirty: (value: boolean) => void;
}) {
  const text = assemblyText(locale);
  const common = componentText(locale);
  const [name, setName] = useState(label);
  const [identifier, setIdentifier] = useState(design.identifier);
  const [error, setError] = useState<"name" | "id" | null>(null);
  const id = useId();
  function save(event: FormEvent) {
    event.preventDefault();
    const invalid = /[\p{Cc}\p{Bidi_Control}\p{Cs}]/u;
    if (!name.trim() || invalid.test(name)) { setError("name"); return; }
    if (invalid.test(identifier)) { setError("id"); return; }
    edit(name === label ? design.name : name, identifier);
  }
  function field(key: "name" | "id") {
    return { "aria-invalid": error === key || undefined, "aria-describedby": error === key ? id : undefined };
  }
  return <form className="shape-editor metadata-form" onSubmit={save}>
    <h2>{text("documentDetails")}</h2>
    <div className="shape-grid">
      <label>{text("designName")}<input value={name} maxLength={vehicleLimits.name} {...field("name")}
        onChange={event => { setName(event.target.value); setError(null); onDirty(true); }} /></label>
      <label>{text("identifier")}<input value={identifier} maxLength={vehicleLimits.name} {...field("id")}
        onChange={event => { setIdentifier(event.target.value); setError(null); onDirty(true); }} /></label>
    </div>
    {error && <p id={id} role="alert">{text("identityError")}</p>}
    <div className="editor-actions">
      <button type="submit" className="primary">{common("apply")}</button>
      <button type="button" onClick={cancel}>{common("cancel")}</button>
    </div>
  </form>;
}
