import { describe, expect, it } from "vitest";
import {
  matchesNumber,
  matchesRule,
  normalizeReading,
  readByRule,
  readDay,
  readHour,
  readMinute,
  readMonth,
  readNumber,
} from "./numbers";

describe("readNumber", () => {
  it("한 자리와 십 단위를 읽는다", () => {
    expect(readNumber(4)).toBe("よん");
    expect(readNumber(9)).toBe("きゅう");
    expect(readNumber(10)).toBe("じゅう");
    expect(readNumber(58)).toBe("ごじゅうはち");
  });

  it("백 자리의 소리 바뀜(さんびゃく·ろっぴゃく·はっぴゃく)을 따른다", () => {
    expect(readNumber(100)).toBe("ひゃく");
    expect(readNumber(300)).toBe("さんびゃく");
    expect(readNumber(600)).toBe("ろっぴゃく");
    expect(readNumber(800)).toBe("はっぴゃく");
    expect(readNumber(105)).toBe("ひゃくご");
  });

  it("천 자리의 소리 바뀜(さんぜん·はっせん)을 따르고 1000은 せん이다", () => {
    expect(readNumber(1000)).toBe("せん");
    expect(readNumber(3000)).toBe("さんぜん");
    expect(readNumber(8000)).toBe("はっせん");
    expect(readNumber(3675)).toBe("さんぜんろっぴゃくななじゅうご");
  });

  it("만 단위는 いちまん부터 세고 1000만은 いっせんまん이다", () => {
    expect(readNumber(10000)).toBe("いちまん");
    expect(readNumber(14910)).toBe("いちまんよんせんきゅうひゃくじゅう");
    expect(readNumber(1_000_000)).toBe("ひゃくまん");
    expect(readNumber(10_000_000)).toBe("いっせんまん");
  });

  it("억 단위도 읽고 1000억은 いっせんおく이다", () => {
    expect(readNumber(100_000_000)).toBe("いちおく");
    expect(readNumber(100_000_000_000)).toBe("いっせんおく");
    expect(readNumber(120_003_000)).toBe("いちおくにせんまんさんぜん");
  });

  it("범위 밖 수는 던진다", () => {
    expect(() => readNumber(-1)).toThrow(RangeError);
    expect(() => readNumber(1.5)).toThrow(RangeError);
  });
});

describe("수에 붙는 말의 읽기", () => {
  it("시는 4 よじ·7 しちじ·9 くじ로 읽는다", () => {
    expect([4, 7, 9, 12].map(readHour)).toEqual([
      "よじ",
      "しちじ",
      "くじ",
      "じゅうにじ",
    ]);
  });

  it("분은 끝자리에 따라 ぷん과 ふん이 갈린다", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(readMinute)).toEqual([
      "いっぷん",
      "にふん",
      "さんぷん",
      "よんぷん",
      "ごふん",
      "ろっぷん",
      "ななふん",
      "はっぷん",
      "きゅうふん",
      "じゅっぷん",
    ]);
    expect(readMinute(30)).toBe("さんじゅっぷん");
    expect(readMinute(45)).toBe("よんじゅうごふん");
  });

  it("월은 4 しがつ·7 しちがつ·9 くがつ로 읽는다", () => {
    expect([4, 7, 9, 11].map(readMonth)).toEqual([
      "しがつ",
      "しちがつ",
      "くがつ",
      "じゅういちがつ",
    ]);
  });

  it("날짜는 1~10·14·20·24일만 고유어로 읽고 나머지는 にち를 붙인다", () => {
    expect([1, 8, 10, 14, 20, 24].map(readDay)).toEqual([
      "ついたち",
      "ようか",
      "とおか",
      "じゅうよっか",
      "はつか",
      "にじゅうよっか",
    ]);
    expect([11, 17, 19, 30].map(readDay)).toEqual([
      "じゅういちにち",
      "じゅうしちにち",
      "じゅうくにち",
      "さんじゅうにち",
    ]);
  });

  it("규칙 대조는 시·분·날짜에서 다른 소리를 맞다고 보지 않는다", () => {
    expect(matchesRule("hour", 4, "よじ")).toBe(true);
    expect(matchesRule("hour", 4, "よんじ")).toBe(false);
    expect(matchesRule("minute", 8, "はちふん")).toBe(false);
    expect(matchesRule("day", 1, "いちにち")).toBe(false);
    expect(readByRule("day", 2)).toBe("ふつか");
  });
});

describe("matchesNumber", () => {
  it("4·7·9의 다른 소리도 맞다고 본다", () => {
    expect(matchesNumber(4, "し")).toBe(true);
    expect(matchesNumber(7, "しち")).toBe(true);
    expect(matchesNumber(9, "く")).toBe(true);
  });

  it("끝자리 4·7·9가 붙은 큰 수도 다른 소리를 맞다고 본다", () => {
    expect(matchesNumber(14, "じゅうし")).toBe(true);
    expect(matchesNumber(27, "にじゅうしち")).toBe(true);
    expect(matchesNumber(29, "にじゅうく")).toBe(true);
    expect(matchesNumber(40, "しじゅう")).toBe(false);
  });

  it("두 소리를 이어 읽은 줄은 나눈 소리가 모두 맞아야 한다", () => {
    expect(matchesNumber(4, "よん・し")).toBe(true);
    expect(matchesNumber(0, "ゼロ・れい")).toBe(true);
    expect(matchesNumber(4, "よん・しち")).toBe(false);
  });

  it("소리 바뀜을 놓친 읽기는 틀리다고 본다", () => {
    expect(matchesNumber(300, "さんひゃく")).toBe(false);
    expect(matchesNumber(600, "ろくひゃく")).toBe(false);
    expect(matchesNumber(8000, "はちせん")).toBe(false);
  });

  it("가타카나·띄어쓰기·문장 부호는 무시하고 견준다", () => {
    expect(normalizeReading("サンビャク。")).toBe("さんびゃく");
    expect(matchesNumber(300, "さん びゃく")).toBe(true);
    expect(matchesNumber(0, "ゼロ")).toBe(true);
  });
});
