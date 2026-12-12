import { expect, it } from "vitest";
import { experimentCatalog } from "@rocket-laboratory/contracts/experiment-catalog";
import { locales } from "@rocket-laboratory/i18n/locale";
import { scienceRegistry, searchModels, exampleUrl } from "./science-registry";
import { projectFromAddress } from "./local-address";
import { canSwitchOfflineVersion, holdOfflineActivity } from "./offline-activity";

it("publishes the authoritative field and model statuses without adding runnable candidates", () => {
  expect(scienceRegistry.candidates).toHaveLength(26);
  expect(scienceRegistry.candidates.every(model => model.status === "UNVERIFIED" && !model.evidence)).toBe(true);
  expect(scienceRegistry.implementations).toHaveLength(7);
  expect(scienceRegistry.implementations.every(model => model.status === "LIMITED" && model.version === 1)).toBe(true);
  for (const catalog of Object.values(experimentCatalog)) {
    const item = scienceRegistry.implementations.find(model => model.id === catalog.modelId);
    expect(item?.evidence?.profiles).toContain(catalog.profile);
    expect(exampleUrl(catalog.profile)).toBe("./render-check.html#experiment=" + catalog.profile);
  }
});

it("finds canonical identifiers, model units and status without depending on display language", () => {
  for (const locale of locales) {
    expect(searchModels(locale, "ＰＭ－１６", "", "", false).some(item => item.id === "PM-16")).toBe(true);
    expect(searchModels(locale, "Pa", "PM-16", "LIMITED", true).map(item => item.id)).toEqual(["environment.ussa1976-lower"]);
    expect(searchModels(locale, "", "PM-14", "UNVERIFIED", true)).toEqual([]);
  }
});

it("reads old project addresses, giving a local fragment priority when both are present", () => {
  expect(projectFromAddress(new URL("https://example.test/Rocket-Laboratory/vehicle-check.html?project=legacy"))).toBe("legacy");
  expect(projectFromAddress(new URL("https://example.test/#spaceport&project=local"))).toBe("local");
  expect(projectFromAddress(new URL("https://example.test/?project=legacy#project=local"))).toBe("local");
});

it("holds update activation until all guarded work in a page has released it", () => {
  const writer = holdOfflineActivity(), recorder = holdOfflineActivity();
  expect(canSwitchOfflineVersion()).toBe(false);
  recorder();
  recorder();
  expect(canSwitchOfflineVersion()).toBe(false);
  writer();
  expect(canSwitchOfflineVersion()).toBe(true);
});
