import { fileURLToPath } from "node:url";
import { build } from "vite";
import { addOfflineRelease } from "./offline-release.mjs";

for (const [name, base] of [["root", "/"], ["pages", "/Rocket-Laboratory/"]]) {
  const outDir = fileURLToPath(new URL("../dist/" + name + "/", import.meta.url));
  await build({
    base,
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    build: {
      outDir,
      emptyOutDir: true,
    },
  });
  await addOfflineRelease(outDir, base);
}
