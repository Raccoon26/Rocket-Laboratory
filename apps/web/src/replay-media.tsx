import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { productText } from "@rocket-laboratory/i18n/product";
import type { ReplayRange } from "@rocket-laboratory/contracts/replay";
import { replayText } from "@rocket-laboratory/i18n/replay";
import type { Locale } from "@rocket-laboratory/i18n/locale";
import { downloadReplayFile } from "./replay-download";
import { canvasFor, emptyCanvas, encodeOffline, probeVideo, recordLive, reserveVideo, validatedVideo,
  liveVideoAvailable, offlineVideoAvailable, videoBitrates, videoLimits, videoSizes } from "./replay-video";
import type { LiveControl, VideoFormat, VideoKind, VideoProgress } from "./replay-video";
import "./replay.css";

interface MediaInput {
  locale: Locale;
  available: boolean;
  sources: (all: boolean) => readonly HTMLCanvasElement[];
  labels: () => readonly string[];
  supportsLayout?: boolean;
  exportSelection?: { format: ExportFormat; action: HTMLElement | null; feedback: HTMLElement | null; mirrorFeedback: boolean;
    onBusy: (busy: boolean) => void; onUnsupported: (format: VideoFormat) => void } | undefined;
  offline?: {
    range: ReplayRange;
    setup: (canvas: HTMLCanvasElement, overlay: boolean) => { draw: (at: number) => void; dispose: () => void };
  };
}

export type ExportFormat = VideoFormat | "png" | "csv" | "json" | "pdf";

export function paintOverlay(canvas: HTMLCanvasElement, lines: readonly string[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !lines.length) return;
  const font = canvas.width >= 850 ? 16 : 12;
  const height = Math.ceil(font * 1.35);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = font + "px system-ui, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(10,16,28,.92)";
  ctx.fillRect(0, canvas.height - lines.length * height - 14, canvas.width, lines.length * height + 14);
  ctx.fillStyle = "white";
  lines.forEach((line, i) => ctx.fillText(line, 12, canvas.height - (lines.length - i) * height - 7, canvas.width - 24));
  ctx.restore();
}

function compose(canvas: HTMLCanvasElement, sources: readonly HTMLCanvasElement[], overlay: readonly string[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx || sources.length === 0 || sources.some(source => !source.width || !source.height)) throw new Error("canvas");
  const columns = sources.length === 1 ? 1 : 2, rows = Math.ceil(sources.length / columns);
  const width = canvas.width / columns, height = canvas.height / rows;
  ctx.fillStyle = "#141b25";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  sources.forEach((source, i) => {
    const scale = Math.min(width / source.width, height / source.height);
    const w = scale * source.width, h = scale * source.height;
    ctx.drawImage(source, (i % columns) * width + (width - w) / 2, Math.floor(i / columns) * height + (height - h) / 2, w, h);
  });
  paintOverlay(canvas, overlay);
}

type Status = "idle" | "checking" | "recording" | "recordPaused" | "generating" | "preparing" | "complete" | "cancelled";
type Failure = "canvas" | "storage" | "capacity" | "busy" | "encode" | "unsupported" | "exportError";
function failureKey(error: unknown): Failure {
  if (error instanceof DOMException && error.name === "QuotaExceededError") return "storage";
  const message = error instanceof Error ? error.message : "";
  if (message === "canvas" || message === "capacity" || message === "busy" || message === "unsupported") return message;
  return "encode";
}

let clearPublished: (() => void) | null = null;

export default function ReplayMedia(props: MediaInput) {
  const { locale, available, supportsLayout, offline, exportSelection } = props;
  const product = productText(locale);
  const text = replayText(locale);
  const id = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<Failure | null>(null);
  const [pngReady, setPngReady] = useState(false);
  const [sizeIndex, setSize] = useState(0);
  const [bitrateIndex, setBitrate] = useState(0);
  const [legacyFormat, setFormat] = useState<VideoFormat>("webm");
  const format = exportSelection?.format === "mp4" ? "mp4" : exportSelection ? "webm" : legacyFormat;
  const [all, setLayout] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const [rejected, setRejected] = useState<ReadonlySet<string>>(() => new Set());
  const [progress, setProgress] = useState<VideoProgress>({ seconds: 0, bytes: 0 });
  const [output, setOutput] = useState<{ blob: Blob; format: VideoFormat } | null>(null);
  const operation = useRef<AbortController | null>(null);
  const control = useRef<LiveControl | null>(null);
  const authorized = useRef(new Set<string>());
  const owner = useRef<(() => void) | null>(null);
  const png = useRef<HTMLCanvasElement | null>(null);
  const pngRelease = useRef<(() => void) | null>(null);
  const currentProps = useRef(props);
  useEffect(() => { currentProps.current = props; }, [props]);
  useEffect(() => {
    const abort = () => operation.current?.abort();
    const close = () => {
      abort();
      if (png.current) { emptyCanvas(png.current); png.current = null; }
      pngRelease.current?.();
      pngRelease.current = null;
      if (owner.current === clearPublished) clearPublished = null;
    };
    const hidden = () => { if (document.hidden) abort(); };
    window.addEventListener("pagehide", close);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", hidden);
      close();
      operation.current = null;
    };
  }, []);
  const active = status === "checking" || status === "recording" || status === "recordPaused" || status === "generating" || status === "preparing";
  const size = videoSizes[sizeIndex]!, bitrate = videoBitrates[bitrateIndex]!;
  const profile = (kind: VideoKind) => [kind, kind === "offline" ? "webm" : format, sizeIndex, bitrateIndex].join("/");
  const liveUnsupported = rejected.has(profile("live"));
  const offlineUnsupported = !!offline && format === "webm" && rejected.has(profile("offline"));
  const onBusy = exportSelection?.onBusy;
  useEffect(() => { onBusy?.(active); return () => onBusy?.(false); }, [active, onBusy]);
  const duration = offline ? offline.range[1] - offline.range[0] : 0;
  const clipPossible = !!offline && duration > 0 && duration <= videoLimits.seconds;
  const mb = (bytes: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(bytes / 1_000_000) + " MB";
  const estimate = (seconds: number) => text("estimated", { size: mb(bitrate / 8 * seconds) });

  async function video(kind: VideoKind) {
    if (operation.current || png.current || !available || rejected.has(profile(kind))) return;
    let release: (() => void) | undefined;
    let canvas: HTMLCanvasElement | undefined, dispose: (() => void) | undefined;
    const aborter = new AbortController();
    const { signal } = aborter;
    const liveSources = kind === "live" ? props.sources(all) : [];
    const videoFormat = kind === "offline" ? "webm" : format;
    const update = (value: VideoProgress) => { if (operation.current === aborter && !signal.aborted) setProgress(value); };
    try {
      release = reserveVideo();
      operation.current = aborter;
      clearPublished?.();
      clearPublished = null;
      setOutput(null);
      setError(null);
      setProgress({ seconds: 0, bytes: 0 });
      const key = profile(kind);
      if (!authorized.current.has(key)) {
        setStatus("checking");
        try { await probeVideo(kind, size, bitrate, videoFormat, signal); }
        catch (error) {
          if (signal.aborted || failureKey(error) === "storage") throw error;
          throw new Error("unsupported", { cause: error });
        }
        authorized.current.add(key);
      }
      signal.throwIfAborted();
      canvas = canvasFor(size);
      let blob: Blob;
      if (kind === "offline" && offline) {
        setStatus("generating");
        const render = offline.setup(canvas, overlay);
        dispose = render.dispose;
        blob = await encodeOffline(canvas, size, bitrate, duration,
          offset => render.draw(offline.range[0] + offset), update, signal);
      } else {
        if (!liveSources.length) throw new Error("canvas");
        const buffer = canvas;
        setStatus("recording");
        blob = await recordLive(buffer, size, bitrate, videoFormat, () => {
          if (liveSources.some(source => !source.isConnected || source.hidden)) throw new Error("canvas");
          compose(buffer, liveSources, overlay ? currentProps.current.labels() : []);
        }, update, signal, next => { control.current = next; });
      }
      setStatus("preparing");
      await validatedVideo(blob, videoFormat);
      signal.throwIfAborted();
      if (operation.current !== aborter) return;
      setOutput({ blob, format: videoFormat });
      const clear = () => { setOutput(null); setStatus(state => state === "complete" ? "idle" : state); };
      owner.current = clear;
      clearPublished = clear;
      setStatus("complete");
    } catch (cause) {
      if (operation.current !== aborter && release) return;
      setStatus(signal.aborted ? "cancelled" : "idle");
      const problem = failureKey(cause);
      if (problem === "unsupported" && !signal.aborted) {
        setRejected(previous => new Set([...previous, profile(kind)]));
        if (kind === "live" && (format === "mp4" || !clipPossible || offlineUnsupported) ||
            kind === "offline" && !liveVideoAvailable("webm")) exportSelection?.onUnsupported(videoFormat);
      }
      setError(signal.aborted || problem === "unsupported" ? null : problem);
    } finally {
      dispose?.();
      if (canvas) emptyCanvas(canvas);
      release?.();
      if (operation.current === aborter) { operation.current = null; control.current = null; }
    }
  }

  function screenshot() {
    if (operation.current || png.current) return;
    let canvas: HTMLCanvasElement | undefined;
    let release: (() => void) | undefined;
    try {
      setPngReady(false);
      setError(null);
      release = reserveVideo();
      pngRelease.current = release;
      canvas = canvasFor(size);
      const buffer = canvas;
      png.current = buffer;
      compose(buffer, props.sources(all), overlay ? props.labels() : []);
      buffer.toBlob(blob => {
        emptyCanvas(buffer);
        release?.();
        if (png.current !== buffer) return;
        png.current = null;
        pngRelease.current = null;
        try {
          if (!blob || blob.type !== "image/png" || blob.size > videoLimits.bytes) throw new Error("exportError");
          downloadReplayFile(blob, "rocket-laboratory.png");
          setPngReady(true);
        } catch (cause) { setError(failureKey(cause) === "storage" ? "storage" : "exportError"); }
      }, "image/png");
    } catch (cause) {
      if (canvas) emptyCanvas(canvas);
      release?.();
      pngRelease.current = null;
      png.current = null;
      setError(failureKey(cause));
    }
  }

  const picked = exportSelection?.format;
  const canClip = clipPossible && !offlineUnsupported && offlineVideoAvailable();
  const primary = picked === "png" ? screenshot
    : picked === "mp4" ? () => void video("live")
      : picked === "webm" ? () => void video(canClip ? "offline" : "live") : null;
  const possible = picked === "png" || (picked === "webm" && canClip) || (!liveUnsupported && liveVideoAvailable(format));
  const progressControls = <>
    <div className="replay-buttons">
      {(status === "recording" || status === "recordPaused") && <>
        <button type="button" onClick={() => {
          if (status === "recording") control.current?.pause(); else control.current?.resume();
          setStatus(status === "recording" ? "recordPaused" : "recording");
        }}>{text(status === "recording" ? "pauseVideo" : "resumeVideo")}</button>
        <button type="button" onClick={() => { control.current?.stop(); setStatus("preparing"); }}>{text("stopVideo")}</button>
      </>}
      {active && <button type="button" onClick={() => operation.current?.abort()}>{text("cancel")}</button>}
      {output && <button type="button" onClick={() => {
        try { downloadReplayFile(output.blob, "rocket-laboratory." + output.format); }
        catch (cause) { setError(failureKey(cause) === "storage" ? "storage" : "exportError"); }
      }}>{text("download")}</button>}
    </div>
    {status !== "idle" && <p role="status">{text(status)}</p>}
    {status === "generating" && <progress aria-label={text("generating")} value={Math.min(progress.seconds, duration)} max={duration} />}
    {(active || output) && <p>{text("frameTime")} · {new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
      .format(progress.seconds)} s · {mb(progress.bytes)}</p>}
    {pngReady && <p role="status">{text("pngReady")}</p>}
    {(liveUnsupported || offlineUnsupported) && !error && <p role="alert">{text("unsupported")}</p>}
    {error && <p role="alert">{text(error)}</p>}
  </>;

  return <section className="replay-media" aria-label={text("capture")} data-video-status={status} data-video-frames={progress.frames}
    data-video-queue={progress.queue} data-video-bytes={progress.bytes}>
    <p id={id}>{text("settingsHelp")}</p>
    <fieldset disabled={active} aria-describedby={id}>
      <div className="replay-fields">
        <label>{text("resolution")}<select value={sizeIndex} onChange={e => setSize(Number(e.currentTarget.value))}>
          {videoSizes.map((item, i) => <option key={item.width} value={i}>{item.width} × {item.height} · {item.fps} fps</option>)}
        </select></label>
        <label>{text("bitrate")}<select value={bitrateIndex} onChange={e => setBitrate(Number(e.currentTarget.value))}>
          {videoBitrates.map((item, i) => <option key={item} value={i}>{new Intl.NumberFormat(locale).format(item / 1e6)} Mb/s</option>)}
        </select></label>
        {!exportSelection && <label>{text("format")}<select value={format} onChange={e => setFormat(e.currentTarget.value as VideoFormat)}>
          <option value="webm">WebM (VP8)</option><option value="mp4">MP4 (H.264)</option>
        </select></label>}
        {supportsLayout && <label>{text("layout")}<select value={all ? "all" : "selected"} onChange={e => setLayout(e.currentTarget.value === "all")}>
          <option value="selected">{text("selected")}</option><option value="all">{text("allViews")}</option>
        </select></label>}
      </div>
      <label><input type="checkbox" checked={overlay} onChange={e => setOverlay(e.currentTarget.checked)} /> {text("overlay")}</label>
    </fieldset>
    <p className="help">{estimate(videoLimits.seconds)} (15 s)</p>
    {offline && <p className="help">{clipPossible ? estimate(duration) + " · " + text("offlineHelp") :
      text(duration <= 0 ? "offlineEmpty" : "capacity")}</p>}
    {offline && format === "mp4" && <p className="help">{text("offlineWebm")}</p>}
    <div className="replay-buttons">
      <button type="button" disabled={!available || active || liveUnsupported || (!!exportSelection && !liveVideoAvailable(format))} onClick={() => void video("live")}>{text("videoLive")}</button>
      {offline && <button type="button" disabled={!available || !clipPossible || active || format !== "webm" || offlineUnsupported || (!!exportSelection && !offlineVideoAvailable())}
        onClick={() => void video("offline")}>{text("videoOffline")} · WebM</button>}
      <button type="button" disabled={!available || active} onClick={screenshot}>{text("png")}</button>
    </div>
    {exportSelection?.action && primary && createPortal(<button type="button" className="primary"
      disabled={!available || active || !possible} onClick={primary}>{product("exportAction")}</button>, exportSelection.action)}
    {exportSelection?.feedback && createPortal(progressControls, exportSelection.feedback)}
    {(!exportSelection?.feedback || exportSelection.mirrorFeedback) && progressControls}
  </section>;
}
