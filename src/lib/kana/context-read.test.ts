import { describe, expect, it } from "vitest";
import { type ContextWord, kanaFormOf, makeContextRead } from "./context-read";
import { seededRng } from "./quiz";

// 교재 낱말 모양(표기·읽는 법·뜻)을 따른 가짜 낱말
const W = (ja: string, reading: string | undefined, ko: string): ContextWord =>
  reading ? { ja, reading, ko } : { ja, ko };

const WORDS: ContextWord[] = [
  W("山田", "やまだ", "가짜1"),
  W("川", "かわ", "가짜2"),
  W("ノート", undefined, "가짜3"),
  W("はい", undefined, "가짜4"),
  W("空", "そら", "가짜5"),
  W("本日", undefined, "읽는 법 없음"),
];

describe("kanaFormOf", () => {
  it("읽는 법이 있으면 읽는 법, 없으면 가나뿐인 표기를 쓰고, 둘 다 아니면 null", () => {
    expect(kanaFormOf(WORDS[0])).toBe("やまだ");
    expect(kanaFormOf(WORDS[2])).toBe("ノート");
    expect(kanaFormOf(WORDS[5])).toBeNull();
  });
});

describe("makeContextRead", () => {
  it("가나로 읽을 수 있는 낱말만 내고, 보기 넷에 답이 하나 들어 있다", () => {
    const qs = makeContextRead(WORDS, seededRng(1));
    expect(qs.map((q) => q.kana).sort()).toEqual(
      ["かわ", "そら", "はい", "やまだ", "ノート"].sort(),
    );
    for (const q of qs) {
      expect(q.choices).toHaveLength(4);
      expect(q.choices.filter((c) => c === q.answer)).toHaveLength(1);
    }
  });

  it("같은 가나는 한 번만 낸다", () => {
    const qs = makeContextRead(
      [...WORDS, W("河", "かわ", "가짜6")],
      seededRng(2),
    );
    expect(qs.filter((q) => q.kana === "かわ")).toHaveLength(1);
  });

  it("읽을 낱말이 4개보다 적으면 문제를 내지 않는다", () => {
    expect(makeContextRead(WORDS.slice(0, 3), seededRng(3))).toEqual([]);
  });
});
