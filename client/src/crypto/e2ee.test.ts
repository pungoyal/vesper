import { describe, expect, it } from "vitest";
import { E2ESession, VERIFICATION_ALPHABET } from "./e2ee.js";

describe("E2ESession", () => {
  it("has 64 unique verification emojis", () => {
    expect(VERIFICATION_ALPHABET.length).toBe(64);
    expect(new Set(VERIFICATION_ALPHABET).size).toBe(64);
  });

  it("derives identical SAS fingerprints and exchanges encrypted messages bidirectionally", async () => {
    const alice = new E2ESession();
    const bob = new E2ESession();

    const aliceKey = await alice.init();
    const bobKey = await bob.init();

    const aliceSas = await alice.deriveSharedSession(bobKey);
    const bobSas = await bob.deriveSharedSession(aliceKey);

    expect(aliceSas).toEqual(bobSas);
    expect(aliceSas.emojis).toHaveLength(4);
    expect(new Set(aliceSas.emojis).size).toBe(4);
    expect(aliceSas.hex).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}$/);

    const frame1 = await alice.encryptJSON({ kind: "msg", text: "Hello from the dark" });
    expect(frame1.seq).toBe(1);
    const decrypted1 = await bob.decryptJSON<{ kind: string; text: string }>(frame1);
    expect(decrypted1).toEqual({ kind: "msg", text: "Hello from the dark" });

    const frame2 = await bob.encryptJSON({ kind: "msg", text: "Hello back 🌙" });
    const decrypted2 = await alice.decryptJSON<{ kind: string; text: string }>(frame2);
    expect(decrypted2).toEqual({ kind: "msg", text: "Hello back 🌙" });

    alice.destroy();
    bob.destroy();
    expect(alice.isReady).toBe(false);
    expect(alice.fingerprint).toBeNull();
  });

  it("rejects replayed, tampered, or MITM-substituted frames", async () => {
    const alice = new E2ESession();
    const bob = new E2ESession();
    const mallory = new E2ESession();

    const aliceKey = await alice.init();
    const bobKey = await bob.init();
    const malloryKey = await mallory.init();

    const aliceSas = await alice.deriveSharedSession(bobKey);
    await bob.deriveSharedSession(aliceKey);
    const mitmSas = await mallory.deriveSharedSession(aliceKey);

    // MITM produces a completely different SAS fingerprint
    expect(mitmSas).not.toEqual(aliceSas);

    const frame = await alice.encryptJSON({ kind: "msg", text: "secret" });
    await expect(bob.decryptJSON(frame)).resolves.toEqual({ kind: "msg", text: "secret" });

    // Replay of identical frame must fail
    await expect(bob.decryptJSON(frame)).rejects.toThrow(/Replay/);

    // Tampered sequence number must fail GCM AAD authentication
    const frame2 = await alice.encryptJSON({ kind: "msg", text: "authentic" });
    await expect(bob.decryptJSON({ ...frame2, seq: frame2.seq + 1 })).rejects.toThrow();

    // Legitimate frame still decrypts cleanly because watermark did not advance on failure
    await expect(bob.decryptJSON(frame2)).resolves.toEqual({ kind: "msg", text: "authentic" });

    alice.destroy();
    bob.destroy();
    mallory.destroy();
  });
});
