import { describe, expect, it } from "vitest";
import { CANVAS_PROMPTS, DILEMMA_DECK, QUESTION_DECK, STORY_SEEDS } from "./decks";
import { normalizeStoryWords, sanitizeRitualEvent, splitWords } from "./types";

describe("rituals protocol & sanitizers", () => {
  it("keeps rich curated decks populated", () => {
    expect(QUESTION_DECK.spark.length).toBeGreaterThanOrEqual(6);
    expect(QUESTION_DECK.deeper.length).toBeGreaterThanOrEqual(6);
    expect(QUESTION_DECK.midnight.length).toBeGreaterThanOrEqual(6);
    expect(DILEMMA_DECK.length).toBeGreaterThanOrEqual(10);
    expect(STORY_SEEDS.length).toBeGreaterThanOrEqual(6);
    expect(CANVAS_PROMPTS.length).toBeGreaterThanOrEqual(6);
  });

  it("enforces exact 3-word story turns", () => {
    expect(splitWords("  rain   taps softly ")).toEqual(["rain", "taps", "softly"]);
    expect(normalizeStoryWords("rain taps softly")).toBe("rain taps softly");
    expect(normalizeStoryWords("too short")).toBeNull();
    expect(normalizeStoryWords("one two three four")).toBeNull();
    expect(normalizeStoryWords("   ")).toBeNull();
  });

  it("validates legitimate ritual events and rejects malformed or hostile frames", () => {
    expect(
      sanitizeRitualEvent({
        op: "question",
        id: "q1",
        tier: "deeper",
        prompt: "What keeps you awake?",
      }),
    ).toEqual({
      op: "question",
      id: "q1",
      tier: "deeper",
      prompt: "What keeps you awake?",
    });

    // Reject unknown tier
    expect(
      sanitizeRitualEvent({ op: "question", id: "q1", tier: "evil", prompt: "hi" }),
    ).toBeNull();

    // Clamp canvas coordinates and sanitize tool, size, symmetry, and ink palette
    expect(
      sanitizeRitualEvent({
        op: "canvas_stroke",
        strokeId: "s1",
        color: "#E6A960",
        tool: "stardust",
        size: "l",
        sym: 4,
        points: [
          [-0.2, 1.5],
          [0.123456, 0.5],
        ],
      }),
    ).toEqual({
      op: "canvas_stroke",
      strokeId: "s1",
      color: "#E6A960",
      tool: "stardust",
      size: "l",
      sym: 4,
      points: [
        [0, 1],
        [0.123, 0.5],
      ],
    });

    expect(
      sanitizeRitualEvent({
        op: "canvas_stroke",
        strokeId: "s1",
        color: "javascript:alert(1)",
        points: [[0.5, 0.5]],
      }),
    ).toBeNull();

    expect(sanitizeRitualEvent({ op: "chime", note: 3 })).toEqual({ op: "chime", note: 3 });
    expect(sanitizeRitualEvent({ op: "chime", note: 99 })).toBeNull();
    expect(sanitizeRitualEvent({ op: "ambient", scene: "rain" })).toEqual({
      op: "ambient",
      scene: "rain",
    });
    expect(sanitizeRitualEvent({ op: "ambient", scene: "airhorn" })).toBeNull();
    expect(sanitizeRitualEvent({ op: "story_turn", id: "st1", words: "only two" })).toBeNull();
    expect(
      sanitizeRitualEvent({ op: "story_turn", id: "st1", words: "against dark glass" }),
    ).toEqual({
      op: "story_turn",
      id: "st1",
      words: "against dark glass",
    });
  });
});
