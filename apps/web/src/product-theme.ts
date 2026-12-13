import { useMemo, useSyncExternalStore } from "react";
import type { RenderSettings } from "@rocket-laboratory/contracts/render";

type Theme = RenderSettings["theme"];
const key = "rocket-laboratory.theme";
let preference: Theme | undefined;
try {
  const stored = localStorage.getItem(key);
  if (stored === "dark" || stored === "light") preference = stored;
} catch { /* The session still supports changing the theme. */ }

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setProductTheme(value: Theme) {
  if (preference === value) return;
  preference = value;
  try { localStorage.setItem(key, value); } catch { /* Keep the in-memory preference. */ }
  for (const listener of listeners) listener();
}

export function useProductTheme(fallback: Theme = "dark") {
  return useSyncExternalStore(subscribe, () => preference ?? fallback);
}

export function useDisplayTheme(settings: RenderSettings) {
  const theme = useProductTheme(settings.theme);
  return useMemo(() => settings.theme === theme ? settings : { ...settings, theme }, [settings, theme]);
}
