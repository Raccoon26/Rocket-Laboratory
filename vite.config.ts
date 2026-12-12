import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/web", import.meta.url)),
  base: "/",
  plugins: [{
    name: "rocket-site-shell",
    transformIndexHtml: {
      order: "pre",
      handler: html => html.replace("<body>", '<body>\n    <div id="site-shell"></div>\n    <script type="module" src="/src/site-shell.tsx"></script>'),
    },
  }],
  envPrefix: "RL_PUBLIC_",
  build: {
    rolldownOptions: {
      input: ["index.html", "cpu-check.html", "gpu-check.html", "input-check.html", "render-check.html", "vehicle-check.html", "launch-check.html", "science-library.html"]
        .map((page) => fileURLToPath(new URL("./apps/web/" + page, import.meta.url))),
    },
  },
});
