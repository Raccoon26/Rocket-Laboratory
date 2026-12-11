import { spawnSync } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("target/", root);
const output = new URL("packages/sim-worker/src/generated/", root);
const triple = "wasm32-unknown-unknown";
const result = spawnSync(
  "cargo",
  ["build", "--locked", "-p", "rocket-wasm", "--release", "--target", triple, "--target-dir", fileURLToPath(target)],
  { cwd: root, stdio: "inherit", timeout: 180_000 },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

await mkdir(output, { recursive: true });
await copyFile(new URL(triple + "/release/rocket_wasm.wasm", target), new URL("foundation.wasm", output));
