import { CPU_VERSION, cpuCommand, cpuFault } from "@rocket-laboratory/contracts/cpu";
import type { CpuCommand, CpuFault, CpuResponse, CpuState, ResponseBody, Snapshot, TerminalState } from "@rocket-laboratory/contracts/cpu";
import { WasmCpu } from "./wasm-cpu";

const port = self as unknown as DedicatedWorkerGlobalScope;
let state: CpuState = "UNINITIALIZED";
let runId = "";
let requestSeq = 0;
let responseSeq = 0;
let activeCommand = "";
let wasm: WasmCpu | null = null;
let last: Snapshot | null = null;
let observe = false;
let timer: number | undefined;
let init: AbortController | null = null;

function send(commandId: string, body: ResponseBody, transfer: Transferable[] = []): void {
  const message: CpuResponse = { protocolVersion: CPU_VERSION, runId, commandId, seq: ++responseSeq, body };
  port.postMessage(message, transfer);
}

function ack(id: string): void {
  send(id, { kind: "ack", state, capabilities: state === "READY" ? wasm?.capabilities ?? null : null });
}

function reject(id: string, error: CpuFault): void {
  send(id, { kind: "rejected", error });
}

function stop(): void {
  port.clearTimeout(timer);
  timer = undefined;
}

function settle(next: TerminalState, error: CpuFault | null = null): void {
  stop();
  state = next;
  if (activeCommand) {
    send(activeCommand, { kind: "report", result: { state: next, last, error, forced: false } });
    activeCommand = "";
    observe = false;
  }
}

function sample(): void {
  if (!wasm) throw new Error("Missing CPU core.");
  const reading = wasm.read(runId);
  last = reading.last;
  switch (reading.status) {
    case 0:
      if (observe && activeCommand && last) send(activeCommand, { kind: "snapshot", state: "RUNNING", last });
      return;
    case 1:
    case 4: settle("COMPLETED"); return;
    case 2: settle("CANCELLED"); return;
    case 3: settle("FAILED", wasm.error()); return;
    default: throw new Error("Unsupported WASM status.");
  }
}

function schedule(): void {
  if (state !== "RUNNING" || timer !== undefined) return;
  timer = port.setTimeout(() => {
    timer = undefined;
    if (state !== "RUNNING") return;
    try {
      wasm?.advance();
      sample();
      schedule();
    } catch {
      settle("FAILED", cpuFault("WasmExecution", "NUMERIC_ERROR", "wasm"));
    }
  }, 0);
}

async function initialize(message: CpuCommand, simd: boolean): Promise<void> {
  runId = message.runId;
  state = "INITIALIZING";
  const controller = new AbortController();
  init = controller;
  try {
    const runtime = await WasmCpu.create(simd, controller.signal);
    if (controller.signal.aborted) { runtime.dispose(); return; }
    wasm = runtime;
    state = "READY";
    ack(message.commandId);
  } catch {
    if (!controller.signal.aborted) {
      state = "FAILED";
      reject(message.commandId, cpuFault("WasmUnavailable", "INVALID_PAYLOAD", "wasm"));
    }
  } finally {
    init = null;
  }
}

port.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
  const message = cpuCommand(data);
  // Malformed and foreign envelopes have no trusted reply address.
  if (!message || (runId && runId !== message.runId)) return;
  const { body, commandId, seq } = message;
  if (!runId && (body.kind !== "init" || seq !== 1)) return;
  if (seq !== requestSeq + 1) {
    reject(commandId, cpuFault("CommandSequence", "INVALID_SEQUENCE", "seq"));
    return;
  }
  requestSeq = seq;
  try {
    if (body.kind === "init" && state === "UNINITIALIZED") {
      void initialize(message, body.simd);
    } else if (body.kind === "close") {
      stop();
      init?.abort();
      wasm?.dispose();
      wasm = null;
      last = null;
      state = "DISPOSED";
      ack(commandId);
      port.close();
    } else if (body.kind === "run" && wasm && state === "READY") {
      if (!wasm.start(body.config)) { reject(commandId, wasm.error()); return; }
      activeCommand = commandId;
      observe = body.observe === true;
      state = "RUNNING";
      ack(commandId);
      sample();
      schedule();
    } else if (body.kind === "pause" && state === "RUNNING") {
      stop();
      state = "PAUSED";
      ack(commandId);
    } else if (body.kind === "resume" && state === "PAUSED") {
      state = "RUNNING";
      ack(commandId);
      schedule();
    } else if (body.kind === "cancel" && wasm && (state === "RUNNING" || state === "PAUSED")) {
      wasm.cancel();
      sample();
      ack(commandId);
    } else if (body.kind === "poll" || body.kind === "checkpoint") {
      send(commandId, { kind: "snapshot", state, last });
    } else if (body.kind === "environment" && wasm && state === "READY") {
      const result = wasm.queryEnvironment(body.query);
      if (!result.ok) { reject(commandId, result.error); return; }
      const { value, computeMs, wireBytes, memoryBytes } = result;
      send(commandId, { kind: "environment", value, computeMs, wireBytes, memoryBytes });
    } else if (body.kind === "input" && wasm && state === "READY") {
      const result = wasm.queryInputs(body.query);
      if (!result.ok) { reject(commandId, result.error); return; }
      const { value, computeMs, wireBytes, memoryBytes } = result;
      send(commandId, { kind: "input", value, computeMs, wireBytes, memoryBytes });
    } else if (body.kind === "batch" && wasm && state === "READY") {
      const result = wasm.batch(body.input, body.mode);
      if (!result) { reject(commandId, cpuFault("InvalidBatch", "INVALID_RANGE", "input")); return; }
      send(commandId, { kind: "batch", ...result }, [result.output]);
    } else {
      reject(commandId, cpuFault("InvalidTransition", "INVALID_PAYLOAD", "state"));
    }
  } catch {
    const error = cpuFault("WasmExecution", "NUMERIC_ERROR", "wasm");
    if (activeCommand === commandId) settle("FAILED", error);
    else {
      if (activeCommand) settle("FAILED", error);
      reject(commandId, error);
    }
  }
});
