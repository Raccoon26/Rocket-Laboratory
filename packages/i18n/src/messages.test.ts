import { expect, it } from "vitest";
import { PROFILES, decimalFor } from "@rocket-laboratory/contracts/inputs";
import { locales, translate } from "./locale";
import type { Translation } from "./locale";
import { homeMessages } from "./foundation";
import { fieldNames, inputIssues, inputText, inputWords } from "./inputs";
import { experimentHints, experimentNames, fieldDefinitions, modelScopes } from "./experiments";
import { uiMessages, uiText } from "./ui";
import { vehicleMessages } from "./vehicle";
import { componentMessages } from "./components";
import { assemblyMessages } from "./assembly";
import { propulsionMessages } from "./propulsion";
import { propulsionLessonMessages } from "./propulsion-lessons";
import { scienceLinkMessages } from "./science-link";
import { vehicleViewMessages } from "./vehicle-view";
import { launchMessages } from "./launch";
import { spaceportMessages } from "./spaceport";
import { vehicleHistoryMessages } from "./vehicle-history";
import { cameraMessages } from "./camera";
import { analysisMessages } from "./analysis";
import { projectMessages } from "./project";
import { replayMessages } from "./replay";
import { offlineMessages } from "./offline";
import { scienceLibraryMessages } from "./science-library";
import { productMessages } from "./product";

it("supplies five nonempty variants and the same placeholders for every message", () => {
  const writingSystem = { en: /[a-z]/i, ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
    ko: /\p{Script=Hangul}/u, "zh-Hans": /\p{Script=Han}/u, "zh-Hant": /\p{Script=Han}/u };
  const sources: Record<string, Readonly<Record<string, Translation>>> = {
    homeMessages, inputWords, inputIssues, fieldNames, experimentNames, modelScopes, fieldDefinitions, experimentHints, uiMessages,
    vehicleMessages, componentMessages, assemblyMessages, propulsionMessages, propulsionLessonMessages, scienceLinkMessages,
    vehicleViewMessages, launchMessages, spaceportMessages, vehicleHistoryMessages, cameraMessages, analysisMessages, projectMessages,
    replayMessages, offlineMessages, scienceLibraryMessages, productMessages,
  };
  for (const [tableName, table] of Object.entries(sources)) {
    for (const [key, entries] of Object.entries(table)) {
      const label = tableName + "." + key;
      expect(entries, label).toHaveLength(locales.length);
      const tokens = (entry: string) => [...entry.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
      for (const locale of locales) {
        const entry = translate(locale, entries);
        expect(entry.trim(), label + "." + locale).not.toBe("");
        expect(entry, label + "." + locale).toMatch(writingSystem[locale]);
        expect(tokens(entry), label + "." + locale).toEqual(tokens(entries[0]));
      }
    }
  }
});

it("covers every known input profile and distinguishes the scientific quantities", () => {
  expect(Object.keys(experimentNames)).toEqual([...PROFILES]);
  expect(Object.keys(modelScopes)).toEqual([...PROFILES]);
  expect(Object.keys(experimentHints)).toEqual(PROFILES.slice(0, 6));
  for (const locale of locales) {
    const inputs = inputText(locale);
    for (const key of Object.keys(fieldNames)) expect(inputs.definition(key), key).toBeTruthy();
    expect(inputs.name("geometric-altitude")).not.toBe(inputs.name("geopotential-altitude"));
    expect(inputs.definition("geometric-altitude")).not.toBe(inputs.definition("geopotential-altitude"));
    expect(inputs.name("row-pressure")).not.toBe(inputs.name("row-density"));
    expect(uiText(locale)("speed")).not.toBe(uiText(locale)("velocityAxes"));
    expect(uiText(locale)("completed", { name: "A" })).toContain("A");
    expect(decimalFor(locale)).toBe(".");
  }
});
