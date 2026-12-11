import type { AssemblyPart, AssemblyScene } from "./vehicle-scene";
import type { InputSnapshot } from "./inputs";
import type { ScienceLink } from "./science-link";
import type { VehicleReference, VisualVector } from "./vehicle";

export const vehicleViewModes = {
  exterior: { visual: true, source: "appearance" },
  transparent: { visual: true, source: "appearance" },
  cutaway: { visual: true, source: "appearance" },
  exploded: { visual: true, source: "appearance" },
  wireframe: { visual: true, source: "appearance" },
  component: { visual: true, source: "appearance" },
  mass: { visual: false, source: "approved-input" },
  force: { visual: false, source: "approved-input" },
  thermal: { visual: false, source: "environment-review" },
} as const;

export type VehicleViewMode = keyof typeof vehicleViewModes;
export type QuantityView = "mass" | "force" | "thermal";

export interface VehicleViewSettings {
  readonly mode: VehicleViewMode;
  readonly scope: "all" | "selected";
  readonly opacity: number;
  readonly section: number;
  readonly spread: number;
  readonly connections: boolean;
}

export const defaultVehicleView: VehicleViewSettings = {
  mode: "exterior", scope: "all", opacity: 35, section: 50, spread: 50, connections: true,
};

export const vehicleViewLimits = { parts: 128, labels: 16, edgesPerPart: 128, offset: 10 } as const;

export interface DisplayPart {
  readonly source: AssemblyPart;
  readonly affected: boolean;
  readonly offset: VisualVector;
}

export interface VehiclePresentation {
  readonly vehicle: VehicleReference;
  readonly settings: VehicleViewSettings;
  readonly selected: readonly string[];
  readonly parts: readonly DisplayPart[];
}

const zero: VisualVector = [0, 0, 0];
const percentage = (value: number, fallback: number, min = 0, max = 100) =>
  Number.isFinite(value) ? Math.max(min, Math.min(value, max)) : fallback;

export function presentationFor(scene: AssemblyScene, settings: VehicleViewSettings,
  selected: ReadonlySet<string>): VehiclePresentation {
  const settingsForView = {
    ...settings,
    opacity: percentage(settings.opacity, defaultVehicleView.opacity, 10, 90),
    section: percentage(settings.section, defaultVehicleView.section),
    spread: percentage(settings.spread, defaultVehicleView.spread),
  };
  const source = scene.parts.slice(0, vehicleViewLimits.parts);
  const focus = new Set(source.filter(part => selected.has(part.id)).map(part => part.id));
  const scoped = settings.mode === "component" || settings.scope === "selected";
  const parts: DisplayPart[] = [];
  let spaced = 0;
  if (vehicleViewModes[settings.mode].visual) {
    for (const part of source) {
      if (!part.visible) continue;
      const descendant = part.ancestors.some(id => focus.has(id));
      const affected = !scoped || focus.has(part.id) || descendant;
      if (settings.mode === "component" && !affected) continue;
      let offset = zero;
      if (settings.mode === "exploded" && settingsForView.spread > 0 && affected && part.appearance) {
        const index = spaced++;
        const amount = settingsForView.spread / 100;
        const angle = index * Math.PI * (3 - Math.sqrt(5));
        const radius = Math.min(vehicleViewLimits.offset, 2 + Math.sqrt(index) * 0.55) * amount;
        const height = Math.min(vehicleViewLimits.offset, 1.5 + index * 0.12) * amount;
        offset = [radius * Math.cos(angle), radius * Math.sin(angle), index % 2 ? height : -height];
      }
      parts.push({ source: part, affected, offset });
    }
  }
  return { vehicle: { designId: scene.designId, visualRevision: scene.visualRevision }, settings: settingsForView,
    selected: [...focus], parts };
}

export interface QuantityViewInput {
  readonly profile: InputSnapshot["profile"];
  readonly modelId: string;
  readonly modelVersion: number;
  readonly verification: ScienceLink["verification"];
  readonly fields: InputSnapshot["fields"];
}

export function quantityViewInput(mode: QuantityView, linked: ScienceLink | null): QuantityViewInput | null {
  if (!linked || mode === "thermal") return null;
  const { profile, modelId, modelVersion, fields } = linked.profile.approved.snapshot;
  const supported = mode === "mass"
    ? fields.filter(field => field.unit === "kg" && (field.fieldId === "education.particle.mass" ||
      field.fieldId === "education.two-body-gravity.mass"))
    : fields.filter(field => profile === "constant-force" && field.fieldId === "education.particle.force" && field.unit === "N");
  return supported.length ? { profile, modelId, modelVersion, verification: linked.verification, fields: supported } : null;
}
