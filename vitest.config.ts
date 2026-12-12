import { defineConfig } from "vitest/config";

const workers = Number(process.env.RL_TEST_WORKERS ?? "1");
if (!Number.isInteger(workers) || workers < 1 || workers > 8) {
  throw new Error("RL_TEST_WORKERS must be an integer between 1 and 8.");
}

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "apps/web/src/**/*.test.ts"],
    maxWorkers: workers,
    testTimeout: 5_000,
    retry: 0,
  },
});
