import { describe, expect, it } from "vitest";
import type { CardId } from "./data";
import { dailyReviewQueue, pickDictation } from "./maintain";
import { type CardState, DAY } from "./srs";
import { emptyKanaData, type KanaData } from "./state";

const T0 = Date.UTC(2027, 1, 1, 0, 0, 0);

/** 때가 안 된(다음 복습이 먼 미래인) 카드. lastSeen으로 오래 안 본 정도를 정한다 */
const resting = (lastSeen: number, box = 5): CardState => ({
  box,
  due: T0 + 10 * DAY,
  lapses: 0,
  reps: 5,
  lastSeen,
  lastCorrect: true,
});
const due = (lastCorrect = true): CardState => ({
  box: 2,
  due: T0 - DAY,
  lapses: lastCorrect ? 0 : 1,
  reps: 3,
  lastSeen: T0 - 3 * DAY,
  lastCorrect,
});

describe("dailyReviewQueue", () => {
  it("때가 된 글자가 모자라면 오래 안 본 글자로 최소 개수를 채운다", () => {
    const cards: Partial<Record<CardId, CardState>> = {
      "hira:a": due(),
      "hira:i": resting(T0 - 20 * DAY),
      "hira:u": resting(T0 - 2 * DAY),
      "hira:e": resting(T0 - 30 * DAY),
    };
    expect(dailyReviewQueue(cards, T0, 3)).toEqual({
      due: ["hira:a"],
      extra: ["hira:e", "hira:i"],
    });
  });

  it("때가 된 글자가 넉넉하면 채우지 않는다", () => {
    const cards: Partial<Record<CardId, CardState>> = {
      "hira:a": due(),
      "hira:i": due(false),
      "hira:u": resting(T0 - 20 * DAY),
    };
    expect(dailyReviewQueue(cards, T0, 2)).toEqual({
      due: ["hira:i", "hira:a"],
      extra: [],
    });
  });

  it("레슨을 다 끝내 복습할 글자가 없는 날에도 짧은 복습이 생긴다", () => {
    const cards = Object.fromEntries(
      ["a", "i", "u", "e", "o", "ka", "ki", "ku", "ke", "ko", "sa", "shi"].map(
        (s, k) => [`hira:${s}`, resting(T0 - k * DAY)],
      ),
    ) as Partial<Record<CardId, CardState>>;
    const q = dailyReviewQueue(cards, T0);
    expect(q.due).toEqual([]);
    expect(q.extra).toHaveLength(10);
  });
});

describe("pickDictation", () => {
  function data(over: Partial<KanaData>): KanaData {
    return { ...emptyKanaData(), ...over };
  }

  it("소리 파일이 없는 글자(요음)는 내지 않는다", () => {
    const d = data({
      cards: { "hira:kya": resting(T0), "hira:ka": resting(T0) },
    });
    expect(pickDictation(d)).toEqual(["hira:ka"]);
  });

  it("마지막에 틀린 글자 → 혼자 써 본 적 없는 글자 → 오래전에 쓴 글자 차례로 낸다", () => {
    const d = data({
      cards: {
        "hira:a": resting(T0),
        "hira:i": resting(T0),
        "hira:u": { ...resting(T0), lastCorrect: false },
        "hira:e": resting(T0),
      },
      writes: {
        "hira:a": { done: 3, solo: 2, last: T0 - DAY },
        "hira:e": { done: 3, solo: 1, last: T0 - 9 * DAY },
      },
    });
    expect(pickDictation(d, 4)).toEqual([
      "hira:u",
      "hira:i",
      "hira:e",
      "hira:a",
    ]);
  });
});
