import { describe, expect, it } from "vitest";
import { contextTranscript } from "./build";
import type { Transcript } from "./cues";

const shown = (text: string, sec: number) => {
  const original: Transcript = {
    book: "ilmuta",
    item: "01-4-1",
    kind: "example",
    durationSec: 30,
    segments: [{ start: 5, end: 5 + sec, text, lang: "ko" }],
  };
  return contextTranscript(
    "ilmuta",
    "01-4-1",
    original,
    null,
    null,
  ).segments.map((s) => s.text);
};

describe("알림 소리", () => {
  it("1초짜리 「아」는 말이 아니라 알림 소리라 음표로 보인다", () => {
    expect(shown("아", 1)).toEqual(["♪"]);
    expect(shown("아 아", 1)).toEqual(["♪"]);
  });

  it("길게 말한 「아」와 다른 대답은 그대로 둔다", () => {
    expect(shown("아", 2)).toEqual(["아"]);
    expect(shown("네.", 1)).toEqual(["네."]);
  });
});
