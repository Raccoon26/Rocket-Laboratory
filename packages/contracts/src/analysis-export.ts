import { recordedSamples } from "./replay";
import { displayQuantity, metrics, quantity } from "./telemetry";
import type { AnalysisRun, Metric } from "./telemetry";

const field = (value: string | number | boolean | null | undefined) => {
  if (typeof value !== "string") return value == null ? "" : Object.is(value, -0) ? "-0" : String(value);
  const safe = /^[\s\p{Cc}\p{Cf}]*[=+@-]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
};

const headings = ["experiment_id", "run_id", "record_id", "sample_seq", "authority_time_s", "sample_time_s", "time_scale",
  "epoch_id", "event_seq", "event_id", "body_id", "frame_id", "quantity", "component", "si_value", "si_unit",
  "display_value", "display_unit", "quantity_source", "source", "model_id", "model_version", "verification",
  "worker_interpolated_output", "interrupted", "collection_limited", "terminal_state"] as const;

export function analysisCsv(run: AnalysisRun, units: Partial<Record<Metric, string>> = {}) {
  const rows = [headings.join(",")];
  for (const sample of recordedSamples(run)) {
    for (const body of ["primary", "companion"] as const) {
      const state = body === "primary" ? sample.science : sample.education?.companion;
      if (!state) continue;
      for (const metric of Object.keys(metrics) as Metric[]) {
        const values = quantity(sample, metric, body);
        if (!values) continue;
        const si = metrics[metric][0];
        const requested = units[metric];
        const choices: readonly string[] = metrics[metric];
        const display = requested && choices.includes(requested) ? requested : si;
        values.values.forEach((value, axis) => {
          rows.push([run.input.profile, run.runId, run.id, state.time.outputSeq, state.time.seconds, sample.science.time.seconds,
            state.time.scale, state.time.epochId, state.time.eventSeq, sample.eventId, state.bodyId, state.frameId, metric,
            axis, value, si, displayQuantity(value, metric, display), display, values.source, run.source, run.input.modelId,
            run.input.modelVersion, state.verification, sample.interpolated, run.interrupted, run.limited,
            run.terminal?.state ?? null].map(field).join(","));
        });
      }
    }
  }
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}

export function analysisJson(run: AnalysisRun) {
  return JSON.stringify({ format: "rocket-laboratory-analysis", version: 1, units: "SI", run }, null, 2) + "\n";
}
