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

    // Verify /stats returns short-cached pool count
    const statsRes = await fetch(`${baseUrl}/stats`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.headers.get("cache-control")).toBe("public, max-age=5");
    expect(await statsRes.json()).toEqual({ matching: 0 });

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
    bob.send(JSON.stringify({ type: "signal", payload: { description: { type: "offer", sdp: "v=0" } } }));
    expect(await relayP).toEqual({
      type: "signal",
      payload: { description: { type: "offer", sdp: "v=0" } },
    });

    // Leaving notifies partner
    const leftP = waitForMessage(bob, (m) => m.type === "peer_left");
    alice.close();
    expect(await leftP).toEqual({ type: "peer_left" });
  });
});
