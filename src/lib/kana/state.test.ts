import { describe, expect, it } from "vitest";
import { DAY } from "./srs";
import {
  answer,
  completeLesson,
  dayKey,
  doneToday,
  emptyKanaData,
  introduce,
  MAX_CHECKS,
  markDone,
  pairKey,
  parseKanaData,
  recordBest,
  recordCheck,
  recordPairs,
  recordWrite,
  serializeKanaData,
  streak,
} from "./state";

// 2027-01-01 09:00 서울(테스트는 TZ=Asia/Seoul로 돈다)
const T0 = Date.UTC(2027, 0, 1, 0, 0, 0);

describe("상태 바꾸기", () => {
  it("글자를 들이면 카드가 생기고 이미 있는 카드는 그대로 둔다", () => {
    let d = introduce(emptyKanaData(), ["hira:a"], T0);
    d = answer(d, "hira:a", true, T0);
    const before = d.cards["hira:a"];
    d = introduce(d, ["hira:a", "hira:i"], T0 + 1000);
    expect(d.cards["hira:a"]).toBe(before);
    expect(d.cards["hira:i"]?.box).toBe(0);
  });

  it("바꿀 때마다 updatedAt과 공부한 날을 적는다", () => {
    const d = answer(emptyKanaData(), "hira:ka", false, T0);
    expect(d.updatedAt).toBe(T0);
    expect(d.days).toEqual(["2027-01-01"]);
    expect(d.cards["hira:ka"]?.lapses).toBe(1);
  });

  it("레슨을 다시 끝내도 처음 끝낸 시각을 지킨다", () => {
    let d = completeLesson(emptyKanaData(), "h1", T0);
    d = completeLesson(d, "h1", T0 + DAY);
    expect(d.lessons.h1).toBe(T0);
  });

  it("최고 기록은 더 좋을 때만 바뀐다(시간 기록은 작을수록 좋다)", () => {
    let r = recordBest(emptyKanaData(), "rush", 10, T0);
    expect(r.isNew).toBe(true);
    r = recordBest(r.data, "rush", 8, T0);
    expect(r).toMatchObject({ isNew: false, data: { bests: { rush: 10 } } });
    r = recordBest(r.data, "match", 30, T0, false);
    r = recordBest(r.data, "match", 25, T0, false);
    expect(r.data.bests.match).toBe(25);
  });
});

describe("streak", () => {
  it("오늘 안 했으면 어제까지 이어진 날을 센다", () => {
    const d = { ...emptyKanaData(), days: ["2026-12-30", "2026-12-31"] };
    expect(streak(d, T0)).toBe(2);
    expect(dayKey(T0)).toBe("2027-01-01");
  });

  it("하루라도 비면 끊긴다", () => {
    const d = { ...emptyKanaData(), days: ["2026-12-29", "2027-01-01"] };
    expect(streak(d, T0)).toBe(1);
  });
});

describe("내보내기·들여오기", () => {
  it("내보낸 JSON을 들여오면 같은 상태가 된다", () => {
    let d = introduce(emptyKanaData(), ["hira:a", "kata:fa"], T0);
    d = completeLesson(d, "d01", T0);
    d = recordBest(d, "rush", 12, T0).data;
    expect(parseKanaData(serializeKanaData(d))).toEqual(d);
  });

  it("모양이 틀린 JSON은 오류를 던진다", () => {
    expect(() => parseKanaData('{"version":2}')).toThrow();
    expect(() => parseKanaData("not json")).toThrow();
  });

  it("카드 상자 번호가 음수면 오류를 던진다", () => {
    const d = introduce(emptyKanaData(), ["hira:a"], T0);
    const card = d.cards["hira:a"];
    const json = serializeKanaData({
      ...d,
      cards: { "hira:a": { ...card, box: -1 } } as typeof d.cards,
    });
    expect(() => parseKanaData(json)).toThrow("cards.hira:a");
  });

  it("최고 기록이 숫자가 아니면 오류를 던진다", () => {
    const json = JSON.stringify({
      ...emptyKanaData(),
      bests: { rush: "12" },
    });
    expect(() => parseKanaData(json)).toThrow("bests.rush");
  });

  it("모르는 카드 id는 버린다", () => {
    const d = introduce(emptyKanaData(), ["hira:a"], T0);
    const json = serializeKanaData({
      ...d,
      cards: { ...d.cards, "hira:xx": d.cards["hira:a"] } as typeof d.cards,
    });
    expect(Object.keys(parseKanaData(json).cards)).toEqual(["hira:a"]);
  });

  it("써 보기 기록이 내보내기·들여오기를 거쳐도 남는다", () => {
    let d = recordWrite(emptyKanaData(), "hira:a", false, T0);
    d = recordWrite(d, "hira:a", true, T0 + 1000);
    const back = parseKanaData(serializeKanaData(d));
    expect(back.writes).toEqual({
      "hira:a": { done: 2, solo: 1, last: T0 + 1000 },
    });
    expect(back.days).toEqual(["2027-01-01"]);
  });

  it("써 보기가 생기기 전에 저장한 상태(writes 없음)도 읽는다", () => {
    const { writes: _, ...old } = emptyKanaData(T0);
    expect(parseKanaData(JSON.stringify(old)).writes).toEqual({});
  });

  it("기억 유지 기록이 생기기 전에 저장한 상태도 카드를 잃지 않고 빈 기록으로 읽는다", () => {
    const d = introduce(emptyKanaData(), ["hira:a"], T0);
    const { checks: _c, confusions: _f, pairs: _p, today: _t, ...old } = d;
    const back = parseKanaData(JSON.stringify(old));
    expect(back.cards).toEqual(d.cards);
    expect(back).toMatchObject({
      checks: [],
      confusions: {},
      pairs: {},
      today: { day: "", done: [] },
    });
  });

  it("주간 점검·헷갈린 짝·오늘 끝낸 단계가 내보내기·들여오기를 거쳐도 남는다", () => {
    let d = answer(emptyKanaData(), "hira:sa", false, T0, "hira:chi");
    d = recordCheck(
      d,
      { total: 20, correct: 18, ms: 61_000, missed: ["hira:sa", "hira:ne"] },
      "2026-12-28",
      T0,
    );
    d = recordPairs(d, "sa-chi-ki", ["hira:ki"], false, T0);
    const back = parseKanaData(serializeKanaData(d));
    expect(back.checks).toEqual([
      {
        at: T0,
        week: "2026-12-28",
        total: 20,
        correct: 18,
        ms: 61_000,
        missed: ["hira:sa", "hira:ne"],
      },
    ]);
    expect(back.confusions).toEqual({
      "hira:chi|hira:sa": { miss: 1, last: T0 },
    });
    expect(back.pairs).toEqual({ "sa-chi-ki": T0 });
    expect(back.today).toEqual({ day: "2027-01-01", done: ["check", "pairs"] });
  });

  it("헷갈린 기록 키가 모르는 카드면 버리고, 횟수가 숫자가 아니면 오류를 던진다", () => {
    const base = emptyKanaData(T0);
    const unknown = JSON.stringify({
      ...base,
      confusions: { "hira:xx|hira:sa": { miss: 1, last: T0 } },
    });
    expect(parseKanaData(unknown).confusions).toEqual({});
    const bad = JSON.stringify({
      ...base,
      confusions: { "hira:chi|hira:sa": { miss: "1", last: T0 } },
    });
    expect(() => parseKanaData(bad)).toThrow("confusions.hira:chi|hira:sa");
  });
});

describe("헷갈린 짝 기록", () => {
  it("틀리며 고른 글자를 주면 두 글자 짝의 헷갈린 횟수가 쌓인다(순서와 상관없이 같은 짝)", () => {
    let d = answer(emptyKanaData(), "hira:sa", false, T0, "hira:chi");
    d = answer(d, "hira:chi", false, T0 + 1000, "hira:sa");
    expect(d.confusions).toEqual({
      [pairKey("hira:sa", "hira:chi")]: { miss: 2, last: T0 + 1000 },
    });
  });

  it("맞혔거나 다른 글자 종류를 골랐으면 헷갈린 기록을 남기지 않는다", () => {
    let d = answer(emptyKanaData(), "hira:sa", true, T0, "hira:chi");
    d = answer(d, "hira:shi", false, T0, "kata:tsu");
    expect(d.confusions).toEqual({});
  });

  it("짝 연습을 모두 맞히면 그 묶음 글자끼리의 헷갈린 횟수를 하나 덜고, 0이 되면 지운다", () => {
    let d = answer(emptyKanaData(), "hira:sa", false, T0, "hira:chi");
    d = answer(d, "hira:sa", false, T0, "hira:chi");
    d = answer(d, "hira:ne", false, T0, "hira:re");
    const cards = ["hira:sa", "hira:chi", "hira:ki"] as const;
    d = recordPairs(d, "sa-chi-ki", cards, true, T0 + DAY);
    expect(d.confusions[pairKey("hira:sa", "hira:chi")]?.miss).toBe(1);
    d = recordPairs(d, "sa-chi-ki", cards, true, T0 + 2 * DAY);
    expect(Object.keys(d.confusions)).toEqual([pairKey("hira:ne", "hira:re")]);
  });

  it("짝 연습에서 틀린 것이 있으면 헷갈린 횟수를 덜지 않는다", () => {
    let d = answer(emptyKanaData(), "hira:sa", false, T0, "hira:chi");
    d = recordPairs(d, "sa-chi-ki", ["hira:sa", "hira:chi"], false, T0);
    expect(d.confusions[pairKey("hira:sa", "hira:chi")]?.miss).toBe(1);
  });
});

describe("오늘 끝낸 단계", () => {
  it("끝낸 단계는 그날만 남고 날이 바뀌면 비어 보인다", () => {
    const d = markDone(markDone(emptyKanaData(), "review", T0), "review", T0);
    expect([...doneToday(d, T0)]).toEqual(["review"]);
    expect([...doneToday(d, T0 + DAY)]).toEqual([]);
    const next = markDone(d, "pairs", T0 + DAY);
    expect(next.today).toEqual({ day: "2027-01-02", done: ["pairs"] });
  });

  it("주간 점검 기록은 최근 52번만 남긴다", () => {
    let d = emptyKanaData();
    for (let i = 0; i < MAX_CHECKS + 3; i++)
      d = recordCheck(
        d,
        { total: 10, correct: i % 10, ms: 1000, missed: [] },
        `w${i}`,
        T0 + i,
      );
    expect(d.checks).toHaveLength(52);
    expect(d.checks[0].week).toBe("w3");
  });
});
