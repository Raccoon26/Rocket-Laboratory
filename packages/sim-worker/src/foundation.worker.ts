import { foundationFixture } from "@rocket-laboratory/contracts";
import type { FoundationReply } from "@rocket-laboratory/contracts";
import wasmUrl from "./generated/foundation.wasm?url&no-inline";

const port = self as unknown as DedicatedWorkerGlobalScope;

async function probe(): Promise<FoundationReply> {
  try {
    const response = await fetch(wasmUrl);
    if (!response.ok) return { status: "failed" };
    const { instance } = await WebAssembly.instantiateStreaming(response);
    const add = instance.exports.foundation_probe;
    if (typeof add !== "function") return { status: "failed" };
    const result: unknown = add(foundationFixture.left, foundationFixture.right);
    return typeof result === "number" ? { status: "ready", result } : { status: "failed" };
  } catch {
    return { status: "failed" };
  }
}

void probe().then((reply) => port.postMessage(reply));
