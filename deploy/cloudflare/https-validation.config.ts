import validation from "./cloudflare.config.ts";

// Local candidate. The upstream configuration keeps both public routes disabled.
export default {
  ...validation,
  worker: {
    ...validation.worker,
    entrypoint: "./https-gate.mjs",
    assets: { ...validation.worker.assets, runWorkerFirst: true },
    env: { ASSETS: { type: "assets" } },
    observability: { logs: { enabled: false, invocationLogs: false }, traces: { enabled: false }, redactQueryString: true },
  },
} as const;
