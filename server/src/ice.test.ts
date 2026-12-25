import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { getIceServers, mintTurnCredential, parseTurnConfig } from "./ice.js";

const SECRET = "0123456789abcdef0123456789abcdef";

describe("TURN configuration", () => {
  it("is off when nothing is set, including the empty strings Compose passes", () => {
    expect(parseTurnConfig({})).toBeNull();
    expect(parseTurnConfig({ TURN_URL: "", TURN_STATIC_AUTH_SECRET: "" })).toBeNull();
  });

  it("accepts several comma-separated URLs", () => {
    const config = parseTurnConfig({
      TURN_URL:
        "turn:turn.example.com:3478?transport=udp, turns:turn.example.com:5349?transport=tcp",
      TURN_STATIC_AUTH_SECRET: SECRET,
    });
    expect(config?.urls).toEqual([
      "turn:turn.example.com:3478?transport=udp",
      "turns:turn.example.com:5349?transport=tcp",
    ]);
  });

  it("refuses half-finished, weak, or malformed configs", () => {
    const url = "turn:turn.example.com:3478";
    expect(() => parseTurnConfig({ TURN_URL: url })).toThrow(/set together/);
    expect(() => parseTurnConfig({ TURN_STATIC_AUTH_SECRET: SECRET })).toThrow(/set together/);
    expect(() => parseTurnConfig({ TURN_URL: url, TURN_STATIC_AUTH_SECRET: "short" })).toThrow(
      /at least 32/,
    );
    for (const bad of ["https://turn.example.com", "stun:x.example.com", `${url}?transport=sctp`]) {
      expect(() => parseTurnConfig({ TURN_URL: bad, TURN_STATIC_AUTH_SECRET: SECRET })).toThrow(
        /invalid entry/,
      );
    }
  });
});

describe("TURN credentials", () => {
  it("expire after the TTL and match a credential computed with OpenSSL", () => {
    vi.spyOn(crypto, "randomBytes").mockImplementationOnce(() =>
      Buffer.from("00112233aabbccdd", "hex"),
    );
    // printf '1700007200:00112233aabbccdd' | openssl dgst -sha1 -hmac "$SECRET" -binary | base64
    expect(mintTurnCredential(SECRET, 1_700_000_000_000)).toEqual({
      username: "1700007200:00112233aabbccdd",
      credential: "tvFco651UgUkkLCZ5YWNIyVzUxY=",
    });
  });

  it("are unique per request and never expose the shared secret", () => {
    const turn = { urls: ["turn:turn.example.com:3478"], secret: SECRET };
    const first = getIceServers(turn).at(-1);
    const second = getIceServers(turn).at(-1);
    expect(first?.username).not.toBe(second?.username);
    expect(JSON.stringify(first)).not.toContain(SECRET);
  });
});
