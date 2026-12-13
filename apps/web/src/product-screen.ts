import { useSyncExternalStore } from "react";
import type { projectMessages } from "@rocket-laboratory/i18n/project";
import { fragmentParams, projectFromAddress } from "./local-address";

export const productScreens = {
  home: "index.html", projects: "index.html", vehicle: "vehicle-check.html", parts: "vehicle-check.html",
  section: "vehicle-check.html", physics: "input-check.html", environment: "input-check.html",
  spaceport: "launch-check.html", control: "launch-check.html", cameras: "launch-check.html",
  space: "launch-check.html", recovery: "launch-check.html", history: "vehicle-check.html",
  experiment: "render-check.html", analysis: "render-check.html", compare: "render-check.html",
  replay: "render-check.html", export: "render-check.html", library: "science-library.html", settings: "index.html",
} as const;

export type ProductScreen = keyof typeof productScreens;

export function usesWorkspaceHeader(screen: ProductScreen | null | undefined) {
  return !!screen && fragmentParams().has("screen");
}

const defaults: Readonly<Record<string, ProductScreen>> = {
  "index.html": "home", "vehicle-check.html": "vehicle", "input-check.html": "physics",
  "launch-check.html": "control", "render-check.html": "experiment", "science-library.html": "library",
};

export function currentProductScreen(url = new URL(location.href)) {
  const page = url.pathname.split("/").at(-1) || "index.html";
  const params = fragmentParams(url);
  const screen = params.get("screen") as ProductScreen | null;
  if (screen && Object.hasOwn(productScreens, screen) && productScreens[screen] === page) return screen;
  if (page === "launch-check.html" && params.has("spaceport")) return "spaceport";
  return defaults[page] ?? null;
}

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

export function useProductScreen() {
  return useSyncExternalStore(subscribe, () => currentProductScreen());
}

export function useWorkspaceHeader() {
  return useSyncExternalStore(subscribe, () => usesWorkspaceHeader(currentProductScreen()));
}

export function productHref(screen: ProductScreen, project = projectFromAddress()) {
  const params = new URLSearchParams({ screen });
  if (project) params.set("project", project);
  const query = screen === "environment" || screen === "physics" ? "?mode=" + screen : "";
  return import.meta.env.BASE_URL + productScreens[screen] + query + "#" + params;
}

type ProjectStatus = {
  readonly name: string;
  readonly status: keyof typeof projectMessages;
};
let projectStatus: ProjectStatus | null = null;
const observers = new Set<() => void>();

export function publishProductProject(value: ProjectStatus | null) {
  if (projectStatus?.name === value?.name && projectStatus?.status === value?.status) return;
  projectStatus = value;
  for (const update of observers) update();
}

function subscribeProject(update: () => void) {
  observers.add(update);
  return () => { observers.delete(update); };
}

export function useProductProject() {
  return useSyncExternalStore(subscribeProject, () => projectStatus);
}
