import { describe, expect, it } from "vitest";
import { en, type TranslationKey, type Translations } from "./en";
import { getLanguageMeta, inferLocale, LANGUAGES } from "./languages";

const PLACEHOLDER_RE = /\{(\w+)\}/g;

function extractPlaceholders(s: string): string[] {
  return [...s.matchAll(PLACEHOLDER_RE)].map((m) => m[1]!).sort();
}

describe("i18n (top 50 global languages)", () => {
  it("registers exactly 50 unique languages including 4 RTL locales", () => {
    expect(LANGUAGES).toHaveLength(50);
    const codes = new Set(LANGUAGES.map((l) => l.code));
    expect(codes.size).toBe(50);
    const rtl = LANGUAGES.filter((l) => l.dir === "rtl").map((l) => l.code);
    expect(rtl.sort()).toEqual(["ar", "fa", "he", "ur"]);
  });

  it("infers the best locale from browser navigator.languages with script & alias handling", () => {
    expect(inferLocale(["zh-TW", "en-US"])).toBe("zh-Hant");
    expect(inferLocale(["zh-HK"])).toBe("zh-Hant");
    expect(inferLocale(["zh-CN"])).toBe("zh-Hans");
    expect(inferLocale(["zh-Hans-SG"])).toBe("zh-Hans");
    expect(inferLocale(["hi-IN", "en-US"])).toBe("hi");
    expect(inferLocale(["ar-SA"])).toBe("ar");
    expect(inferLocale(["fil-PH"])).toBe("tl");
    expect(inferLocale(["no-NO"])).toBe("nb");
    expect(inferLocale(["iw-IL"])).toBe("he");
    expect(inferLocale(["xx-ZZ", "ja-JP"])).toBe("ja");
    expect(inferLocale(["xx-ZZ"])).toBe("en");
    expect(getLanguageMeta("ar").dir).toBe("rtl");
  });

  it("loads all 50 dictionaries with 100% key parity, non-empty values, and intact placeholders", async () => {
    const keys = Object.keys(en) as TranslationKey[];

    for (const lang of LANGUAGES) {
      const dict: Translations =
        lang.code === "en"
          ? en
          : ((await import(`./locales/${lang.code}.ts`)) as { default: Translations }).default;

      expect(Object.keys(dict).sort(), `${lang.code} keys`).toEqual([...keys].sort());

      let translatedDifferences = 0;
      for (const k of keys) {
        const val = dict[k];
        expect(typeof val, `${lang.code}.${k}`).toBe("string");
        expect(val.trim().length, `${lang.code}.${k} non-empty`).toBeGreaterThan(0);
        expect(extractPlaceholders(val), `${lang.code}.${k} placeholders`).toEqual(
          extractPlaceholders(en[k]),
        );
        if (val !== en[k]) translatedDifferences += 1;
      }

      if (lang.code !== "en") {
        // Every non-English locale must genuinely translate the UI (well over 80% of keys differ from English)
        expect(translatedDifferences, `${lang.code} translated key count`).toBeGreaterThan(
          Math.floor(keys.length * 0.8),
        );
      }
    }
  });
});
