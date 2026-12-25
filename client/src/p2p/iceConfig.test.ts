import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRtcConfig, hasTurnServer, IceConfig } from "./iceConfig";

const STUN = { urls: "stun:stun.example.com:3478" };
const turn = (username: string) => ({
  urls: ["turn:turn.example.com:3478?transport=udp", "turns:turn.example.com:5349?transport=tcp"],
  username,
  credential: "x",
});
const respond = (iceServers: unknown, status = 200) =>
  new Response(JSON.stringify({ iceServers }), { status });

describe("ICE configuration", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("detects TURN in single and multi-URL entries", () => {
    expect(hasTurnServer([STUN])).toBe(false);
    expect(hasTurnServer([STUN, turn("a")])).toBe(true);
    expect(hasTurnServer([{ urls: "turns:turn.example.com:5349" }])).toBe(true);
  });

  it("reuses a fresh config and replaces it before a 2-hour credential expires", async () => {
    const config = new IceConfig();
    fetchMock.mockImplementation(async () => respond([STUN, turn("first")]));
    await Promise.all([config.refresh(), config.refresh()]);
    await config.refresh();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(config.hasTurn).toBe(true);

    fetchMock.mockImplementation(async () => respond([STUN, turn("second")]));
    vi.advanceTimersByTime(61 * 60 * 1000);
    await config.refresh();
    expect(config.servers.at(-1)?.username).toBe("second");
  });

  it("keeps the last servers when a refresh fails, then retries", async () => {
    const config = new IceConfig();
    fetchMock.mockImplementation(async () => respond([turn("first")]));
    await config.refresh();

    vi.advanceTimersByTime(61 * 60 * 1000);
    fetchMock.mockImplementation(async () => respond([], 429));
    await config.refresh();
    expect(config.servers.at(-1)?.username).toBe("first");

    fetchMock.mockImplementation(async () => respond([turn("second")]));
    vi.advanceTimersByTime(16 * 1000);
    await config.refresh();
    expect(config.servers.at(-1)?.username).toBe("second");
  });

  it("never drops relay-only, even when no TURN server is available", () => {
    expect(buildRtcConfig([STUN], true).iceTransportPolicy).toBe("relay");
    expect(buildRtcConfig([STUN, turn("a")], false).iceTransportPolicy).toBeUndefined();
  });
});
