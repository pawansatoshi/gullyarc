import { describe, expect, it } from "vitest";
import { en } from "./en";
import { hi } from "./hi";
import { hinglish } from "./hinglish";
import { CRITICAL_KEYS, LANGUAGES, translate } from "./index";

describe("i18n", () => {
  it("has no translation keys that are missing from English", () => {
    for (const k of Object.keys(hi)) expect(k in en).toBe(true);
    for (const k of Object.keys(hinglish)) expect(k in en).toBe(true);
  });
  it("Hindi and Hinglish carry every critical financial and safety string", () => {
    for (const k of CRITICAL_KEYS) {
      expect(hi[k], `hi missing ${k}`).toBeTruthy();
      expect(hinglish[k], `hinglish missing ${k}`).toBeTruthy();
    }
  });
  it("falls back to English for untranslated keys", () => {
    expect(translate("hi", "app.name")).toBe("GullyArc");
  });
  it("lists 35+ target languages and marks only translated ones ready", () => {
    expect(LANGUAGES.length).toBeGreaterThanOrEqual(35);
    expect(LANGUAGES.filter((l) => l.status === "ready").map((l) => l.code)).toEqual(["en", "hi", "hinglish"]);
  });
});
