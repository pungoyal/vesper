import { describe, expect, it } from "vitest";
import {
  buildLocalAtmosphere,
  formatAtmosphere,
  resolveCoarseRegion,
  sanitizeAtmosphere,
} from "./atmosphere.js";

describe("atmosphere", () => {
  it("maps IANA timezones to coarse countries/continents and omits UTC", () => {
    expect(resolveCoarseRegion("Asia/Kolkata")).toBe("India");
    expect(resolveCoarseRegion("Europe/Berlin")).toBe("Germany");
    expect(resolveCoarseRegion("Europe/Reykjavik")).toBe("Europe");
    expect(resolveCoarseRegion("UTC")).toBeNull();
    expect(resolveCoarseRegion("Etc/UTC")).toBeNull();
  });

  it("rounds local time to 15-minute buckets and formats cleanly", () => {
    const sample = new Date(2026, 11, 12, 2, 19, 44);
    const atmo = buildLocalAtmosphere(sample, "Europe/London");
    expect(atmo).toEqual({
      region: "United Kingdom",
      localTime: "~02:15",
      vibe: "Late night",
    });
    expect(formatAtmosphere(atmo)).toBe("United Kingdom · Late night (~02:15)");
  });

  it("rejects malformed or hostile peer atmosphere payloads", () => {
    expect(
      sanitizeAtmosphere({ region: "<script>", localTime: "~02:15", vibe: "Late night" }),
    ).toEqual({ region: null, localTime: "~02:15", vibe: "Late night" });
    expect(
      sanitizeAtmosphere({ region: "India", localTime: "evil", vibe: "Late night" }),
    ).toBeNull();
    expect(sanitizeAtmosphere({ region: "India", localTime: "~02:15", vibe: "Hacked" })).toBeNull();
  });
});
