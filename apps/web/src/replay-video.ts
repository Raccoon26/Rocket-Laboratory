import { vp8Webm } from "./replay-webm";
import type { WebmFrame } from "./replay-webm";
import { holdOfflineActivity } from "./offline-activity";

export const videoLimits = {
  seconds: 15, frames: 450, queue: 3, chunk: 2 * 1024 * 1024, bytes: 24 * 1024 * 1024,
  chunks: 512, pixels: 1280 * 720, timeout: 6_000, sessionMs: 120_000,
} as const;
export const videoSizes = [{ width: 854, height: 480, fps: 24 }, { width: 1280, height: 720, fps: 30 }] as const;
export const videoBitrates = [800_000, 1_600_000, 3_000_000] as const;
export type VideoSize = typeof videoSizes[number];
export type VideoBitrate = typeof videoBitrates[number];
export type VideoKind = "live" | "offline";
export type VideoFormat = "webm" | "mp4";
export type VideoProgress = { seconds: number; bytes: number; frames?: number; queue?: number };
const vp8 = "video/webm;codecs=vp8";
const h264 = "video/mp4;codecs=avc1.42001f";
const typeFor = (format: VideoFormat) => format === "webm" ? vp8 : h264;
export const liveVideoAvailable = (format: VideoFormat) => typeof MediaRecorder !== "undefined" &&
  typeof HTMLCanvasElement.prototype.captureStream === "function" && MediaRecorder.isTypeSupported(typeFor(format));
export const offlineVideoAvailable = () => typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";

let current = false;
export function reserveVideo() {
  if (current) throw new Error("busy");
  current = true;
  const endActivity = holdOfflineActivity();
  let released = false;
  return () => { if (!released) { released = true; current = false; endActivity(); } };
}

export function canvasFor(size: Pick<VideoSize, "width" | "height">) {
  if (size.width * size.height > videoLimits.pixels) throw new Error("capacity");
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  return canvas;
}

export const emptyCanvas = (canvas: HTMLCanvasElement) => { canvas.width = canvas.height = 0; };

function waitFor<T>(signal: AbortSignal, register: (done: (result: T) => void, fail: (reason: Error) => void) => () => void) {
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const abort = () => finish(() => reject(signal.reason));
    const timeout = window.setTimeout(() => finish(() => reject(new Error("encode"))), videoLimits.timeout);
    let cleanup: (() => void) | undefined;
    let finished = false;
    const finish = (callback: () => void) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      cleanup?.();
      callback();
    };
    signal.addEventListener("abort", abort, { once: true });
    try {
      cleanup = register(value => finish(() => resolve(value)), error => finish(() => reject(error)));
      if (finished) cleanup();
    } catch (error) { finish(() => reject(error)); }
  });
}

function delay(signal: AbortSignal, ms = 0) {
  return waitFor<void>(signal, done => {
    const timer = window.setTimeout(done, ms);
    return () => window.clearTimeout(timer);
  });
}

export function offlineFrameCount(duration: number, fps: number) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > videoLimits.seconds || (fps !== 24 && fps !== 30))
    throw new Error("capacity");
  return Math.min(videoLimits.frames, Math.max(1, Math.ceil(duration * fps - 1e-9)));
}

async function hasContainer(blob: Blob, format: VideoFormat) {
  const bytes = new Uint8Array(await blob.slice(0, 8192).arrayBuffer());
  const tags = new TextDecoder().decode(bytes);
  if (format === "mp4") return tags.slice(4, 8) === "ftyp" && /avc1|avc3/.test(tags);
  return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3 &&
    tags.includes("webm") && tags.includes("V_VP8");
}

async function checkPlayback(blob: Blob, size: VideoSize, format: VideoFormat, signal: AbortSignal, duration?: number) {
  if (!await hasContainer(blob, format)) throw new Error("unsupported");
  const video = document.createElement("video");
  const url = URL.createObjectURL(blob);
  video.muted = true;
  video.playsInline = true;
  try {
    const times = await waitFor<readonly number[]>(signal, (done, fail) => {
      if (typeof video.requestVideoFrameCallback !== "function") { fail(new Error("unsupported")); return () => {}; }
      const decoded: number[] = [];
      let request = video.requestVideoFrameCallback(function frame(_now, metadata) {
        decoded.push(metadata.mediaTime);
        request = video.requestVideoFrameCallback(frame);
      });
      const failed = () => fail(new Error("unsupported"));
      const ended = () => done(decoded);
      video.addEventListener("error", failed);
      video.addEventListener("ended", ended);
      video.src = url;
      void video.play().catch(failed);
      return () => {
        video.cancelVideoFrameCallback(request);
        video.removeEventListener("ended", ended);
        video.removeEventListener("error", failed);
      };
    });
    const last = times.at(-1);
    if (video.videoWidth !== size.width || video.videoHeight !== size.height || times.length < 2 || times[0]! > 0.09 ||
      last === undefined || last <= times[0]! || !video.ended || video.currentTime <= 0 ||
      (duration !== undefined && (!Number.isFinite(video.duration) || Math.abs(video.duration - duration) > 0.06 ||
        last < duration - 0.12))) throw new Error("unsupported");
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function encodeOffline(canvas: HTMLCanvasElement, size: VideoSize, bitrate: VideoBitrate, duration: number,
  paint: (seconds: number, frame: number) => void, progress: (status: VideoProgress) => void, signal: AbortSignal) {
  const count = offlineFrameCount(duration, size.fps);
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") throw new Error("unsupported");
  const config: VideoEncoderConfig = { codec: "vp8", width: size.width, height: size.height, framerate: size.fps,
    bitrate, hardwareAcceleration: "prefer-software", latencyMode: "realtime" };
  const support = await waitFor<VideoEncoderSupport>(signal, (done, fail) => {
    void VideoEncoder.isConfigSupported(config).then(done, fail);
    return () => {};
  });
  if (!support.supported) throw new Error("unsupported");
  const frames: WebmFrame[] = [];
  let bytes = 0, failure: Error | undefined, maxQueue = 0;
  const encoder = new VideoEncoder({
    error: () => { failure = new Error("encode"); },
    output: chunk => {
      if (failure || signal.aborted) return;
      bytes += chunk.byteLength;
      if (bytes > videoLimits.bytes || chunk.byteLength > videoLimits.chunk || frames.length >= count) {
        failure = new Error("capacity"); return;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ bytes: data, timestamp: chunk.timestamp, key: chunk.type === "key" });
    },
  });
  const close = () => { if (encoder.state !== "closed") encoder.close(); };
  signal.addEventListener("abort", close, { once: true });
  const flush = () => waitFor<void>(signal, (done, fail) => {
    void encoder.flush().then(done, fail);
    return () => {};
  });
  const timestamp = (i: number) => Math.round(i / size.fps * 1e6);
  try {
    signal.throwIfAborted();
    encoder.configure(config);
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      paint(i / size.fps, i);
      if (canvas.width !== size.width || canvas.height !== size.height) throw new Error("canvas");
      const frame = new VideoFrame(canvas, { timestamp: timestamp(i), duration: timestamp(i + 1) - timestamp(i) });
      try { encoder.encode(frame, { keyFrame: i % size.fps === 0 }); }
      finally { frame.close(); }
      maxQueue = Math.max(maxQueue, encoder.encodeQueueSize);
      if (encoder.encodeQueueSize >= videoLimits.queue) await flush();
      if ((i + 1) % videoLimits.queue === 0) {
        progress({ seconds: (i + 1) / size.fps, bytes, frames: i + 1, queue: maxQueue });
        await delay(signal);
      }
    }
    await flush();
    if (failure) throw failure;
    if (frames.length !== count || frames.some((frame, i) => frame.timestamp !== timestamp(i))) throw new Error("encode");
    const blob = vp8Webm(frames, size.width, size.height, size.fps);
    if (blob.size > videoLimits.bytes) throw new Error("capacity");
    progress({ frames: count, seconds: count / size.fps, bytes: blob.size, queue: maxQueue });
    return blob;
  } finally {
    signal.removeEventListener("abort", close);
    close();
    frames.length = 0;
  }
}

export interface LiveControl { pause(): void; resume(): void; stop(): void }

export function recordLive(canvas: HTMLCanvasElement, size: VideoSize, bitrate: VideoBitrate, format: VideoFormat,
  paint: () => void, progress: (status: VideoProgress) => void, signal: AbortSignal, ready: (control: LiveControl) => void,
  seconds: number = videoLimits.seconds): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mimeType = typeFor(format);
    const maximumFrames = offlineFrameCount(seconds, size.fps);
    if (signal.aborted) { reject(signal.reason); return; }
    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function" || !MediaRecorder.isTypeSupported(mimeType)) {
      reject(new Error("unsupported")); return;
    }
    const chunks: Blob[] = [];
    let stream: MediaStream | undefined, recorder: MediaRecorder | undefined;
    let frame = 0, timer = 0, deadline = 0, sizeBytes = 0, since = performance.now(), elapsed = 0, nextPaint = since;
    let frames = 0, track: CanvasCaptureMediaStreamTrack | undefined;
    const interval = 1000 / size.fps;
    let settled = false, ending = false;
    const abort = () => finish(signal.reason);
    function finish(error?: unknown, blob?: Blob) {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(deadline);
      signal.removeEventListener("abort", abort);
      if (recorder) {
        recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
        if (recorder.state !== "inactive") {
          try { recorder.stop(); } catch { /* The tracks still need to be released. */ }
        }
      }
      stream?.getTracks().forEach(track => track.stop());
      chunks.length = 0;
      if (blob) resolve(blob);
      else reject(error ?? new Error("encode"));
    }
    const captureTime = (now: number) => elapsed + (recorder?.state === "recording" ? now - since : 0);
    const stop = () => {
      if (!recorder || ending || settled || recorder.state === "inactive") return;
      ending = true;
      elapsed = captureTime(performance.now());
      try {
        recorder.stop();
        timer = window.setTimeout(() => finish(new Error("encode")), videoLimits.timeout);
      } catch (error) { finish(error); }
    };
    function draw(now: number) {
      if (settled || ending) return;
      if (recorder?.state === "recording") {
        const time = captureTime(now);
        if (time >= seconds * 1000 || frames >= maximumFrames) { stop(); return; }
        if (now >= nextPaint - 1) {
          try { paint(); track?.requestFrame(); }
          catch (error) { finish(error); return; }
          nextPaint = Math.max(nextPaint + interval, now + interval / 2);
          progress({ seconds: time / 1000, bytes: sizeBytes, frames: ++frames });
        }
      }
      frame = requestAnimationFrame(draw);
    }
    try {
      paint();
      stream = canvas.captureStream(0);
      if (stream.getAudioTracks().length || stream.getVideoTracks().length !== 1) throw new Error("unsupported");
      track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
      if (typeof track.requestFrame !== "function") throw new Error("unsupported");
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
      recorder.ondataavailable = event => {
        if (!event.data.size || settled) return;
        sizeBytes += event.data.size;
        if (event.data.size > videoLimits.chunk || sizeBytes > videoLimits.bytes || chunks.length >= videoLimits.chunks) {
          finish(new Error("capacity")); return;
        }
        chunks.push(event.data);
      };
      recorder.onerror = () => finish(new Error("encode"));
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: format === "webm" ? "video/webm" : "video/mp4" });
        if (!ending || !blob.size) { finish(new Error("encode")); return; }
        progress({ seconds: elapsed / 1000, bytes: blob.size, frames });
        finish(undefined, blob);
      };
      signal.addEventListener("abort", abort, { once: true });
      recorder.start(250);
      since = performance.now();
      deadline = window.setTimeout(() => finish(new Error("capacity")), videoLimits.sessionMs);
      frame = requestAnimationFrame(draw);
      ready({
        pause() {
          if (recorder?.state !== "recording" || ending) return;
          elapsed = captureTime(performance.now()); recorder.pause();
        },
        resume() {
          if (recorder?.state !== "paused" || ending) return;
          since = performance.now(); nextPaint = since; recorder.resume();
        },
        stop,
      });
    } catch (error) { finish(error); }
  });
}

export async function probeVideo(kind: VideoKind, size: VideoSize, bitrate: VideoBitrate, format: VideoFormat, signal: AbortSignal) {
  if (kind === "offline" && format !== "webm") throw new Error("unsupported");
  const canvas = canvasFor(size);
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    let frame = 0;
    const paint = () => { ctx.fillStyle = frame++ % 2 ? "#224488" : "#eabb80"; ctx.fillRect(0, 0, size.width, size.height); };
    const duration = 0.5;
    const blob = kind === "offline"
      ? await encodeOffline(canvas, size, bitrate, duration, paint, () => {}, signal)
      : await recordLive(canvas, size, bitrate, format, paint, () => {}, signal, () => {}, duration);
    emptyCanvas(canvas);
    await checkPlayback(blob, size, format, signal, kind === "offline" ? duration : undefined);
  } finally { emptyCanvas(canvas); }
}

export async function validatedVideo(blob: Blob, format: VideoFormat) {
  if (!await hasContainer(blob, format)) throw new Error("encode");
  return blob;
}
