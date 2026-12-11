import type { VisualAppearance } from "./vehicle";

export const componentKinds = [
  "body", "nose-cone", "fairing", "stage-coupler", "tank", "booster",
  "engine", "nozzle", "fin", "grid-fin", "wing",
  "landing-leg", "landing-gear", "parachute", "drag-device", "heat-shield", "float", "recovery-hook",
  "satellite", "probe", "payload", "solar-panel", "cap", "group",
] as const;
export type PartKind = typeof componentKinds[number];
export const legacyKinds = ["group", "body", "cap", "fin"] as const;

export const simplePresets = ["box", "wedge", "oval"] as const;
export const profilePresets = ["cone", "bell", "spike", "custom"] as const;
export type SimplePreset = typeof simplePresets[number];
export type ProfilePreset = typeof profilePresets[number];
export type ShapePreset = SimplePreset | ProfilePreset;
export const surfaces = ["matte", "gloss", "paint", "metal", "ceramic", "reflective"] as const;
export type Surface = typeof surfaces[number];

export const profileLimits = { minPoints: 3, maxPoints: 6, subdivisions: 3, minWidth: 0.15, maxWidth: 1.25 } as const;

export interface DecorativeProfile {
  readonly preset: ProfilePreset;
  readonly spread: number;
  readonly roundness: number;
  readonly mirrored: boolean;
  readonly widths?: readonly number[];
}

interface Component {
  readonly category: "structure" | "decoration" | "attachment" | "recovery" | "payload" | "grouping";
  readonly nameKey: `part.${PartKind}`;
  readonly descriptionKey: `about.${Component["category"]}`;
  readonly presets: readonly ShapePreset[];
  readonly defaultPreset: ShapePreset | null;
  readonly fields: readonly ("name" | "size" | "profile" | "orientation" | "color" | "surface" | "visible" | "logo")[];
  readonly color: string;
  readonly source: "Rocket Laboratory";
  readonly license: "workspace-example";
}

function component(kind: PartKind, category: Component["category"], color: string, preset: ShapePreset | null): Component {
  const decorative = category === "decoration";
  return {
    category, nameKey: `part.${kind}`, descriptionKey: `about.${category}`, color, defaultPreset: preset,
    presets: preset === null ? [] : decorative ? [...simplePresets, ...profilePresets] : [...simplePresets, "custom"],
    fields: preset === null ? ["name", "visible"] : ["name", "size", "profile", "orientation", "color", "surface", "visible", "logo"],
    source: "Rocket Laboratory", license: "workspace-example",
  };
}

export const componentRegistry: Readonly<Record<PartKind, Component>> = {
  body: component("body", "structure", "#557BA5", "box"),
  "nose-cone": component("nose-cone", "structure", "#DAADB3", "wedge"),
  fairing: component("fairing", "structure", "#CCA781", "oval"),
  "stage-coupler": component("stage-coupler", "structure", "#778EAB", "box"),
  tank: component("tank", "structure", "#7BABC1", "oval"),
  booster: component("booster", "structure", "#A88ABA", "box"),
  engine: component("engine", "decoration", "#C79D6B", "cone"),
  nozzle: component("nozzle", "decoration", "#B18BC4", "bell"),
  fin: component("fin", "attachment", "#6EB49E", "wedge"),
  "grid-fin": component("grid-fin", "attachment", "#8DA6B9", "box"),
  wing: component("wing", "attachment", "#71AA9C", "wedge"),
  "landing-leg": component("landing-leg", "recovery", "#D3AB72", "wedge"),
  "landing-gear": component("landing-gear", "recovery", "#81899A", "oval"),
  parachute: component("parachute", "recovery", "#D293A0", "oval"),
  "drag-device": component("drag-device", "recovery", "#A78DBA", "wedge"),
  "heat-shield": component("heat-shield", "recovery", "#C68068", "oval"),
  float: component("float", "recovery", "#70B8BC", "oval"),
  "recovery-hook": component("recovery-hook", "recovery", "#889EB3", "box"),
  satellite: component("satellite", "payload", "#8EA3CF", "box"),
  probe: component("probe", "payload", "#8CADD2", "oval"),
  payload: component("payload", "payload", "#90B8A5", "box"),
  "solar-panel": component("solar-panel", "payload", "#7089BF", "box"),
  cap: component("cap", "structure", "#DAADB3", "wedge"),
  group: component("group", "grouping", "#557BA5", null),
};

export function supportsProfile(preset: ShapePreset): preset is ProfilePreset {
  return (profilePresets as readonly ShapePreset[]).includes(preset);
}

export function presetProfile(preset: ProfilePreset): DecorativeProfile {
  return { preset, spread: 0.25, roundness: 0.65, mirrored: true,
    ...(preset === "custom" ? { widths: [0.9, 0.55, 0.75, 0.8] } : {}) };
}

export function defaultAppearance(kind: PartKind): VisualAppearance | undefined {
  const entry = componentRegistry[kind];
  const preset = entry.defaultPreset;
  if (!preset) return undefined;
  const base = { size: [1, 0.75, 1.25] as const, color: entry.color, surface: "matte" as const };
  return supportsProfile(preset) ? { ...base, shape: "box", profile: presetProfile(preset) } : { ...base, shape: preset };
}
