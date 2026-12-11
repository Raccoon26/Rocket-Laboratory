import type { KeyboardEvent } from "react";
import type { CanvasRenderer } from "@rocket-laboratory/render-2d";

export function operateView(event: KeyboardEvent<HTMLDivElement>, target: CanvasRenderer | null) {
  if (!target || event.altKey || event.ctrlKey || event.metaKey || event.target !== event.currentTarget) return;
  const step = 40;
  switch (event.key) {
    case "ArrowLeft": target.pan(-step, 0); break;
    case "ArrowRight": target.pan(step, 0); break;
    case "ArrowUp": target.pan(0, -step); break;
    case "ArrowDown": target.pan(0, step); break;
    case "+": case "=": target.zoom(1.25); break;
    case "-": target.zoom(0.8); break;
    case "Home": target.restoreView(); break;
    default: return;
  }
  event.preventDefault();
}
