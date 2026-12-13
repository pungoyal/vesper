import { describe, expect, it } from "vitest";
import { applyThemeToDocument, isNocturnalHour, resolveAutoTheme, THEMES } from "./index";

describe("timezone-based multi-theme system", () => {
  it("switches to Obsidian Ember (dark) from 19:00 through 05:59 local time", () => {
    for (const h of [19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5]) {
      expect(isNocturnalHour(h), `hour ${h}`).toBe(true);
    }
  });

  it("uses Twilight Paper (light) from 06:00 through 18:59 local time", () => {
    for (const h of [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) {
      expect(isNocturnalHour(h), `hour ${h}`).toBe(false);
    }
  });

  it("resolves theme id from a Date instance", () => {
    expect(resolveAutoTheme(new Date(2026, 5, 15, 12, 30, 0))).toBe("paper");
    expect(resolveAutoTheme(new Date(2026, 5, 15, 0, 30, 0))).toBe("obsidian");
    expect(resolveAutoTheme(new Date(2026, 5, 15, 19, 0, 0))).toBe("obsidian");
    expect(resolveAutoTheme(new Date(2026, 5, 15, 6, 0, 0))).toBe("paper");
  });

  it("applies all 4 themes cleanly to document root and meta tags", () => {
    const classes = new Set<string>();
    const metaAttrs: Record<string, Record<string, string>> = {
      'meta[name="color-scheme"]': {},
      'meta[name="theme-color"]': {},
    };
    const fakeRoot = {
      classList: {
        toggle: (name: string, force?: boolean) => {
          if (force) classes.add(name);
          else classes.delete(name);
        },
      },
      dataset: {} as Record<string, string>,
    };
    const prevDoc = globalThis.document;
    globalThis.document = {
      documentElement: fakeRoot,
      querySelector: (sel: string) =>
        metaAttrs[sel]
          ? {
              setAttribute: (k: string, v: string) => {
                metaAttrs[sel]![k] = v;
              },
            }
          : null,
    } as unknown as Document;

    try {
      for (const theme of THEMES) {
        applyThemeToDocument(theme.id);
        expect(classes.has("dark")).toBe(theme.isDark);
        expect(fakeRoot.dataset.theme).toBe(theme.id);
        expect(metaAttrs['meta[name="color-scheme"]']!.content).toBe(
          theme.isDark ? "dark" : "light",
        );
        expect(metaAttrs['meta[name="theme-color"]']!.content).toBe(theme.bgHex);
      }
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
