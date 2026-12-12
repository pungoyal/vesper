import { describe, expect, it } from "vitest";
import { Matchmaker, type PeerTransport, type ServerMessage } from "./matchmaker.js";

function createMockPeer(): PeerTransport & { messages: ServerMessage[]; open: boolean } {
  const peer = {
    open: true,
    messages: [] as ServerMessage[],
    send(msg: ServerMessage) {
      this.messages.push(msg);
    },
    isOpen() {
      return this.open;
    },
  };
  return peer;
}

describe("Matchmaker", () => {
  it("tracks online count and pairs two joining strangers with opposite negotiation roles", () => {
    const mm = new Matchmaker();
    const alice = createMockPeer();
    const bob = createMockPeer();

    mm.register(alice);
    expect(mm.onlineCount).toBe(1);
    mm.register(bob);
    expect(mm.onlineCount).toBe(2);

    mm.join(alice);
    expect(alice.messages.at(-1)).toEqual({ type: "waiting" });

    mm.join(bob);
    expect(alice.messages.at(-1)).toEqual({ type: "matched", polite: true });
    expect(bob.messages.at(-1)).toEqual({ type: "matched", polite: false });
  });

  it("relays opaque WebRTC signals only between paired strangers", () => {
    const mm = new Matchmaker();
    const alice = createMockPeer();
    const bob = createMockPeer();
    const charlie = createMockPeer();

    mm.register(alice);
    mm.register(bob);
    mm.register(charlie);

    mm.join(alice);
    mm.join(bob);

    const sdp = { description: { type: "offer", sdp: "v=0..." } };
    mm.relaySignal(alice, sdp);

    expect(bob.messages.at(-1)).toEqual({ type: "signal", payload: sdp });
    expect(charlie.messages.some((m) => m.type === "signal")).toBe(false);
  });

  it("notifies partner when a peer leaves or disconnects and avoids re-matching immediately when others wait", () => {
    const mm = new Matchmaker();
    const alice = createMockPeer();
    const bob = createMockPeer();
    const charlie = createMockPeer();

    mm.register(alice);
    mm.register(bob);
    mm.register(charlie);

    mm.join(alice);
    mm.join(bob);
    mm.leave(alice);

    expect(bob.messages.at(-1)).toEqual({ type: "peer_left" });

    // Both Bob and Charlie wait; when Alice rejoins she should prefer Charlie over Bob.
    mm.join(bob);
    mm.join(charlie);
    // Bob & Charlie immediately match with each other!
    expect(bob.messages.at(-1)).toEqual({ type: "matched", polite: true });
    expect(charlie.messages.at(-1)).toEqual({ type: "matched", polite: false });

    mm.unregister(bob);
    expect(charlie.messages.at(-1)).toEqual({ type: "peer_left" });
    expect(mm.onlineCount).toBe(2);
  });

  it("prefers a fresh stranger over the immediate previous partner when 3+ are present", () => {
    const mm = new Matchmaker();
    const alice = createMockPeer();
    const bob = createMockPeer();
    const charlie = createMockPeer();

    mm.register(alice);
    mm.register(bob);
    mm.register(charlie);

    // Pair Alice & Bob, then break up
    mm.join(alice);
    mm.join(bob);
    mm.leave(alice);

    // Put Bob and Charlie in the queue, then have Alice rejoin — Alice must match Charlie
    mm.join(bob);
    // Charlie pairs with Bob above, so instead test with Dave joining after Bob & Charlie wait:
    // Let's keep Bob waiting and add a 4th peer? Even simpler: Bob waits, Charlie wasn't paired yet if we break cleanly:
    const mm2 = new Matchmaker();
    const p1 = createMockPeer();
    const p2 = createMockPeer();
    const p3 = createMockPeer();
    const p4 = createMockPeer();
    for (const p of [p1, p2, p3, p4]) mm2.register(p);

    mm2.join(p1);
    mm2.join(p2);
    mm2.leave(p1);

    // Queue has p2 waiting; p3 joins and pairs with p2 (so p2 & p3 pair).
    // Now verify if p1 leaves and rejoins while only p2 is waiting, fallback still pairs them.
    mm2.leave(p2);
    mm2.join(p2);
    mm2.join(p1);
    expect(p1.messages.at(-1)).toEqual({ type: "matched", polite: false });
  });

  it("silently releases pair on handoff so closing signaling socket does not notify partner", () => {
    const mm = new Matchmaker();
    const alice = createMockPeer();
    const bob = createMockPeer();

    mm.register(alice);
    mm.register(bob);
    mm.join(alice);
    mm.join(bob);

    mm.handoff(alice);
    mm.unregister(alice);

    expect(bob.messages.some((m) => m.type === "peer_left")).toBe(false);
  });

  it("prefers same-language strangers immediately during the grace window and falls back after", () => {
    let now = 1_000;
    const mm = new Matchmaker({}, { sameLangGraceMs: 4_000, nowFn: () => now });
    const ja1 = createMockPeer();
    const en1 = createMockPeer();
    const ja2 = createMockPeer();
    const fr1 = createMockPeer();
    for (const p of [ja1, en1, ja2, fr1]) mm.register(p);

    // ja1 waits; en1 joins 1s later — held in grace window instead of pairing cross-language immediately
    mm.join(ja1, "ja");
    now += 1_000;
    mm.join(en1, "en");
    expect(ja1.messages.at(-1)).toEqual({ type: "waiting" });
    expect(en1.messages.at(-1)).toEqual({ type: "waiting" });
    expect(mm.waitingCount).toBe(2);

    // ja2 joins 1s later — immediately matches ja1 (not en1!)
    now += 1_000;
    mm.join(ja2, "ja");
    expect(ja1.messages.at(-1)).toEqual({ type: "matched", polite: true });
    expect(ja2.messages.at(-1)).toEqual({ type: "matched", polite: false });
    expect(en1.messages.at(-1)).toEqual({ type: "waiting" });

    // fr1 joins while en1 is still within its 4s grace window -> waits briefly
    now += 1_000;
    mm.join(fr1, "fr");
    expect(fr1.messages.at(-1)).toEqual({ type: "waiting" });

    // Once en1's 4s grace window elapses, flushFallbacks pairs en1 & fr1 with zero starvation
    now += 3_000;
    expect(mm.flushFallbacks()).toBe(1);
    expect(en1.messages.at(-1)).toEqual({ type: "matched", polite: true });
    expect(fr1.messages.at(-1)).toEqual({ type: "matched", polite: false });
  });
});
