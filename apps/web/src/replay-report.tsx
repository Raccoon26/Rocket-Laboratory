import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { analysisCsv, analysisJson } from "@rocket-laboratory/contracts/analysis-export";
import { recordedSamples } from "@rocket-laboratory/contracts/replay";
import { alignedDifferences, comparisonLimit, points } from "@rocket-laboratory/contracts/telemetry";
import type { AnalysisRun, Metric } from "@rocket-laboratory/contracts/telemetry";
import { analysisText } from "@rocket-laboratory/i18n/analysis";
import { experimentText } from "@rocket-laboratory/i18n/experiments";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { productText } from "@rocket-laboratory/i18n/product";
import { replayText } from "@rocket-laboratory/i18n/replay";
import { paintAnalysisPlot } from "./analysis-plot";
import { downloadReplayFile } from "./replay-download";
import { emptyCanvas } from "./replay-video";

type Details = (run: AnalysisRun, peer: AnalysisRun | undefined, locale: Locale) => ReactNode;

function reportChart(run: AnalysisRun, peer: AnalysisRun | undefined, locale: Locale) {
  const recordedLine = (record: AnalysisRun) => points(record, "position", 0, "m", "science", "primary")
    .map(point => point.event === null ? point : { ...point, gap: true });
  const line = recordedLine(run);
  if (!line.length) return null;
  const comparison = peer && !comparisonLimit(run, peer, "science", "primary") ? recordedLine(peer) : [];
  const times = [...line, ...comparison].map(point => point.t);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 682;
    canvas.height = 210;
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      paintAnalysisPlot(ctx, canvas.width, canvas.height, { lines: [line, comparison],
        range: [Math.min(...times), Math.max(...times)], theme: "light", monochrome: true,
        number: new Intl.NumberFormat(locale, { maximumSignificantDigits: 5 }) });
      return canvas.toDataURL("image/png");
    } finally { emptyCanvas(canvas); }
  } catch { return null; }
}

function ScienceReport({ run, title, chart, peer, locale, details, image }: {
  run: AnalysisRun; peer: AnalysisRun | undefined; title: string; chart: string | null; locale: Locale;
  details: Details | undefined; image: React.RefObject<HTMLImageElement | null>;
}) {
  const text = replayText(locale), analysis = analysisText(locale);
  const supported = peer && !comparisonLimit(run, peer, "science", "primary");
  const differences = supported ? alignedDifferences(points(run, "position", 0, "m", "science", "primary"),
    points(peer, "position", 0, "m", "science", "primary")) : [];
  return <article className="replay-print" lang={locale} aria-label={text("report")}>
    <h1>{text("report")}</h1>
    <h2>{title}</h2>
    <p>{text("science")} · {run.source}</p>
    {details?.(run, supported ? peer : undefined, locale)}
    <figure>
      <figcaption>{text("line")} · {analysis("science")} (s)</figcaption>
      {chart ? <img ref={image} src={chart} alt={analysis("plot") + " · " + text("line")} /> : <p>{analysis("fallback")}</p>}
      {supported && <p>A · {run.id} / B · {peer.id}</p>}
    </figure>
    <table>
      <caption>{analysis("science")} · {analysis("primary")} / {analysis("companion")}</caption>
      <thead><tr><th scope="col">{text("ordinal")}</th><th scope="col">{analysis("science")} (s)</th>
        <th scope="col">{analysis("primary")} / {analysis("companion")}</th><th scope="col">{analysis("position")} (m)</th>
        <th scope="col">{analysis("velocity")} (m/s)</th><th scope="col">{analysis("events")}</th></tr></thead>
      <tbody>{recordedSamples(run).flatMap(sample => [sample.science, sample.education?.companion].flatMap(state => state ?
        [<tr key={state.stateId + "/" + state.time.outputSeq}><td>{state.time.outputSeq}</td><td>{state.time.seconds}</td>
          <td>{state.bodyId ?? state.stateId}</td><td>{state.position.join(" / ")}</td><td>{state.velocity.join(" / ")}</td>
          <td>{sample.eventId ?? "—"}</td></tr>] : []))}</tbody>
    </table>
    {peer && <section>
      <h2>{text("peer")} · {experimentText(locale, peer.input.profile)}</h2>
      {details?.(peer, undefined, locale)}
      {supported ? <table><caption>{text("diff")} · {text("line")}</caption>
        <thead><tr><th scope="col">{analysis("science")} (s)</th><th scope="col">Δx (m)</th></tr></thead>
        <tbody>{differences.length ? differences.map(row => <tr key={row.t}><td>{row.t}</td><td>{-row.difference}</td></tr>) :
          <tr><td colSpan={2}>{analysis("noCommon")}</td></tr>}</tbody></table>
        : <p>{analysis(comparisonLimit(run, peer, "science", "primary") ?? "missing")}</p>}
    </section>}
  </article>;
}

export function ReportExports({ run, title, peer, locale, units, details, selection }: {
  run: AnalysisRun; title: string; peer: AnalysisRun | undefined; locale: Locale;
  units: Partial<Record<Metric, string>> | undefined; details: Details | undefined;
  selection?: { format: string; target: HTMLElement | null; feedback: HTMLElement | null } | undefined;
}) {
  const text = replayText(locale);
  const [error, setError] = useState(false);
  const [print, setPrint] = useState<{ chart: string | null } | null>(null);
  const generation = useRef(0);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const clear = () => { generation.current++; setPrint(null); };
    window.addEventListener("afterprint", clear);
    window.addEventListener("pagehide", clear);
    return () => {
      generation.current++;
      window.removeEventListener("afterprint", clear);
      window.removeEventListener("pagehide", clear);
    };
  }, []);

  function download(kind: "csv" | "json") {
    setError(false);
    try {
      const blob = kind === "csv" ? new Blob([analysisCsv(run, units)], { type: "text/csv;charset=utf-8" }) :
        new Blob([analysisJson(run)], { type: "application/json" });
      downloadReplayFile(blob, "rocket-laboratory-analysis." + kind);
    } catch { setError(true); }
  }

  async function printReport() {
    setError(false);
    const id = ++generation.current;
    try {
      const chart = reportChart(run, peer, locale);
      flushSync(() => setPrint({ chart }));
      await image.current?.decode();
      if (generation.current === id) window.print();
    } catch {
      if (generation.current !== id) return;
      setError(true);
      setPrint(null);
    }
  }

  return <section className="replay-reports" aria-label={text("outputs")}>
    <div className="replay-buttons">
      <button type="button" onClick={() => download("csv")}>{text("csv")}</button>
      <button type="button" onClick={() => download("json")}>{text("json")}</button>
      <button type="button" disabled={!!print} onClick={() => void printReport()}>{text("print")}</button>
    </div>
    <p>{text("printHelp")}</p>
    {selection?.target && (selection.format === "csv" || selection.format === "json" || selection.format === "pdf") &&
      createPortal(<button type="button" className="primary" disabled={!!print} onClick={() => {
        if (selection.format === "pdf") void printReport();
        else download(selection.format as "csv" | "json");
      }}>{selection.format === "pdf" ? text("print") : productText(locale)("exportAction")}</button>, selection.target)}
    {error && (selection?.feedback ? createPortal(<p role="alert">{text("exportError")}</p>, selection.feedback) : <p role="alert">{text("exportError")}</p>)}
    {print && createPortal(<ScienceReport run={run} title={title} chart={print.chart} locale={locale} peer={peer} details={details} image={image} />, document.body)}
  </section>;
}
