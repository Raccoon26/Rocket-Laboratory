import { fileURLToPath } from "node:url";
import { build } from "vite";

for (const [name, base] of [["root", "/"], ["pages", "/Rocket-Laboratory/"]]) {
  await build({
    base,
    configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
    build: {
      outDir: fileURLToPath(new URL("../dist/" + name + "/", import.meta.url)),
      emptyOutDir: true,
    },
  });
}
