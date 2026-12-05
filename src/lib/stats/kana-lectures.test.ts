import { describe, expect, it } from "vitest";
import type { CardState } from "@/lib/kana/srs";
import type { ItemSummary } from "@/lib/store/listen";
import {
  KANA_TOTAL,
  masteryCounts,
  mostMissed,
  overallAccuracy,
  topConfusions,
} from "./kana";
import { lectureStats } from "./lectures";

function card(box: number, reps: number, lapses: number): CardState {
  return { box, due: 0, lapses, reps, lastSeen: 0, lastCorrect: true };
}

describe("가나 통계", () => {
  const cards = {
    "hira:a": card(0, 2, 0),
    "hira:sa": card(1, 10, 4),
    "hira:chi": card(3, 8, 4),
    "hira:ki": card(5, 6, 1),
  };

  it("상자 단계별로 전체 글자를 나눈다(안 배운 글자 포함)", () => {
    expect(masteryCounts(cards)).toEqual({
      none: KANA_TOTAL - 4,
      learning: 2,
      familiar: 1,
      solid: 1,
    });
  });

  it("틀린 횟수가 많은 글자부터, 같으면 정답률 낮은 글자부터", () => {
    expect(mostMissed(cards).map((m) => [m.char, m.lapses, m.percent])).toEqual(
      [
        ["ち", 4, 50],
        ["さ", 4, 60],
        ["き", 1, 83],
      ],
    );
  });

  it("헷갈린 짝을 횟수 순으로 글자로 보이고, 모르는 카드 짝은 버린다", () => {
    expect(
      topConfusions({
        "hira:chi|hira:sa": { miss: 3, last: 0 },
        "hira:me|hira:nu": { miss: 5, last: 0 },
        "hira:a|old:x": { miss: 9, last: 0 },
      }),
    ).toEqual([
      { a: "め", b: "ぬ", miss: 5 },
      { a: "ち", b: "さ", miss: 3 },
    ]);
  });

  it("전체 정답률은 본 횟수 합에서 틀린 횟수 합을 뺀 비율, 기록이 없으면 null", () => {
    expect(overallAccuracy(cards)).toBe(65); // (26 - 9) / 26
    expect(overallAccuracy({})).toBeNull();
  });
});

describe("강의 재생 통계", () => {
  const summary = (
    item: string,
    completedPlays: number,
    listenedSec: number,
    kind = "lecture",
  ): ItemSummary => ({
    item,
    kind,
    plays: completedPlays,
    completedPlays,
    listenedSec,
    lastAt: 0,
    firstCompletedAt: null,
  });
  const durations: Record<string, number> = { L01: 600, L02: 900, L03: 300 };

  it("끝까지 들은 횟수 순(같으면 오래 들은 순)으로, 예문과 안 끝낸 강은 순위에서 뺀다", () => {
    const s = lectureStats(
      [
        summary("L01", 2, 1300),
        summary("L02", 2, 1900),
        summary("L03", 0, 150),
        summary("01-1", 9, 90, "example"),
      ],
      (i) => durations[i],
    );
    expect(s.top.map((r) => [r.item, r.full])).toEqual([
      ["L02", 2],
      ["L01", 2],
    ]);
    expect(s.listenedSec).toBe(3350);
    expect(s.finished).toBe(2);
    expect(s.fullPlays).toBe(4);
    // 1300/600 + 1900/900 + 150/300
    expect(s.equivalent).toBeCloseTo(2.1667 + 2.1111 + 0.5, 3);
  });

  it("길이를 모르는 강은 회분을 비운다", () => {
    const s = lectureStats([summary("L09", 1, 500)], () => null);
    expect(s.top[0].equivalent).toBeNull();
    expect(s.equivalent).toBe(0);
  });
});
