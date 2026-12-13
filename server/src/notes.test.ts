import { describe, expect, it } from "vitest";
import {
  DeadDropVault,
  sanitizeNoteAmbient,
  sanitizeNoteAtmosphere,
  sanitizeNoteRitual,
  sanitizeNoteText,
} from "./notes.js";

describe("DeadDropVault", () => {
  it("exchanges notes atomically without self-delivery and burns after reading", () => {
    let now = 1_700_000_000_000;
    const vault = new DeadDropVault(() => now);

    // First stranger drops into empty vault -> gets null back, note stored
    const first = vault.exchange({
      text: "To whoever reads this at 2 AM: breathe.",
      atmosphere: null,
    });
    expect(first.duplicate).toBe(false);
    expect(first.received).toBeNull();
    expect(first.receiptId).toMatch(/^[0-9a-f]{24}$/);
    expect(vault.size).toBe(1);

    // Second stranger exchanges 20 minutes later -> gets first stranger's note, burned from vault
    now += 20 * 60_000;
    const second = vault.exchange({
      text: "Thank you, needed that tonight.",
      atmosphere: { region: "Germany", localTime: "~02:15", vibe: "Late night" },
    });
    expect(second.duplicate).toBe(false);
    expect(second.received).toEqual({
      text: "To whoever reads this at 2 AM: breathe.",
      atmosphere: null,
      ritual: null,
      ambient: null,
      coarseAge: "left within the hour",
    });
    // Vault now holds only the second stranger's note (first was burned)
    expect(vault.size).toBe(1);

    // Second stranger drawing with their own receiptId excluded gets null (no self-delivery)
    expect(vault.draw(new Set([second.receiptId]))).toBeNull();

    // Third stranger draws and burns the second note
    const third = vault.draw();
    expect(third?.text).toBe("Thank you, needed that tonight.");
    expect(third?.atmosphere?.region).toBe("Germany");
    expect(vault.size).toBe(0);

    // Drawing again yields null (already burned)
    expect(vault.draw()).toBeNull();
    vault.destroy();
  });

  it("blocks duplicate spam within dedup window and expires notes after 24h TTL", () => {
    let now = 1_700_000_000_000;
    const vault = new DeadDropVault(() => now);

    const a = vault.exchange({ text: "Spam message here", atmosphere: null });
    expect(a.duplicate).toBe(false);
    const dup = vault.exchange({ text: "  spam   message HERE ", atmosphere: null });
    expect(dup.duplicate).toBe(true);
    expect(vault.size).toBe(1);

    // Advance 25 hours -> unread note expires and is zeroized
    now += 25 * 60 * 60_000;
    expect(vault.size).toBe(0);
    expect(vault.draw()).toBeNull();
    vault.destroy();
  });

  it("sanitizes text and atmosphere strictly", () => {
    expect(sanitizeNoteText("  hello\r\nworld\x00  ")).toBe("hello\nworld");
    expect(sanitizeNoteText("   ")).toBeNull();
    expect(sanitizeNoteText("x".repeat(601))).toBeNull();
    expect(
      sanitizeNoteAtmosphere({ region: "India", localTime: "~03:00", vibe: "Late night" }),
    ).toEqual({
      region: "India",
      localTime: "~03:00",
      vibe: "Late night",
    });
    expect(
      sanitizeNoteAtmosphere({ region: "<img/>", localTime: "~03:00", vibe: "Late night" }),
    ).toEqual({
      region: null,
      localTime: "~03:00",
      vibe: "Late night",
    });
  });

  it("prefers unread notes in the same language and falls back to any language", () => {
    const vault = new DeadDropVault();
    const first = vault.exchange({ text: "Hello in English", atmosphere: null }, undefined, "en");
    // Exclude first note's receiptId so both notes remain in the vault simultaneously
    vault.exchange(
      { text: "こんにちは日本語", atmosphere: null },
      new Set([first.receiptId]),
      "ja",
    );

    const drawnJa = vault.draw(undefined, "ja");
    expect(drawnJa?.text).toBe("こんにちは日本語");

    const drawnFallback = vault.draw(undefined, "hi");
    expect(drawnFallback?.text).toBe("Hello in English");
    vault.destroy();
  });

  it("sanitizes and preserves async rituals (question, dilemma, story, sketch) and ambient mood", () => {
    const vault = new DeadDropVault();
    expect(sanitizeNoteAmbient("rain")).toBe("rain");
    expect(sanitizeNoteAmbient("siren")).toBeNull();
    expect(
      sanitizeNoteRitual({
        kind: "sketch",
        prompt: "Star",
        strokes: [{ color: "red", points: [[0.5, 0.5]] }],
      }),
    ).toBeNull();

    const dilemma = sanitizeNoteRitual({
      kind: "dilemma",
      optionA: "Ocean",
      optionB: "Mountains",
      authorPick: "A",
    });
    expect(dilemma).toEqual({
      kind: "dilemma",
      optionA: "Ocean",
      optionB: "Mountains",
      authorPick: "A",
    });

    vault.exchange({
      text: "Ocean / Mountains",
      atmosphere: null,
      ritual: dilemma,
      ambient: "rain",
    });
    const drawn = vault.draw();
    expect(drawn?.ritual).toEqual(dilemma);
    expect(drawn?.ambient).toBe("rain");

    // Music Loom dead-drop ritual validation & roundtrip
    const music = sanitizeNoteRitual({
      kind: "music",
      title: "Raindrop",
      scale: "pentatonic",
      voice: "rhodes",
      bpm: 84,
      cells: [
        [0, 2],
        [0, 2],
        [4, 0],
        [5, 8],
      ],
    });
    expect(music).toEqual({
      kind: "music",
      title: "Raindrop",
      scale: "pentatonic",
      voice: "rhodes",
      bpm: 84,
      cells: [
        [0, 2],
        [4, 0],
        [5, 8],
      ],
    });
    expect(
      sanitizeNoteRitual({
        kind: "music",
        title: "Bad",
        scale: "pentatonic",
        voice: "rhodes",
        bpm: 999,
        cells: [[0, 0]],
      }),
    ).toBeNull();
    vault.exchange({
      text: "Raindrop",
      atmosphere: null,
      ritual: music,
      ambient: null,
    });
    // Reordered cells canonicalize identically so duplicate spam cannot bypass dedup
    const reorderedMusic = sanitizeNoteRitual({
      kind: "music",
      title: "Raindrop",
      scale: "pentatonic",
      voice: "rhodes",
      bpm: 84,
      cells: [
        [5, 8],
        [4, 0],
        [0, 2],
      ],
    });
    expect(reorderedMusic).toEqual(music);
    const dupCheck = vault.exchange({
      text: "raindrop",
      atmosphere: null,
      ritual: reorderedMusic,
      ambient: null,
    });
    expect(dupCheck.duplicate).toBe(true);
    const drawnMusic = vault.draw();
    expect(drawnMusic?.ritual).toEqual(music);

    vault.destroy();
  });
});
