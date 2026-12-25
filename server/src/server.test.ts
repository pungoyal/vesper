import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { createVesperServer } from "./index.js";

function waitForMessage(ws: WebSocket, predicate: (msg: Record<string, unknown>) => boolean) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for WS message")), 3000);
    const handler = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off("message", handler);
        resolve(msg);
      }
    };
    ws.on("message", handler);
  });
}

describe("Vesper HTTP & WebSocket Server", () => {
  let cleanup: (() => Promise<void>) | null = null;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
  });

  it("serves health, hardened security headers, and pairs two live WebSocket strangers", async () => {
    const { server, wss } = createVesperServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const sockets: WebSocket[] = [];
    cleanup = async () => {
      for (const s of sockets) s.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    };

    // Verify /health and privacy/security headers
    const healthRes = await fetch(`${baseUrl}/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("referrer-policy")).toBe("no-referrer");
    expect(healthRes.headers.get("cross-origin-opener-policy")).toBe("same-origin");
    expect(healthRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(healthRes.headers.get("content-security-policy")).toContain("font-src 'self'");
    expect(healthRes.headers.get("permissions-policy")).toContain("camera=()");
    expect(healthRes.headers.get("permissions-policy")).toContain("microphone=()");
    expect(await healthRes.json()).toEqual({ ok: true, revision: process.env.BUILD_SHA ?? "dev" });

    // Verify /ice returns STUN servers
    const iceRes = await fetch(`${baseUrl}/ice`);
    expect(iceRes.status).toBe(200);
    const iceJson = (await iceRes.json()) as { iceServers: Array<{ urls: string }> };
    expect(iceJson.iceServers.length).toBeGreaterThanOrEqual(1);

    // Verify /stats returns short-cached pool count + notesWaiting flag
    const statsRes = await fetch(`${baseUrl}/stats`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.headers.get("cache-control")).toBe("public, max-age=5");
    expect(await statsRes.json()).toEqual({ matching: 0, notesWaiting: false });

    // Verify invalid HTTP methods return 405
    const badMethod = await fetch(`${baseUrl}/health`, { method: "POST" });
    expect(badMethod.status).toBe(405);

    // Verify built client HTML is served with no-store and hashed assets are immutable
    const pageRes = await fetch(`${baseUrl}/`);
    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("cache-control")).toBe("no-store");
    const html = await pageRes.text();
    expect(html).toContain("vesper");

    const assetMatch = html.match(/\/assets\/[^"']+\.js/);
    if (assetMatch) {
      const assetRes = await fetch(`${baseUrl}${assetMatch[0]}`);
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    }

    // Connect two live WebSocket peers and verify matching + opaque signaling + peer_left
    const alice = new WebSocket(wsUrl);
    const bob = new WebSocket(wsUrl);
    sockets.push(alice, bob);

    await Promise.all([
      new Promise<void>((resolve) => alice.once("open", () => resolve())),
      new Promise<void>((resolve) => bob.once("open", () => resolve())),
    ]);

    const aliceWaitP = waitForMessage(alice, (m) => m.type === "waiting");
    alice.send(JSON.stringify({ type: "join" }));
    await aliceWaitP;

    const aliceMatchP = waitForMessage(alice, (m) => m.type === "matched");
    const bobMatchP = waitForMessage(bob, (m) => m.type === "matched");
    bob.send(JSON.stringify({ type: "join" }));

    const [aliceMatch, bobMatch] = await Promise.all([aliceMatchP, bobMatchP]);
    expect(aliceMatch).toEqual({ type: "matched", polite: true });
    expect(bobMatch).toEqual({ type: "matched", polite: false });

    // Opaque SDP relay from Bob -> Alice
    const relayP = waitForMessage(alice, (m) => m.type === "signal");
    bob.send(
      JSON.stringify({ type: "signal", payload: { description: { type: "offer", sdp: "v=0" } } }),
    );
    expect(await relayP).toEqual({
      type: "signal",
      payload: { description: { type: "offer", sdp: "v=0" } },
    });

    // Admin endpoints fail closed (404) when ADMIN_TOKEN is unset
    const disabledAdmin = await fetch(`${baseUrl}/api/admin/metrics`);
    expect(disabledAdmin.status).toBe(404);
    const disabledAdminPage = await fetch(`${baseUrl}/admin`);
    expect(disabledAdminPage.status).toBe(404);

    // Leaving notifies partner
    const leftP = waitForMessage(bob, (m) => m.type === "peer_left");
    alice.close();
    expect(await leftP).toEqual({ type: "peer_left" });
  });

  it("serves short-lived TURN credentials from /ice and rate-limits minting them", async () => {
    const { server, wss } = createVesperServer({
      turn: { urls: ["turn:turn.example.com:3478?transport=udp"], secret: "s".repeat(32) },
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    cleanup = async () => {
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    };

    const res = await fetch(`${baseUrl}/ice`);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const { iceServers } = (await res.json()) as {
      iceServers: Array<{ urls: string | string[]; username?: string }>;
    };
    const relay = iceServers.at(-1);
    expect(relay?.urls).toEqual(["turn:turn.example.com:3478?transport=udp"]);
    expect(Number(relay?.username?.split(":")[0])).toBeGreaterThan(Date.now() / 1000);

    const statuses = await Promise.all(
      Array.from({ length: 200 }, async () => {
        const r = await fetch(`${baseUrl}/ice`);
        await r.arrayBuffer();
        return r.status;
      }),
    );
    expect(statuses).toContain(200);
    expect(statuses).toContain(429);
  });

  it("gates /api/admin/metrics with constant-time Bearer auth, tracks matches/handoffs, and rate-limits failures", async () => {
    const token = "super-secret-admin-token-0123456789";
    const { server, wss } = createVesperServer({ adminToken: token });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const sockets: WebSocket[] = [];
    cleanup = async () => {
      for (const s of sockets) s.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    };

    // Missing or wrong token -> 401
    const unauth = await fetch(`${baseUrl}/api/admin/metrics`);
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get("x-robots-tag")).toBe("noindex, nofollow");

    // Pair two peers and complete handoff
    const alice = new WebSocket(wsUrl);
    const bob = new WebSocket(wsUrl);
    sockets.push(alice, bob);
    await Promise.all([
      new Promise<void>((resolve) => alice.once("open", () => resolve())),
      new Promise<void>((resolve) => bob.once("open", () => resolve())),
    ]);

    const waitP = waitForMessage(alice, (m) => m.type === "waiting");
    alice.send(JSON.stringify({ type: "join" }));
    await waitP;

    const matchP = Promise.all([
      waitForMessage(alice, (m) => m.type === "matched"),
      waitForMessage(bob, (m) => m.type === "matched"),
    ]);
    bob.send(JSON.stringify({ type: "join" }));
    await matchP;

    // Both peers send handoff — must count exactly 1 handoff (no double-count)
    alice.send(JSON.stringify({ type: "handoff" }));
    bob.send(JSON.stringify({ type: "handoff" }));
    await new Promise((r) => setTimeout(r, 40));

    const okRes = await fetch(`${baseUrl}/api/admin/metrics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    const snap = (await okRes.json()) as {
      totals: { matches: number; handoffs: number; handshakeAborts: number };
      buckets: unknown[];
    };
    expect(snap.totals.matches).toBe(1);
    expect(snap.totals.handoffs).toBe(1);
    expect(snap.totals.handshakeAborts).toBe(0);
    expect(snap.buckets).toHaveLength(60);

    // Exhaust failed auth budget (1 already spent above, 9 more -> 401, 11th -> 429)
    for (let i = 0; i < 9; i++) {
      const r = await fetch(`${baseUrl}/api/admin/metrics`, {
        headers: { Authorization: "Bearer wrong-token" },
      });
      expect(r.status).toBe(401);
    }
    const locked = await fetch(`${baseUrl}/api/admin/metrics`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(locked.status).toBe(429);
  });

  it("supports atomic burn-after-reading notes and rejects cross-origin CSRF/CSWSH", async () => {
    const { server, wss } = createVesperServer();
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    cleanup = async () => {
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    };

    // Cross-origin POST to /api/notes/exchange -> 403
    const csrf = await fetch(`${baseUrl}/api/notes/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ text: "hello" }),
    });
    expect(csrf.status).toBe(403);

    // Cross-origin WebSocket upgrade -> rejected before open
    const evilWsFailed = await new Promise<boolean>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: "https://evil.example" } });
      ws.on("open", () => {
        ws.close();
        resolve(false);
      });
      ws.on("error", () => resolve(true));
      ws.on("unexpected-response", () => resolve(true));
    });
    expect(evilWsFailed).toBe(true);

    // First stranger drops a note
    const drop1 = await fetch(`${baseUrl}/api/notes/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "First note in the dark." }),
    });
    expect(drop1.status).toBe(200);
    const d1 = (await drop1.json()) as { receiptId: string; received: null };
    expect(d1.received).toBeNull();
    expect(d1.receiptId).toMatch(/^[0-9a-f]{24}$/);

    // Duplicate note blocked -> 409
    const dup = await fetch(`${baseUrl}/api/notes/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "first note in the dark." }),
    });
    expect(dup.status).toBe(409);

    // /stats reports notesWaiting: true
    const statsRes = await fetch(`${baseUrl}/stats`);
    expect(await statsRes.json()).toEqual({ matching: 0, notesWaiting: true });

    // Second stranger exchanges -> receives first note (burned) and drops second
    const drop2 = await fetch(`${baseUrl}/api/notes/exchange`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Second note back." }),
    });
    expect(drop2.status).toBe(200);
    const d2 = (await drop2.json()) as {
      receiptId: string;
      received: { text: string; coarseAge: string } | null;
    };
    expect(d2.received?.text).toBe("First note in the dark.");

    // Drawing with second stranger's receiptId excluded returns null
    const selfDraw = await fetch(`${baseUrl}/api/notes/draw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ excludeIds: [d2.receiptId] }),
    });
    expect(await selfDraw.json()).toEqual({ note: null });

    // First stranger draws second stranger's note
    const draw2 = await fetch(`${baseUrl}/api/notes/draw`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ excludeIds: [d1.receiptId] }),
    });
    const drawn = (await draw2.json()) as { note: { text: string } | null };
    expect(drawn.note?.text).toBe("Second note back.");
  });
});
