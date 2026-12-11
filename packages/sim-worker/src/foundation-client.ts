import { matchesFoundationFixture } from "@rocket-laboratory/contracts";

export function probeFoundation(): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./foundation.worker.ts", import.meta.url), { type: "module" });

    function finish(error?: Error) {
      clearTimeout(timeout);
      worker.terminate();
      if (error) reject(error);
      else resolve();
    }

    const timeout = setTimeout(() => finish(new Error("The Worker probe timed out.")), 8_000);
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      finish(matchesFoundationFixture(data) ? undefined : new Error("The Worker returned an invalid result."));
    };
    worker.onerror = () => finish(new Error("The Worker could not run."));
    worker.onmessageerror = () => finish(new Error("The Worker response could not be read."));
  });
}
