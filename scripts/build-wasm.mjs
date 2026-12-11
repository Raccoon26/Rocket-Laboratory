import { spawnSync } from "node:child_process";
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const target = new URL("target/", root);
const output = new URL("packages/sim-worker/src/generated/", root);
const triple = "wasm32-unknown-unknown";
await mkdir(output, { recursive: true });
for (const [name, feature] of [["foundation", null], ["engine", "engine"], ["kernel-simd", "simd"]]) {
  const result = spawnSync(
    "cargo",
    ["rustc", "--locked", "-p", "rocket-wasm", "--release", "--target", triple, "--target-dir", fileURLToPath(target),
      ...(feature ? ["--features", feature] : []), "--", "-C", "link-arg=--max-memory=16777216",
    ],
    { cwd: root, stdio: "inherit", timeout: 180_000 },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  await copyFile(new URL(triple + "/release/rocket_wasm.wasm", target), new URL(name + ".wasm", output));
}
