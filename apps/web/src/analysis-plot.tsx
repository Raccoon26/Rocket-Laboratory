import { useEffect, useRef, useState } from "react";
import { graphPoints, telemetryLimits } from "@rocket-laboratory/contracts/telemetry";
import type { PlotPoint } from "@rocket-laboratory/contracts/telemetry";

interface PlotData {
  readonly lines: readonly (readonly PlotPoint[])[];
  readonly range: readonly [number, number];
  readonly theme: "dark" | "light";
  readonly number: Intl.NumberFormat;
  readonly monochrome?: boolean;
}

export function paintAnalysisPlot(context: CanvasRenderingContext2D, width: number, height: number, data: PlotData) {
  const [low, high] = data.range;
  const points = data.lines.map(line => graphPoints(line, low, high));
  const values = points.flatMap(line => line.map(point => point.value));
  const min = Math.min(...values), max = Math.max(...values);
  const middle = min === max ? 0.5 : 0;
  const left = 55, right = width - 16, top = 12, bottom = height - 28;
  const light = data.theme === "light";
  const x = (time: number) => left + (right - left) * (high === low ? 0.5 : (time - low) / (high - low));
  const y = (value: number) => bottom - (bottom - top) * (middle || (value - min) / (max - min));
  context.clearRect(0, 0, width, height);
  context.strokeStyle = light ? "#64748b" : "#a4b1c3";
  context.fillStyle = light ? "#243349" : "#e2e8f0";
  context.font = "12px system-ui";
  context.beginPath();
  context.moveTo(left, top);
  context.lineTo(left, bottom);
  context.lineTo(right, bottom);
  context.stroke();
  context.fillText(data.number.format(low), left, height - 7, 64);
  if (high !== low) {
    context.textAlign = "right";
    context.fillText(data.number.format(high), right, height - 7, 64);
    context.textAlign = "start";
  }
  if (values.length) {
    context.fillText(data.number.format(min), 1, Math.min(bottom, y(min) + 4), left - 6);
    if (min !== max) context.fillText(data.number.format(max), 1, top + 4, left - 6);
  }
  for (const [index, line] of points.entries()) {
    const color = data.monochrome ? "#1b1b1b" :
      light ? (index === 0 ? "#165aa8" : "#8a4100") : (index === 0 ? "#83c6ff" : "#ffbd76");
    context.strokeStyle = color;
    context.fillStyle = color;
    context.setLineDash(index === 0 ? [] : [4, 3]);
    context.beginPath();
    for (const [i, point] of line.entries()) {
      if (!i || point.gap) context.moveTo(x(point.t), y(point.value));
      else context.lineTo(x(point.t), y(point.value));
    }
    context.stroke();
    context.setLineDash([]);
    for (const point of line) {
      const xp = x(point.t), yp = y(point.value);
      if (index === 1) context.fillRect(xp - 2, yp - 2, 4, 4);
      else {
        context.beginPath();
        context.arc(xp, yp, 2.5, 0, Math.PI * 2);
        context.fill();
      }
      if (point.event !== null) context.strokeRect(xp - 4, yp - 4, 8, 8);
    }
  }
}

export function AnalysisPlot({ data, label, fallback }: { data: PlotData; label: string; fallback: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(data);
  const request = useRef<() => void>(() => {});
  const [unavailable, fail] = useState(false);
  useEffect(() => { latest.current = data; request.current(); }, [data]);
  useEffect(() => {
    const element = canvas.current!;
    let context: CanvasRenderingContext2D | null;
    try { context = element.getContext("2d"); } catch { context = null; }
    if (!context) { fail(true); return; }
    let frame: number | null = null;
    let ended = false;
    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }
    function schedule() {
      if (ended || frame !== null || document.hidden) return;
      if (element.clientWidth < 80 || element.clientHeight < 56) {
        element.width = element.height = 0;
        return;
      }
      frame = requestAnimationFrame(() => {
        frame = null;
        if (ended || document.hidden) return;
        const width = element.clientWidth, height = element.clientHeight;
        if (width < 80 || height < 56) return;
        const ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(telemetryLimits.pixels / (width * height)));
        const w = Math.floor(width * ratio), h = Math.floor(height * ratio);
        if (w < 1 || h < 1) return;
        if (w < element.width) element.width = w;
        if (h !== element.height) element.height = h;
        if (w !== element.width) element.width = w;
        try {
          context!.setTransform(w / width, 0, 0, h / height, 0, 0);
          paintAnalysisPlot(context!, width, height, latest.current);
        } catch { lost(); }
      });
    }
    function lost() {
      ended = true;
      stop();
      observer.disconnect();
      element.width = element.height = 0;
      fail(true);
    }
    function visibility() { if (document.hidden) stop(); else schedule(); }
    function pageHide() { stop(); element.width = element.height = 0; }
    const observer = new ResizeObserver(schedule);
    observer.observe(element);
    element.addEventListener("contextlost", lost);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pageHide);
    window.addEventListener("pageshow", schedule);
    request.current = schedule;
    schedule();
    return () => {
      ended = true;
      pageHide();
      observer.disconnect();
      element.removeEventListener("contextlost", lost);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pageHide);
      window.removeEventListener("pageshow", schedule);
      request.current = () => {};
    };
  }, []);
  return <div className="analysis-plot"><canvas ref={canvas} role="img" aria-label={label} hidden={unavailable} />
    {unavailable && <p role="status">{fallback}</p>}</div>;
}
