import { describe, expect, it } from "vitest";
import type { Ilmuta } from "@/lib/textbook/schema";
import {
  dayReadWords,
  lectureReadable,
  lectureWordsUpTo,
} from "./lecture-words";
import { learnedThrough } from "./lessons";

// 교재 모양을 따른 가짜 교재: 강마다 단어 코너 하나(낱말은 가짜)
function fakeBook(words: Record<number, [string, string?][]>): Ilmuta {
  return {
    book: "ilmuta",
    extras: [],
    lessons: Object.entries(words).map(([no, ws]) => ({
      no: Number(no),
      title: `${no}`,
      lecture: { file: `${no}.mp3`, durationSec: 60 },
      examples: [
        {
          id: `${no}-2`,
          file: `${no}-2.mp3`,
          durationSec: 10,
          kind: "words" as const,
          sentences: ws.map(([ja, reading]) => ({
            ja,
            reading,
            ko: `뜻${ja}`,
          })),
        },
      ],
    })),
  } as Ilmuta;
}

const BOOK = fakeBook({
  1: [["あい"], ["かお"], ["山", "やま"], ["空"]],
  2: [["いえ"], ["さけ"], ["あい"]],
  3: [["ねこ"]],
});

describe("lectureWordsUpTo", () => {
  it("그 강까지 단어 코너의 가나로 읽히는 낱말을 뒤 강부터 모으고, 같은 가나는 한 번만", () => {
    const words = lectureWordsUpTo(BOOK, 2);
    expect(words.map((w) => [w.lecture, w.reading ?? w.ja])).toEqual([
      [2, "いえ"],
      [2, "さけ"],
      [2, "あい"],
      [1, "かお"],
      [1, "やま"],
    ]);
  });
});

describe("lectureReadable", () => {
  it("그날 강 낱말 중 그날까지 배운 글자로 읽히는 것을 고른다", () => {
    const words = lectureWordsUpTo(BOOK, 2);
    // d02까지: あ행·か행
    const stat = lectureReadable(words, 2, learnedThrough("d02"));
    expect(stat.total).toBe(3);
    expect(stat.readable.map((w) => w.ja)).toEqual(["いえ", "あい"]);
    expect(stat.earlier.map((w) => w.ja)).toEqual(["かお"]);
  });
});

describe("dayReadWords", () => {
  it("그날 강 낱말 → 앞 강 낱말 → 레슨 낱말 차례로, 교재 낱말엔 강 이름을 붙인다", () => {
    const stat = lectureReadable(
      lectureWordsUpTo(BOOK, 2),
      2,
      learnedThrough("d02"),
    );
    const words = dayReadWords(
      stat,
      [
        { kana: "あか", meaning: "빨강" },
        { kana: "いえ", meaning: "겹침" },
      ],
      4,
    );
    expect(words).toEqual([
      { kana: "いえ", meaning: "뜻いえ", from: "일무따 2강" },
      { kana: "あい", meaning: "뜻あい", from: "일무따 2강" },
      { kana: "かお", meaning: "뜻かお", from: "일무따 1강" },
      { kana: "あか", meaning: "빨강" },
    ]);
  });
});
