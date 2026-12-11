import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/web", import.meta.url)),
  base: "/",
  envPrefix: "RL_PUBLIC_",
  build: {
    rolldownOptions: {
      input: ["index.html", "cpu-check.html", "gpu-check.html", "input-check.html", "render-check.html", "vehicle-check.html", "launch-check.html"]
        .map((page) => fileURLToPath(new URL("./apps/web/" + page, import.meta.url))),
    },
  },
});
