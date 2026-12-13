import { describe, expect, it } from "vitest";
import { applyThemeToDocument, isNocturnalHour, resolveAutoTheme } from "./index";

describe("timezone-based automatic theme", () => {
  it("switches to dark (Celestial Indigo) from 19:00 through 05:59 local time", () => {
    for (const h of [19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5]) {
      expect(isNocturnalHour(h), `hour ${h}`).toBe(true);
    }
  });

  it("uses light (Twilight Paper) from 06:00 through 18:59 local time", () => {
    for (const h of [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]) {
      expect(isNocturnalHour(h), `hour ${h}`).toBe(false);
    }
  });

  it("resolves theme mode from a Date instance", () => {
    const noon = new Date(2026, 5, 15, 12, 30, 0);
    const midnight = new Date(2026, 5, 15, 0, 30, 0);
    const dusk = new Date(2026, 5, 15, 19, 0, 0);
    const dawn = new Date(2026, 5, 15, 6, 0, 0);

    expect(resolveAutoTheme(noon)).toBe("light");
    expect(resolveAutoTheme(midnight)).toBe("dark");
    expect(resolveAutoTheme(dusk)).toBe("dark");
    expect(resolveAutoTheme(dawn)).toBe("light");
  });

  it("applies dark and light classes, dataset, and meta tags safely", () => {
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
      applyThemeToDocument("dark");
      expect(classes.has("dark")).toBe(true);
      expect(fakeRoot.dataset.theme).toBe("dark");
      expect(metaAttrs['meta[name="color-scheme"]']!.content).toBe("dark");
      expect(metaAttrs['meta[name="theme-color"]']!.content).toBe("#0E1426");

      applyThemeToDocument("light");
      expect(classes.has("dark")).toBe(false);
      expect(fakeRoot.dataset.theme).toBe("light");
      expect(metaAttrs['meta[name="color-scheme"]']!.content).toBe("light");
      expect(metaAttrs['meta[name="theme-color"]']!.content).toBe("#F5F0E6");
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
