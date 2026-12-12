import { describe, expect, it } from "vitest";
import { MetricsStore } from "./metrics.js";

describe("MetricsStore", () => {
  it("tracks rolling 60-minute aggregate counters and peaks with zero PII", () => {
    let fakeNow = 1_700_000_040_000;
    const store = new MetricsStore(() => fakeNow);

    store.recordMatch();
    store.recordMatch();
    store.recordHandoff();
    store.recordHandshakeAbort();
    store.recordRateLimited();
    store.recordCapacityRejected();
    store.observeGauges(12, 3);
    store.observeGauges(8, 1);

    const snap1 = store.snapshot({
      activeWs: 8,
      waitingNow: 1,
      handshakingPairs: 2,
      notesInVault: 0,
      maxConnections: 25_000,
      turnConfigured: false,
      revision: "test-sha",
    });

    expect(snap1.buckets).toHaveLength(60);
    const latest = snap1.buckets.at(-1)!;
    expect(latest.matches).toBe(2);
    expect(latest.handoffs).toBe(1);
    expect(latest.handshakeAborts).toBe(1);
    expect(latest.rateLimited).toBe(1);
    expect(latest.capacityRejected).toBe(1);
    expect(latest.peakWs).toBe(12);
    expect(latest.peakWaiting).toBe(3);
    expect(snap1.totals).toEqual({
      matches: 2,
      handoffs: 1,
      handshakeAborts: 1,
      rateLimited: 1,
      capacityRejected: 1,
      notesDropped: 0,
      notesRead: 0,
    });

    // Advance 65 minutes: old bucket must be pruned from rolling 60-minute series, totals retained
    fakeNow += 65 * 60_000;
    const snap2 = store.snapshot({
      activeWs: 0,
      waitingNow: 0,
      handshakingPairs: 0,
      notesInVault: 0,
      maxConnections: 25_000,
      turnConfigured: true,
      revision: "test-sha",
    });

    expect(snap2.buckets).toHaveLength(60);
    expect(snap2.buckets.reduce((sum, b) => sum + b.matches, 0)).toBe(0);
    expect(snap2.totals.matches).toBe(2);
    expect(snap2.turnConfigured).toBe(true);
  });
});
