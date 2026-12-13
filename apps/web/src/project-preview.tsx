import { useEffect, useState } from "react";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";
import { uiText } from "@rocket-laboratory/i18n/ui";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import { buildAssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import { buildSpaceportScene } from "@rocket-laboratory/contracts/spaceport";
import type { ProjectData } from "@rocket-laboratory/contracts/project";
import { points } from "@rocket-laboratory/contracts/telemetry";
import type { PlotPoint } from "@rocket-laboratory/contracts/telemetry";
import type { ExperimentProfile } from "@rocket-laboratory/contracts/inputs";
import { defaultVehicleView } from "@rocket-laboratory/contracts/vehicle-view";
import { AnalysisPlot } from "./analysis-plot";
import { useProductTheme } from "./product-theme";
import { useAssemblyCanvas } from "./use-assembly-canvas";
import { readProjectPreview } from "./project-store";
import type { ProjectEntry } from "./project-store";

type Preview = { scene: AssemblyScene; view: "side" | "top" } | { samples: PlotPoint[]; profile: ExperimentProfile };
const cancel = () => {};
const labels = { part: (_: string, name: string) => name, scale: () => "" };

function previewFor(data: ProjectData): Preview | null {
  const rocket = data.rockets.find(item => item.design.designId === data.activeVehicle);
  if (rocket) {
    const scene = buildAssemblyScene(rocket.design);
    if (scene.parts.some(part => part.visible && part.appearance)) return { scene, view: "side" };
  }
  if (data.port?.facilities.some(part => part.visible)) return { scene: buildSpaceportScene(data.port).scene, view: "top" };
  for (const run of [...data.analysis].reverse()) {
    const samples = points(run, "speed", 0, "m/s", "science", "primary");
    if (samples.length) return { samples, profile: run.input.profile as ExperimentProfile };
  }
  return null;
}

export function PreviewCanvas({ value, locale }: { value: Extract<Preview, { scene: AssemblyScene }>; locale: Locale }) {
  const theme = useProductTheme();
  const preview = useAssemblyCanvas({ scene: value.scene, labels,
    settings: { view: value.view, quality: "low", theme, hiddenLayers: [] }, view: defaultVehicleView,
    ids: [], primary: null, placementMode: false, gridStep: null,
  }, cancel, true, { fitAssembly: true });
  return <><canvas ref={preview.canvas} aria-hidden="true" />
    {preview.status === "unavailable" && <span>{productText(locale)("noPreview")}</span>}</>;
}

export function ProjectPreview({ entry, locale }: { entry: ProjectEntry; locale: Locale }) {
  const [state, setState] = useState<{ generation: string; value: Preview | null }>();
  const theme = useProductTheme();
  const generation = entry.current.id;
  useEffect(() => {
    let active = true;
    void readProjectPreview(entry.id, generation).then(project => previewFor(project.data), () => null).then(value => {
      if (active) setState({ generation, value });
    });
    return () => { active = false; };
  }, [entry.id, generation]);
  const value = state?.generation === generation ? state.value : undefined;
  return <div className="project-preview" data-preview={value === undefined ? "loading" : value ? "ready" : "unavailable"}>
    {value === undefined ? <span>{uiText(locale)("loading")}</span> : value === null ? <span>{productText(locale)("noPreview")}</span>
      : "scene" in value ? <PreviewCanvas value={value} locale={locale} />
      : <AnalysisPlot data={{ lines: [value.samples], range: [value.samples[0]!.t, value.samples.at(-1)!.t], theme,
        number: new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 }) }} label={experimentText(locale, value.profile)}
        fallback={productText(locale)("noPreview")} />}
  </div>;
}
