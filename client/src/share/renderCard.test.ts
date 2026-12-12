import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../p2p/protocol";
import {
  buildTwitterIntentUrl,
  buildWhatsAppIntentUrl,
  detectTextDirection,
  selectDefaultMessageIds,
  wrapText,
} from "./renderCard";

describe("share card helpers", () => {
  const fixedMeasure = (s: string) => s.length * 10;

  it("wraps normal prose, preserves explicit newlines, and breaks long unbroken URLs", () => {
    expect(wrapText("hello world again", 110, fixedMeasure)).toEqual(["hello world", "again"]);
    expect(wrapText("line one\n\nline three", 200, fixedMeasure)).toEqual([
      "line one",
      "",
      "line three",
    ]);
    const urlLines = wrapText("https://vesper.example/abcdefghijklmnop", 100, fixedMeasure);
    expect(urlLines.length).toBeGreaterThan(2);
    expect(urlLines.join("")).toBe("https://vesper.example/abcdefghijklmnop");
    expect(urlLines.every((l) => fixedMeasure(l) <= 100)).toBe(true);
  });

  it("wraps CJK sequences without spaces cleanly", () => {
    const cjk = "こんにちは世界お元気ですか";
    const lines = wrapText(cjk, 50, fixedMeasure);
    expect(lines).toEqual(["こんにちは", "世界お元気", "ですか"]);
  });

  it("detects RTL vs LTR text direction with fallback", () => {
    expect(detectTextDirection("مرحبا بالعالم", "ltr")).toBe("rtl");
    expect(detectTextDirection("שלום עולם", "ltr")).toBe("rtl");
    expect(detectTextDirection("Hello stranger", "rtl")).toBe("ltr");
    expect(detectTextDirection("12345 🌙", "rtl")).toBe("rtl");
    expect(detectTextDirection("12345 🌙", "ltr")).toBe("ltr");
  });

  it("selects up to the latest 6 messages by default", () => {
    const msgs: ChatMessage[] = Array.from({ length: 9 }, (_, i) => ({
      id: `m-${i}`,
      sender: i % 2 === 0 ? "me" : "stranger",
      text: `msg ${i}`,
      timestamp: 1_700_000_000_000 + i * 1000,
    }));
    expect(selectDefaultMessageIds(msgs)).toEqual(["m-3", "m-4", "m-5", "m-6", "m-7", "m-8"]);
    expect(selectDefaultMessageIds(msgs.slice(0, 3))).toEqual(["m-0", "m-1", "m-2"]);
  });

  it("builds X and WhatsApp intent URLs with only the public host (never chat content)", () => {
    const xUrl = buildTwitterIntentUrl("vesper.vaari.dev");
    const waUrl = buildWhatsAppIntentUrl("vesper.vaari.dev");
    expect(xUrl).toBe("https://x.com/intent/tweet?text=https%3A%2F%2Fvesper.vaari.dev");
    expect(waUrl).toBe("https://api.whatsapp.com/send?text=https%3A%2F%2Fvesper.vaari.dev");
  });
});
