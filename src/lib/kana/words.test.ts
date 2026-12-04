import { describe, expect, it } from "vitest";
import { ALL_CARD_IDS, cardChar } from "./data";
import type { Word } from "./lessons";
import { seededRng } from "./quiz";
import {
  blankedUnits,
  makeWordRound,
  readingHangul,
  wordsOfLessons,
} from "./words";

// 시험용 낱말(레슨 낱말 꼴을 따른 가짜 뜻)
const WORDS: Word[] = [
  { kana: "かさ", meaning: "뜻1" },
  { kana: "すし", meaning: "뜻2" },
  { kana: "ねこ", meaning: "뜻3" },
  { kana: "さかな", meaning: "뜻4" },
  { kana: "きって", meaning: "뜻5" },
  { kana: "コーヒー", meaning: "뜻6" },
];

describe("readingHangul", () => {
  it("가나 화면 소리(か는 '카')로 적고, ん은 받침 ㄴ, っ은 받침 ㅅ, ー는 그대로 둔다", () => {
    expect(readingHangul("かさ")).toBe("카사");
    expect(readingHangul("ほん")).toBe("혼");
    expect(readingHangul("きって")).toBe("킷테");
    expect(readingHangul("コーヒー")).toBe("코ー히ー");
    expect(readingHangul("きゃく")).toBe("캬쿠");
  });

  it("가나가 아닌 글자가 있으면 null", () => {
    expect(readingHangul("学生")).toBeNull();
    expect(readingHangul("~です")).toBeNull();
  });
});

describe("wordsOfLessons", () => {
  it("끝낸 레슨의 낱말만 낸다", () => {
    expect(wordsOfLessons(new Set())).toEqual([]);
    const h1 = wordsOfLessons(new Set(["d01"]));
    expect(h1.length).toBeGreaterThan(4);
    expect(wordsOfLessons(new Set(["d01", "d02"])).length).toBeGreaterThan(
      h1.length,
    );
  });
});

describe("makeWordRound", () => {
  it("빈칸 채우기와 읽는 법 고르기를 번갈아 내고, 보기마다 답이 하나 들어 있다", () => {
    const qs = makeWordRound(WORDS, ALL_CARD_IDS, seededRng(5), 6);
    expect(qs.map((q) => q.kind)).toEqual([
      "fill",
      "read",
      "fill",
      "read",
      "fill",
      "read",
    ]);
    for (const q of qs) {
      expect(q.choices.filter((c) => c === q.answer)).toHaveLength(1);
      expect(new Set<string>(q.choices).size).toBe(q.choices.length);
    }
  });

  it("빈칸의 답은 그 자리 글자다", () => {
    for (const q of makeWordRound(WORDS, ALL_CARD_IDS, seededRng(6), 6)) {
      if (q.kind !== "fill") continue;
      const units = blankedUnits(q.word, q.blank);
      const original = [...units];
      original[q.blank] = { text: cardChar(q.answer), blank: false };
      expect(original.map((u) => u.text).join("")).toBe(q.word.kana);
    }
  });

  it("읽을 수 있는 낱말이 4개보다 적으면 문제를 내지 않는다", () => {
    expect(
      makeWordRound(WORDS.slice(0, 3), ALL_CARD_IDS, seededRng(1)),
    ).toEqual([]);
  });
});
