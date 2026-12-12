import { useEffect, useRef, useState } from "react";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";
import type { AssemblyScene } from "@rocket-laboratory/contracts/vehicle-scene";
import type { VehicleViewSettings } from "@rocket-laboratory/contracts/vehicle-view";
import type { LaunchDisplay } from "@rocket-laboratory/contracts/launch";
import type { CameraPlan } from "@rocket-laboratory/contracts/camera";
import type { CanvasFailure, CanvasOptions, CanvasRenderer } from "@rocket-laboratory/render-2d";

interface CanvasInputs {
  scene: AssemblyScene | null;
  labels: { part: (id: string, name: string) => string; scale: (units: number) => string };
  settings: RenderSettings;
  view: VehicleViewSettings;
  ids: readonly string[];
  primary: string | null;
  placementMode: boolean;
  gridStep: number | null;
  launch?: LaunchDisplay;
  plan?: CameraPlan;
  budget?: number;
  scienceLabels?: Parameters<CanvasRenderer["setLabels"]>[0];
  logos?: ReadonlyMap<string, CanvasImageSource>;
}

function sync(instance: CanvasRenderer, input: CanvasInputs) {
  instance.setSettings(input.settings);
  instance.setCameraPlan(input.plan ?? null, input.budget);
  if (input.scienceLabels) instance.setLabels(input.scienceLabels);
  instance.setAssembly(input.scene);
  instance.setAssemblyLabels(input.labels);
  instance.setAssemblyLogos(input.logos);
  instance.selectAssemblyParts(input.ids, input.primary);
  instance.setAssemblyView(input.view);
  instance.setLaunchDisplay(input.launch ?? null);
  instance.setPlacementMode(input.placementMode, input.gridStep);
}

export function useAssemblyCanvas(input: CanvasInputs, cancel: () => void, enabled = true, options?: CanvasOptions) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<CanvasRenderer | null>(null);
  const state = useRef(input);
  const cancelRef = useRef(cancel);
  const optionsRef = useRef(options);
  const [generationKey, retry] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [failure, setFailure] = useState<CanvasFailure | "load">("initialization");
  useEffect(() => {
    state.current = input;
    cancelRef.current = cancel;
    optionsRef.current = options;
    if (renderer.current) sync(renderer.current, input);
  }, [input, cancel, options]);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !enabled) return;
    let generation = 0;
    function release() {
      cancelRef.current();
      generation++;
      renderer.current?.dispose();
      renderer.current = null;
    }
    function start() {
      const current = ++generation;
      setStatus("loading");
      void import("@rocket-laboratory/render-2d").then(({ CanvasRenderer }) => {
        if (generation !== current) return;
        const instance = new CanvasRenderer(element!, (failure) => {
          renderer.current = null;
          cancelRef.current();
          setFailure(failure);
          setStatus("unavailable");
        }, optionsRef.current);
        sync(instance, state.current);
        if (!instance.initialize()) return;
        renderer.current = instance;
        setStatus("ready");
      }).catch(() => { if (generation === current) { setFailure("load"); setStatus("unavailable"); } });
    }
    function restore(event: PageTransitionEvent) { if (event.persisted) start(); }
    function hide() { if (document.hidden) cancelRef.current(); }
    function blur() { cancelRef.current(); }
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", restore);
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", hide);
    start();
    return () => {
      window.removeEventListener("pagehide", release);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", hide);
      release();
    };
  }, [enabled, generationKey]);
  return { canvas, renderer, status, failure, generationKey, retry: () => retry(value => value + 1) };
}
