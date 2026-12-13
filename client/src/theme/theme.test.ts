import { describe, expect, it } from "vitest";
import { isNocturnalHour, resolveAutoTheme } from "./index";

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
});
