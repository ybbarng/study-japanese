import { describe, expect, it } from "vitest";
import type { ContextCue } from "@/lib/context/cues";
import { longestMoments, textWidth } from "./longest-cues";

const cue = (
  start: number,
  lang: "ja" | "ko",
  text: string,
  end = start + 2,
): ContextCue => ({ kind: "subtitle", start, end, lang, text });

describe("textWidth", () => {
  it("한글·일본어는 1, 로마자·숫자·빈칸은 0.5로 센다", () => {
    expect(textWidth("가な a1")).toBe(3.5);
  });
});

describe("longestMoments", () => {
  it("지금 말·일본어 줄·칸 전체가 가장 긴 순간을 여러 자막에서 하나씩 고른다", () => {
    const got = longestMoments([
      {
        item: "L01",
        cues: [cue(0, "ko", "가".repeat(30)), cue(10, "ja", "あ".repeat(20))],
      },
      {
        item: "L02",
        cues: [cue(0, "ja", "い".repeat(15)), cue(2, "ko", "나".repeat(25))],
      },
    ]);
    expect(got.map((m) => [m.item, m.at, m.texts.map(textWidth)])).toEqual([
      ["L01", 0.3, [30]],
      ["L01", 10.3, [20]],
      ["L02", 2.3, [15, 25]],
    ]);
  });

  it("한 순간이 여럿에서 가장 길면 한 번만 돌려준다", () => {
    const got = longestMoments([
      { item: "L01", cues: [cue(0, "ko", "가나다")] },
    ]);
    expect(got).toHaveLength(1);
  });
});
