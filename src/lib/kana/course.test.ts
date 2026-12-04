import { describe, expect, it } from "vitest";
import {
  canRead,
  learnedByDay,
  lectureOfDay,
  orderViolations,
  packDays,
  readableCurve,
  unit,
} from "./course";

describe("lectureOfDay", () => {
  it("1월 31일에 0~18강 19개를 고르게 나눈다(1일은 0강, 31일은 18강)", () => {
    expect(lectureOfDay(1)).toBe(0);
    expect(lectureOfDay(31)).toBe(18);
    expect(lectureOfDay(17)).toBe(9);
  });
});

describe("canRead", () => {
  const [day1, day2] = learnedByDay([
    { kind: "new", units: [unit("h-a"), unit("h-k")] },
    { kind: "new", units: [unit("k-a"), unit("k-chouon"), unit("h-sokuon")] },
  ]);

  it("배운 글자만으로 된 낱말은 읽고, 하나라도 모르면 못 읽는다", () => {
    expect(canRead("あかい", day1)).toBe(true);
    expect(canRead("あさ", day1)).toBe(false);
  });

  it("ー는 가타카나 장음 표시를 배워야, っ는 그 글자 종류의 촉음을 배워야 읽는다", () => {
    expect(canRead("アー", day1)).toBe(false);
    expect(canRead("アー", day2)).toBe(true);
    expect(canRead("かっこ", day2)).toBe(true);
    expect(canRead("アッ", day2)).toBe(false);
  });

  it("히라가나·가타카나가 섞인 낱말도 글자마다 본다", () => {
    expect(canRead("アかい", day2)).toBe(true);
    expect(canRead("アかい", day1)).toBe(false);
  });

  it("한자가 있으면 못 읽는다", () => {
    expect(canRead("赤い", day2)).toBe(false);
  });
});

describe("packDays", () => {
  it("하루 짐을 넘지 않게 묶고 점검일을 끼우며 마지막에 점검을 둔다", () => {
    const days = packDays(["h-a", "h-k", "h-s"], 3, 6);
    expect(
      days.map((d) =>
        d.kind === "check" ? "점검" : d.units.map((u) => u.id).join("+"),
      ),
    ).toEqual(["h-a", "h-k", "점검", "h-s", "점검"]);
  });
});

describe("orderViolations", () => {
  it("바탕 행보다 탁음을 먼저 배우면 어겼다고 한다", () => {
    expect(orderViolations(["h-g", "h-k"])).toEqual(["h-g"]);
    expect(orderViolations(["h-k", "h-g"])).toEqual([]);
  });
});

describe("readableCurve", () => {
  it("날마다 그날 들은 강의 가나 낱말 중 그날까지 배운 글자로 읽히는 비율을 낸다", () => {
    const days = [
      { kind: "new" as const, units: [unit("h-a")] },
      { kind: "new" as const, units: [unit("h-k")] },
    ];
    // 2일로 나누면 1일은 0강, 2일은 9강. 가짜 낱말: 한자 낱말은 분모에서 뺀다
    const words = (no: number) =>
      no === 0 ? ["あい", "いえ"] : ["あか", "こい", "さけ", "赤"];
    expect(readableCurve(days, words, 2)).toEqual([1, 2 / 3]);
  });

  it("그날 강에 가나 낱말이 없으면 null", () => {
    expect(readableCurve([], () => [], 1)).toEqual([null]);
  });
});
