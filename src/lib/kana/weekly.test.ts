import { describe, expect, it } from "vitest";
import { BASIC, type CardId, cardId } from "./data";
import { seededRng } from "./quiz";
import { DAY, newCard } from "./srs";
import {
  answer,
  type CheckRecord,
  emptyKanaData,
  type KanaData,
  recordCheck,
} from "./state";
import {
  CHECK_SIZE,
  checkDue,
  makeCheck,
  pickCheckCards,
  weekKey,
  weeklyTrend,
} from "./weekly";

// 2027-01-06(수) 09:00 서울
const WED = Date.UTC(2027, 0, 6, 0, 0, 0);

function learned(n: number): KanaData {
  const ids = BASIC.slice(0, n).map((s) => cardId("hira", s.id));
  return {
    ...emptyKanaData(),
    cards: Object.fromEntries(ids.map((id) => [id, newCard(WED - 5 * DAY)])),
  };
}

const check = (week: string, correct: number, ms: number): CheckRecord => ({
  at: 0,
  week,
  total: 20,
  correct,
  ms,
  missed: [],
});

describe("weekKey", () => {
  it("그 주의 월요일 날짜를 돌려준다(일요일은 앞 주)", () => {
    expect(weekKey(WED)).toBe("2027-01-04");
    expect(weekKey(WED - 2 * DAY)).toBe("2027-01-04"); // 월
    expect(weekKey(WED + 4 * DAY)).toBe("2027-01-04"); // 일
    expect(weekKey(WED + 5 * DAY)).toBe("2027-01-11"); // 다음 월
  });
});

describe("checkDue", () => {
  it("배운 글자가 10자보다 적으면 점검을 열지 않는다", () => {
    expect(checkDue(learned(9), WED)).toBe(false);
    expect(checkDue(learned(10), WED)).toBe(true);
  });

  it("이번 주에 점검했으면 다음 주 월요일까지 열지 않는다", () => {
    const d = recordCheck(
      learned(20),
      { total: 20, correct: 20, ms: 40_000, missed: [] },
      weekKey(WED),
      WED,
    );
    expect(checkDue(d, WED + 4 * DAY)).toBe(false);
    expect(checkDue(d, WED + 5 * DAY)).toBe(true);
  });
});

describe("pickCheckCards", () => {
  it("배운 글자가 많으면 20자를 겹치지 않게 뽑는다", () => {
    const cards = pickCheckCards(learned(40), seededRng(1));
    expect(cards).toHaveLength(CHECK_SIZE);
    expect(new Set(cards).size).toBe(CHECK_SIZE);
  });

  it("많이 틀린 글자는 반드시 넣는다", () => {
    let d = learned(40);
    const weak: CardId[] = ["hira:nu", "hira:me", "hira:ne"];
    for (const id of weak) {
      d = answer(d, id, false, WED);
      d = answer(d, id, false, WED);
    }
    for (let seed = 0; seed < 10; seed++)
      expect(pickCheckCards(d, seededRng(seed))).toEqual(
        expect.arrayContaining(weak),
      );
  });

  it("배운 글자가 20자보다 적으면 모두 낸다", () => {
    expect([...pickCheckCards(learned(12), seededRng(3))].sort()).toEqual(
      Object.keys(learned(12).cards).sort(),
    );
  });
});

describe("makeCheck", () => {
  it("소리→글자와 글자→소리를 섞고, 보기는 넷이며 답이 들어 있다", () => {
    const qs = makeCheck(learned(30), seededRng(4));
    expect(new Set(qs.map((q) => q.kind))).toEqual(
      new Set(["sound-to-char", "char-to-sound"]),
    );
    for (const q of qs) {
      expect(q.choices).toHaveLength(4);
      expect(q.choices).toContain(q.answer);
    }
  });
});

describe("weeklyTrend", () => {
  it("주마다 마지막 점검 하나로 맞힌 비율과 한 문제 평균 초를 낸다(오래된 주부터)", () => {
    const trend = weeklyTrend([
      check("2027-01-11", 15, 60_000),
      check("2027-01-04", 10, 80_000),
      check("2027-01-11", 18, 50_000),
    ]);
    expect(trend).toEqual([
      {
        week: "2027-01-04",
        percent: 50,
        secPerItem: 4,
        total: 20,
        correct: 10,
      },
      {
        week: "2027-01-11",
        percent: 90,
        secPerItem: 2.5,
        total: 20,
        correct: 18,
      },
    ]);
  });

  it("최근 13주만 낸다", () => {
    const checks = Array.from({ length: 15 }, (_, i) =>
      check(`2027-w${String(i).padStart(2, "0")}`, 10, 1000),
    );
    const trend = weeklyTrend(checks);
    expect(trend).toHaveLength(13);
    expect(trend[0].week).toBe("2027-w02");
  });
});
