import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  root: fileURLToPath(new URL("./apps/web", import.meta.url)),
  base: "/",
  envPrefix: "RL_PUBLIC_",
});
