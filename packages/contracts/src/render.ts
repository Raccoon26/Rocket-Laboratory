import type { FrameDefinition, ScienceState } from "./science";
import type { AssemblyScene } from "./vehicle-scene";
import type { VehicleViewSettings } from "./vehicle-view";
import type { LaunchDisplay } from "./launch";
import type { SpaceportEnvironment } from "./spaceport";

export type View = "side" | "front" | "top";
export type Quality = "low" | "standard" | "high";
export type Layer = "background" | "grid" | "environment" | "objects" | "axes" | "scale" | "labels" | "selection" | "diagnostics";
export type Vector3 = ScienceState["position"];

export interface RenderSnapshot {
  readonly states: readonly ScienceState[];
  readonly eventId: number | null;
}

export interface RenderSettings {
  readonly view: View;
  readonly quality: Quality;
  readonly theme: "dark" | "light";
  readonly hiddenLayers: readonly Layer[];
  readonly environment?: SpaceportEnvironment;
}

export interface SceneRenderer {
  initialize(): boolean;
  begin(runId: string, frame: FrameDefinition): boolean;
  receive(snapshot: RenderSnapshot): boolean;
  finish(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  setSettings(settings: RenderSettings): void;
  setAssembly(scene: AssemblyScene | null): void;
  setAssemblyView(settings: VehicleViewSettings): void;
  setLaunchDisplay(display: LaunchDisplay | null): void;
  draw(): void;
  reset(): void;
  dispose(): void;
}
