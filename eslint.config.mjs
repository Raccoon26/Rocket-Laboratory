import js from "@eslint/js";
import tseslint from "typescript-eslint";

const optionalModules = ["compute-gpu", "render-2d", "render-3d"];

export default [
  { ignores: ["**/dist/**", "**/target/**", "**/.tmp/**", "**/src/generated/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["packages/{contracts,sim-worker,i18n}/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: [{
          group: [
            "@rocket-laboratory/web", "@rocket-laboratory/web/**", "**/apps/web/**",
            ...optionalModules.flatMap((name) => ["@rocket-laboratory/" + name, "**/" + name + "/**"]),
          ],
          message: "The CPU foundation may only depend on lower-level contracts.",
        }],
      }],
    },
  },
  {
    files: ["**/*.mjs"],
    languageOptions: { globals: { Buffer: "readonly", console: "readonly", process: "readonly", URL: "readonly" } },
  },
];
