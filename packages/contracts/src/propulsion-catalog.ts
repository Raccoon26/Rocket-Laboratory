// Versioned classroom references. Entries are labels and reading material only.
export const propulsionClasses = ["solid", "liquid", "hybrid", "custom"] as const;
export const fuelClasses = ["solid", "liquid", "mixed", "custom"] as const;
export type PropulsionClass = typeof propulsionClasses[number];
export type FuelClass = typeof fuelClasses[number];

export const propulsionSources = {
  "nasa-intro": {
    title: "NASA · What Is a Rocket?",
    url: "https://www.nasa.gov/learning-resources/for-kids-and-students/what-is-a-rocket/",
    scope: "solid-liquid-and-reaction",
  },
  "nasa-classification": {
    title: "NASA Science · Basics of Space Flight, Chapter 14",
    url: "https://science.nasa.gov/learn/basics-of-space-flight/chapter14-1/",
    scope: "hybrid-classification",
  },
  "openstax-momentum": {
    title: "OpenStax · University Physics, Volume 1, §9.3",
    url: "https://openstax.org/books/university-physics-volume-1/pages/9-3-conservation-of-linear-momentum",
    scope: "conservation-of-momentum",
  },
} as const;

type SourceId = keyof typeof propulsionSources;
export const propulsionTerms = ["propellant", "state", "reaction", "momentum", "energy"] as const;
export type PropulsionTerm = typeof propulsionTerms[number];

interface PropulsionLesson {
  readonly version: 1;
  readonly summaryKey: `summary.${PropulsionClass}`;
  readonly detailKey: `detail.${PropulsionClass}`;
  readonly scopeKey: "scope";
  readonly limitKey: "limits";
  readonly topicKey: "topic";
  readonly terms: readonly PropulsionTerm[];
  readonly relatedParts: readonly ["engine"];
  readonly relatedExperiments: readonly ["constant-force"];
  readonly sources: readonly SourceId[];
}

function lesson(kind: PropulsionClass, sources: readonly SourceId[]): PropulsionLesson {
  return {
    version: 1, summaryKey: `summary.${kind}`, detailKey: `detail.${kind}`, scopeKey: "scope", limitKey: "limits",
    topicKey: "topic", terms: propulsionTerms, relatedParts: ["engine"], relatedExperiments: ["constant-force"], sources,
  };
}

export const propulsionLessons = {
  solid: lesson("solid", ["nasa-intro", "openstax-momentum"]),
  liquid: lesson("liquid", ["nasa-intro", "openstax-momentum"]),
  hybrid: lesson("hybrid", ["nasa-classification", "openstax-momentum"]),
  custom: lesson("custom", ["openstax-momentum"]),
} as const satisfies Record<PropulsionClass, PropulsionLesson>;

interface EnginePreset {
  readonly id: PropulsionClass;
  readonly version: 1;
  readonly nameKey: `method.${PropulsionClass}`;
  readonly descriptionKey: `summary.${PropulsionClass}`;
  readonly method: PropulsionClass;
  readonly suggestedFuel: FuelClass | null;
  readonly appearanceKind: "engine";
  readonly usageKey: "educationOnly";
  readonly evidence: "concept-reference";
  readonly lessonId: PropulsionClass;
  readonly sources: readonly SourceId[];
}

function preset(kind: PropulsionClass, suggestedFuel: FuelClass | null): EnginePreset {
  const example = propulsionLessons[kind];
  return { id: kind, version: 1, nameKey: `method.${kind}`, descriptionKey: example.summaryKey, method: kind,
    suggestedFuel, appearanceKind: "engine", usageKey: "educationOnly", evidence: "concept-reference",
    lessonId: kind, sources: example.sources };
}

export const enginePresets: Readonly<Record<PropulsionClass, EnginePreset>> = {
  solid: preset("solid", "solid"), liquid: preset("liquid", "liquid"), hybrid: preset("hybrid", "mixed"), custom: preset("custom", null),
};

interface FuelPreset {
  readonly id: FuelClass;
  readonly version: 1;
  readonly nameKey: `fuel.${FuelClass}`;
  readonly descriptionKey: `fuelAbout.${FuelClass}`;
  readonly scopeKey: "fuelScope";
}

function fuel(kind: FuelClass): FuelPreset {
  return { id: kind, version: 1, nameKey: `fuel.${kind}`, descriptionKey: `fuelAbout.${kind}`, scopeKey: "fuelScope" };
}

export const fuelPresets: Readonly<Record<FuelClass, FuelPreset>> = {
  solid: fuel("solid"), liquid: fuel("liquid"), mixed: fuel("mixed"), custom: fuel("custom"),
};
