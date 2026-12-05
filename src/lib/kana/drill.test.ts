import { describe, expect, it } from "vitest";
import type { CardId } from "./data";
import {
  applyDrillResult,
  baseTargetMs,
  type DrillResult,
  type DrillStat,
  drillable,
  drillPool,
  drillWeight,
  goalMs,
  handCorrect,
  judgeTyping,
  learnedCards,
  nextStat,
  parseDrillQuery,
  parsePrefs,
  pickNext,
  speedOf,
  summarize,
  typedCard,
} from "./drill";
import { seededRng } from "./quiz";
import { DAY } from "./srs";
import {
  emptyKanaData,
  introduce,
  type KanaData,
  parseKanaData,
  serializeKanaData,
} from "./state";

// 2027-01-01 09:00 서울
const T0 = Date.UTC(2027, 0, 1, 0, 0, 0);

const stat = (s: Partial<DrillStat>): DrillStat => ({
  n: 5,
  miss: 0,
  pace: 1,
  last: T0,
  ...s,
});

describe("범위", () => {
  it("자동 범위는 끝낸 레슨의 글자만 내고, 아직 안 끝낸 레슨 글자는 내지 않는다", () => {
    const pool = drillPool({ kind: "auto" }, { lessons: { d01: T0 } }, "keys");
    expect(pool.cards).toEqual([
      "hira:a",
      "hira:i",
      "hira:u",
      "hira:e",
      "hira:o",
    ]);
  });

  it("레슨을 하나도 안 끝냈으면 자동 범위는 비어 있다", () => {
    expect(drillPool({ kind: "auto" }, { lessons: {} }, "hand").cards).toEqual(
      [],
    );
  });

  it("레슨 끝 범위는 그날 글자와 앞날 글자를 내고, 그날 글자를 더 자주 낼 글자로 둔다", () => {
    const pool = drillPool(
      { kind: "lesson", lessonId: "d02" },
      { lessons: {} },
      "hand",
    );
    expect(pool.cards).toHaveLength(10);
    expect(pool.cards).toContain("hira:a");
    expect(pool.focus).toEqual([
      "hira:ka",
      "hira:ki",
      "hira:ku",
      "hira:ke",
      "hira:ko",
    ]);
  });

  it("소리로 가릴 수 없는 を·ぢ·づ는 어느 범위에서도 내지 않는다", () => {
    expect(drillable("hira:wo", "keys")).toBe(false);
    expect(drillable("hira:di", "hand")).toBe(false);
    expect(drillable("kata:du", "keys")).toBe(false);
    const all = drillPool(
      {
        kind: "custom",
        scripts: ["hira", "kata"],
        rows: ["w"],
        dakuten: true,
        yoon: false,
      },
      { lessons: {} },
      "keys",
    );
    expect(all.cards).toContain("hira:wa");
    expect(all.cards).toContain("hira:n");
    expect(all.cards).not.toContain("hira:wo");
    expect(all.cards).not.toContain("hira:di");
  });

  it("요음은 자판 방식에서만 낸다", () => {
    expect(drillable("hira:kya", "keys")).toBe(true);
    expect(drillable("hira:kya", "hand")).toBe(false);
    expect(drillable("kata:fa", "keys")).toBe(true);
  });

  it("직접 고르기는 고른 글자 종류와 행만 낸다", () => {
    const pool = drillPool(
      {
        kind: "custom",
        scripts: ["kata"],
        rows: ["s"],
        dakuten: false,
        yoon: false,
      },
      { lessons: {} },
      "hand",
    );
    expect(pool.cards).toEqual([
      "kata:sa",
      "kata:shi",
      "kata:su",
      "kata:se",
      "kata:so",
    ]);
  });

  it("직접 고르기에서 탁음을 넣으면 탁음·반탁음이 함께 나온다", () => {
    const pool = drillPool(
      {
        kind: "custom",
        scripts: ["hira"],
        rows: [],
        dakuten: true,
        yoon: false,
      },
      { lessons: {} },
      "hand",
    );
    expect(pool.cards).toContain("hira:ga");
    expect(pool.cards).toContain("hira:pa");
    expect(pool.cards).not.toContain("hira:a");
  });

  it("끝낸 레슨 글자는 레슨 차례대로 겹치지 않게 모은다", () => {
    expect(learnedCards({ d02: T0, d01: T0 }).slice(0, 6)).toEqual([
      "hira:a",
      "hira:i",
      "hira:u",
      "hira:e",
      "hira:o",
      "hira:ka",
    ]);
  });
});

describe("목표 시간", () => {
  it("자판은 철자가 길수록, 손 쓰기는 획이 많을수록 목표가 길다", () => {
    expect(baseTargetMs("hira:a", "keys", 0)).toBe(1800);
    expect(baseTargetMs("hira:ka", "keys", 0)).toBe(2100);
    expect(baseTargetMs("hira:kya", "keys", 0)).toBe(2400);
    expect(baseTargetMs("hira:a", "hand", 3)).toBe(3000);
  });

  it("평균이 기본 목표보다 빠르면 평균의 95%로 당기되 기본의 60%보다 짧게는 당기지 않는다", () => {
    expect(goalMs(2000, undefined)).toBe(2000);
    expect(goalMs(2000, stat({ pace: 0.8 }))).toBe(1520);
    expect(goalMs(2000, stat({ pace: 0.3 }))).toBe(1200);
    // 느린 글자는 기본 목표 그대로
    expect(goalMs(2000, stat({ pace: 1.6 }))).toBe(2000);
  });

  it("목표 안이면 빛남, 두 배 안이면 괜찮음, 그보다 길면 느림", () => {
    expect(speedOf(1500, 1500)).toBe("fast");
    expect(speedOf(3000, 1500)).toBe("ok");
    expect(speedOf(3001, 1500)).toBe("slow");
  });
});

describe("가중 추출", () => {
  it("틀리던 글자와 느린 글자가 빠르고 정확한 글자보다 무겁다", () => {
    const solid = drillWeight(stat({ miss: 0, pace: 0.7 }), false);
    const missy = drillWeight(stat({ miss: 0.5, pace: 0.7 }), false);
    const slow = drillWeight(stat({ miss: 0, pace: 2 }), false);
    expect(solid).toBe(1);
    expect(missy).toBe(2.5);
    expect(slow).toBe(2.5);
  });

  it("처음 내는 글자는 무게 2, 그날 배운 글자는 두 배", () => {
    expect(drillWeight(undefined, false)).toBe(2);
    expect(drillWeight(undefined, true)).toBe(4);
  });

  it("많이 뽑으면 무거운 글자가 그만큼 더 자주 나온다", () => {
    const pool = { cards: ["hira:a", "hira:i"] as CardId[], focus: [] };
    const stats = {
      "hira:a": stat({ miss: 1, pace: 1 }), // 무게 4
      "hira:i": stat({ miss: 0, pace: 1 }), // 무게 1
    };
    const rng = seededRng(7);
    let a = 0;
    for (let k = 0; k < 2000; k++)
      if (pickNext(pool, stats, rng) === "hira:a") a++;
    expect(a / 2000).toBeGreaterThan(0.75);
    expect(a / 2000).toBeLessThan(0.85);
  });

  it("바로 앞 글자는 다시 내지 않는다", () => {
    const pool = { cards: ["hira:a", "hira:i"] as CardId[], focus: [] };
    const rng = seededRng(1);
    for (let k = 0; k < 50; k++)
      expect(pickNext(pool, {}, rng, "hira:a")).toBe("hira:i");
  });

  it("글자가 하나뿐이면 같은 글자를 이어서 낸다", () => {
    const pool = { cards: ["hira:a"] as CardId[], focus: [] };
    expect(pickNext(pool, {}, seededRng(1), "hira:a")).toBe("hira:a");
  });
});

describe("판정", () => {
  it("손 쓰기는 한두 획 고쳐 쓴 것까지 맞음, 세 번 고쳐 썼거나 본보기를 봤으면 틀림", () => {
    expect(handCorrect(2, false)).toBe(true);
    expect(handCorrect(3, false)).toBe(false);
    expect(handCorrect(0, true)).toBe(false);
  });

  it("자판은 맞는 글자가 되는 순간 맞음", () => {
    expect(judgeTyping("k", "か", "hira")).toBe("typing");
    expect(judgeTyping("ka", "か", "hira")).toBe("right");
    expect(judgeTyping("shi", "シ", "kata")).toBe("right");
    expect(judgeTyping("si", "シ", "kata")).toBe("right");
  });

  it("이미 된 가나가 정답 앞부분이 아니면 곧바로 틀림", () => {
    expect(judgeTyping("sa", "シ", "kata")).toBe("wrong");
    expect(judgeTyping("ki", "きゃ", "hira")).toBe("typing");
    expect(judgeTyping("kiya", "きゃ", "hira")).toBe("wrong");
  });

  it("ん은 n 하나로도 맞고, な를 치려고 친 n은 아직 치는 중", () => {
    expect(judgeTyping("n", "ん", "hira")).toBe("right");
    expect(judgeTyping("n", "な", "hira")).toBe("typing");
  });

  it("Enter로 내면 남은 로마자까지 바꿔 맞음·틀림만 낸다", () => {
    expect(judgeTyping("s", "す", "hira", true)).toBe("wrong");
    expect(judgeTyping("", "す", "hira", true)).toBe("wrong");
    expect(judgeTyping("su", "す", "hira", true)).toBe("right");
  });

  it("입력기로 가나를 바로 쳐도 되고, 가타카나 문제에 히라가나로 쳐도 맞음", () => {
    expect(judgeTyping("か", "か", "hira")).toBe("right");
    expect(judgeTyping("か", "カ", "kata")).toBe("right");
  });

  it("틀리게 친 것이 다른 글자 하나면 그 카드를 알려 준다", () => {
    expect(typedCard("tsu", "hira")).toBe("hira:tsu");
    expect(typedCard("kiya", "hira")).toBeUndefined();
  });
});

describe("결과 반영", () => {
  const learned = (): KanaData => {
    let d = introduce(emptyKanaData(), ["hira:su", "hira:tsu"], T0 - DAY);
    d = {
      ...d,
      cards: {
        ...d.cards,
        "hira:su": {
          box: 3,
          due: T0 + 2 * DAY,
          lapses: 0,
          reps: 3,
          lastSeen: T0 - DAY,
          lastCorrect: true,
        },
      },
    };
    return d;
  };
  const right = (id: CardId, ms: number): DrillResult => ({
    id,
    correct: true,
    ms,
    base: 2000,
  });

  it("맞혀도 카드 상자는 그대로 두고 드릴 기록만 적는다", () => {
    const before = learned();
    const d = applyDrillResult(before, "keys", right("hira:su", 1000), T0);
    expect(d.cards["hira:su"]).toEqual(before.cards["hira:su"]);
    expect(d.drills.keys["hira:su"]).toEqual({
      n: 1,
      miss: 0,
      pace: 0.5,
      last: T0,
    });
    expect(d.drills.hand).toEqual({});
    expect(d.updatedAt).toBe(T0);
  });

  it("틀리면 상자 0으로 돌리고, 다른 글자를 쳤으면 헷갈린 짝으로 적는다", () => {
    const d = applyDrillResult(
      learned(),
      "keys",
      {
        id: "hira:su",
        correct: false,
        ms: 900,
        base: 2000,
        picked: "hira:tsu",
      },
      T0,
    );
    expect(d.cards["hira:su"]?.box).toBe(0);
    expect(d.cards["hira:su"]?.lapses).toBe(1);
    expect(d.confusions["hira:su|hira:tsu"]).toEqual({ miss: 1, last: T0 });
    expect(d.drills.keys["hira:su"]?.miss).toBeCloseTo(0.3);
  });

  it("아직 배우지 않은 글자는 틀려도 카드를 새로 만들지 않는다", () => {
    const d = applyDrillResult(
      emptyKanaData(),
      "hand",
      { id: "hira:ka", correct: false, ms: 5000, base: 3000 },
      T0,
    );
    expect(d.cards).toEqual({});
    expect(d.drills.hand["hira:ka"]?.n).toBe(1);
  });

  it("틀림 정도와 빠르기는 최근 판이 무거운 평균으로 쌓인다", () => {
    let s = nextStat(
      undefined,
      { id: "hira:a", correct: false, ms: 0, base: 2000 },
      T0,
    );
    s = nextStat(s, right("hira:a", 4000), T0);
    expect(s.miss).toBeCloseTo(0.21);
    expect(s.pace).toBe(2);
    s = nextStat(s, right("hira:a", 1000), T0);
    expect(s.pace).toBeCloseTo(1.55);
  });

  it("드릴 기록은 내보내고 들여와도 그대로다", () => {
    const d = applyDrillResult(learned(), "hand", right("hira:su", 1500), T0);
    expect(parseKanaData(serializeKanaData(d)).drills).toEqual(d.drills);
  });

  it("드릴 기록이 없던 옛 상태도 빈 기록으로 읽는다", () => {
    const { drills: _, ...old } = JSON.parse(
      serializeKanaData(emptyKanaData(T0)),
    );
    const json = JSON.stringify(old);
    expect(json).not.toContain("drills");
    expect(parseKanaData(json).drills).toEqual({ hand: {}, keys: {} });
  });
});

describe("요약", () => {
  it("맞힌 수·빛난 수·평균 시간·틀린 글자·목표에 견줘 느린 글자를 낸다", () => {
    const r = (id: CardId, correct: boolean, ms: number, goal = 2000) => ({
      id,
      correct,
      ms,
      base: goal,
      goal,
    });
    const s = summarize([
      r("hira:a", true, 1000),
      r("hira:i", true, 5000),
      r("hira:u", false, 3000),
      r("hira:e", true, 3000),
      r("hira:u", false, 3000),
    ]);
    expect(s).toEqual({
      total: 5,
      correct: 3,
      fast: 1,
      avgMs: 3000,
      missed: ["hira:u"],
      slowest: ["hira:i", "hira:e"],
    });
  });
});

describe("주소와 설정", () => {
  it("레슨 끝에서 온 주소는 그 레슨 범위의 짧은 판", () => {
    expect(parseDrillQuery("?lesson=d05")).toEqual({
      scope: { kind: "lesson", lessonId: "d05" },
      short: true,
      flow: false,
    });
    expect(parseDrillQuery("?lesson=zz")).toBeNull();
    expect(parseDrillQuery("?flow=1")).toMatchObject({
      scope: { kind: "auto" },
      flow: true,
    });
    expect(parseDrillQuery("")).toBeNull();
  });

  it("기억한 설정은 모르는 값을 버리고 읽는다", () => {
    const p = parsePrefs(
      JSON.stringify({
        mode: "hand",
        format: "count",
        scopeKind: "custom",
        custom: {
          scripts: ["kata", "xx"],
          rows: ["k", "zz"],
          dakuten: true,
          yoon: false,
        },
      }),
    );
    expect(p).toEqual({
      mode: "hand",
      format: "count",
      scopeKind: "custom",
      custom: {
        kind: "custom",
        scripts: ["kata"],
        rows: ["k"],
        dakuten: true,
        yoon: false,
      },
    });
    expect(parsePrefs("{깨진")).toMatchObject({
      mode: "keys",
      format: "timed",
    });
  });
});
