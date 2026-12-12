import { PROFILES } from "@rocket-laboratory/contracts/inputs";
import type { Profile } from "@rocket-laboratory/contracts/inputs";
import { experimentCatalog } from "@rocket-laboratory/contracts/experiment-catalog";
import { experimentText, modelScopes } from "@rocket-laboratory/i18n/experiments";
import { translate } from "@rocket-laboratory/i18n/locale";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { libraryText } from "@rocket-laboratory/i18n/science-library";
import type { LibraryKey } from "@rocket-laboratory/i18n/science-library";
import registry from "../../../docs/PHYSICS_MODEL_REGISTRY.md?raw";

export const registryVersion = 1;
export const verificationLabels = { UNVERIFIED: "unverified", LIMITED: "limited", EXPERIMENTAL: "experimental", VALIDATED: "validated" } as const;
type Status = keyof typeof verificationLabels;
interface Evidence {
  name: LibraryKey; proof: LibraryKey; profiles: readonly Profile[]; units: readonly string[];
  equation: string; source: readonly [title: string, url: string];
}
export interface LibraryModel {
  id: string; field: string; name: LibraryKey; stage: string; status: Status; version?: number; evidence?: Evidence;
}
const core: Readonly<Record<string, Evidence>> = {
  "education.particle": { name: "particle", proof: "particle-proof", profiles: ["constant-force", "linear-damping"], units: ["kg", "N", "m/s", "s", "J"],
    equation: "x′ = v, v′ = F/m, W′ = F · v", source: ["OpenStax · Newton", "https://openstax.org/books/university-physics-volume-1/pages/5-3-newtons-second-law"] },
  "education.free-rotor": { name: "rotor", proof: "rotor-proof", profiles: ["free-rotor"], units: ["kg·m²", "rad/s", "s", "J"],
    equation: "I ω′ = (Iω) × ω, q′ = q ⊗ (0, ω)/2",
    source: ["MIT OpenCourseWare · Rigid bodies", "https://ocw.mit.edu/courses/8-09-classical-mechanics-iii-fall-2014/6fe39e8d5ce4ce746ca256dfea665eda_MIT8_09F14_Chapter_2.pdf#page=16"] },
  "education.two-body-gravity": { name: "gravity", proof: "gravity-proof", profiles: ["gravity-pair"], units: ["kg", "m", "m/s", "J"],
    equation: "E = K − Gm₁m₂/r", source: ["NIST · CODATA 2022", "https://physics.nist.gov/cuu/pdf/RevModPhys.97.025002.pdf#page=45"] },
  "education.kepler-orbit": { name: "kepler", proof: "kepler-proof", profiles: ["circular-orbit", "elliptic-orbit"], units: ["m", "s", "kg", "m²/s"],
    equation: "T² = 4π²a³/[G(m₁ + m₂)]", source: ["OpenStax · Kepler", "https://openstax.org/books/university-physics-volume-1/pages/13-5-keplers-laws-of-planetary-motion"] },
  "environment.ussa1976-lower": { name: "air", proof: "air-proof", profiles: ["geometric-atmosphere", "geopotential-atmosphere"], units: ["m", "K", "Pa", "kg/m³"],
    equation: "H = r₀ Z/(r₀ + Z)", source: ["NASA · U.S. Standard Atmosphere, 1976", "https://ntrs.nasa.gov/citations/19770009539"] },
  "environment.earth-shape": { name: "shape", proof: "shape-proof", profiles: ["wgs84", "sphere"], units: ["m", "deg"],
    equation: "N(φ) = a/√(1 − e² sin²φ)", source: ["EPSG · Geographic/geocentric conversions", "https://epsg.io/9602-method"] },
  "environment.nominal-earth-spin": { name: "rotation", proof: "rotation-proof", profiles: ["earth-spin"], units: ["rad/s", "s"],
    equation: "θ = ωt", source: ["IERS Conventions · Chapter 5", "https://iers-conventions.obspm.fr/chapter5.php"] },
};

export function loadRegistry(markdown: string) {
  const overview = markdown.split("|", 1)[0] ?? "";
  const candidateStatus = overview.match(/\b(?:UNVERIFIED|EXPERIMENTAL|LIMITED|VALIDATED)\b/)?.[0] as Status | undefined;
  if (!candidateStatus) throw new Error("Science registry candidate status missing");
  const result: LibraryModel[] = [];
  for (const line of markdown.split("\n")) {
    if (!line.startsWith("|")) continue;
    const [first, second, third, fourth] = line.split("|").slice(1).map(cell => cell.trim());
    const candidate = first?.match(/^(PM-\d{2})\s/);
    if (candidate && fourth?.startsWith("DEV-")) {
      const id = candidate[1]!;
      result.push({ id, field: id, name: id as LibraryKey, stage: fourth, status: candidateStatus });
      continue;
    }
    if (!first || !second || !third || !fourth) continue;
    const education = first.match(/^`(education\.[a-z0-9.-]+)`$/);
    const environment = second.match(/^`(environment\.[a-z0-9.-]+)` v(\d+)$/);
    const model = education?.[1] ?? environment?.[1];
    if (!model) continue;
    const field = education ? second : first;
    const version = Number(education ? third : environment?.[2]);
    const status = fourth as Status, evidence = core[model];
    if (!evidence || !Object.hasOwn(verificationLabels, status) || version !== 1) throw new Error("Science registry evidence mismatch");
    const executable = Object.values(experimentCatalog).filter(item => item.modelId === model);
    const linkedExperiments = evidence.profiles.filter(profile => Object.hasOwn(experimentCatalog, profile));
    if (linkedExperiments.length !== executable.length ||
      executable.some(item => !item.executable || item.verification !== status || item.modelVersion !== version || !linkedExperiments.includes(item.profile)))
      throw new Error("Science registry execution mismatch");
    result.push({ id: model, field, name: evidence.name, stage: education ? "DEV-05" : "DEV-06", version, status, evidence });
  }
  const candidates = result.filter(item => !item.evidence);
  const implementations = result.filter(item => item.evidence);
  if (candidates.length !== 26 || implementations.length !== Object.keys(core).length ||
    new Set(result.map(item => item.id)).size !== result.length ||
    implementations.some(item => !candidates.some(field => field.id === item.field))) throw new Error("Science registry row mismatch");
  return { candidates, implementations, models: [...implementations, ...candidates] };
}
export const scienceRegistry = loadRegistry(registry);

export function exampleUrl(profile: Profile) {
  if (Object.hasOwn(experimentCatalog, profile)) return "./render-check.html#experiment=" + profile;
  return "./input-check.html#profile=" + profile;
}
export const profileFromFragment = (value: string | null) => PROFILES.find(profile => profile === value);

export function libraryScope(model: LibraryModel, locale: Locale) {
  return model.evidence ? model.evidence.profiles.map(profile => translate(locale, modelScopes[profile]))
    : [libraryText(locale)((model.id + "-intro") as LibraryKey)];
}

export function searchModels(locale: Locale, query: string, field: string, status: string, supported: boolean) {
  const text = libraryText(locale);
  const clean = (s: string) => s.normalize("NFKC").trim().toLocaleLowerCase(locale);
  const tokens = clean(query).split(/\s+/).filter(Boolean);
  return scienceRegistry.models.filter(model => {
    if ((field && field !== model.field) || (status && status !== model.status) || (supported && !model.evidence)) return false;
    const evidence = model.evidence;
    const haystack = clean([model.id, model.stage, model.status, text(model.name), text(model.field as LibraryKey), ...libraryScope(model, locale),
      ...(evidence?.units ?? []), ...(evidence?.profiles.map(profile => experimentText(locale, profile)) ?? [])].join(" "));
    return tokens.every(token => haystack.includes(token));
  });
}
