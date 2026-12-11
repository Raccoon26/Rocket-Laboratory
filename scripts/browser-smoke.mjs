import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const root = await realpath(new URL("../", import.meta.url));
const temporary = join(root, ".tmp");
const require = createRequire(import.meta.url);
await mkdir(temporary, { recursive: true });
if (await realpath(temporary) !== temporary) throw new Error("The repository .tmp path must be a local directory.");
const output = await mkdtemp(join(temporary, "rl-browser-"));
try {
  const result = spawnSync(process.execPath, [
    require.resolve("@playwright/test/cli"), "test", "--output", output, ...process.argv.slice(2),
  ], { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(output, { recursive: true, force: true });
}
