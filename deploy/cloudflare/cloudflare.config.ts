import { createHash } from "node:crypto";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const allowedAccount = "413f2704fb667cecf026cd00c4c4d14b7b5db6361f350b945f4a0f10eccd2b13";

if (!accountId || !/^[a-f0-9]{32}$/.test(accountId) ||
    createHash("sha256").update(accountId).digest("hex") !== allowedAccount) {
  throw new Error("The dedicated Rocket-Laboratory Cloudflare account is required.");
}

export default {
  accountId,
  worker: {
    name: "rocket-laboratory-validation",
    compatibilityDate: "2026-12-13",
    assets: { htmlHandling: "none", notFoundHandling: "none" },
    workersDev: false,
    previewUrls: false,
  },
} as const;
