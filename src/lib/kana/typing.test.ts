import { describe, expect, it } from "vitest";
import { LESSON_BY_ID, LESSONS } from "./lessons";
import { seededRng } from "./quiz";
import { kanaToRomaji, romajiToKana, scriptOf } from "./text";
import {
  pickTypeWords,
  rulesBefore,
  rulesOfLesson,
  showKeys,
  showKeysButton,
  TYPE_SIZE,
  TYPING_RULES,
  typeHintFor,
  usesRule,
} from "./typing";

const lesson = (id: string) => {
  const l = LESSON_BY_ID.get(id);
  if (!l) throw new Error(id);
  return l;
};
const typed = (keys: string, kana: string) =>
  romajiToKana(keys, scriptOf(kana), true);
const newDays = LESSONS.filter((l) => l.kind === "new");

describe("입력 규칙 보기의 키를 그대로 치면", () => {
  it("보기마다 적힌 가나가 나온다(잘못 친 보기도 화면에 적은 그 가나가 나온다)", () => {
    const off = TYPING_RULES.flatMap((r) => r.examples).filter(
      (ex) => typed(ex.keys, ex.kana) !== ex.kana,
    );
    expect(off).toEqual([]);
  });
});

describe("로마자 → 가나 경계", () => {
  it("ん 뒤에 y·모음이 오면 nn이어야 ん이 되고 n 하나면 다른 글자가 된다", () => {
    expect(romajiToKana("honnya", "hira", true)).toBe("ほんや");
    expect(romajiToKana("honya", "hira", true)).toBe("ほにゃ");
    expect(romajiToKana("tenninn", "hira", true)).toBe("てんいん");
    expect(romajiToKana("teninn", "hira", true)).toBe("てにん");
  });

  it("다른 자음 앞의 n 하나와 끝의 nn은 ん이 된다", () => {
    expect(romajiToKana("sanpo", "hira", true)).toBe("さんぽ");
    expect(romajiToKana("nihonn", "hira", true)).toBe("にほん");
  });

  it("자음을 두 번 치면 작은 っ가 되고 xtu·ltu는 っ 하나만 된다", () => {
    expect(romajiToKana("gakkou", "hira", true)).toBe("がっこう");
    expect(romajiToKana("kocchi", "hira", true)).toBe("こっち");
    expect(romajiToKana("ltu", "hira", true)).toBe("っ");
  });

  it("요음은 sya·tyo 같은 다른 철자로도 된다", () => {
    expect(romajiToKana("syasinn", "hira", true)).toBe("しゃしん");
    expect(romajiToKana("otya", "hira", true)).toBe("おちゃ");
  });

  it("가타카나 낱말의 '-'는 ー가 되고 la·xi는 작은 ァ·ィ가 된다", () => {
    expect(romajiToKana("ra-menn", "kata", true)).toBe("ラーメン");
    expect(romajiToKana("fula", "kata", true)).toBe("ファ");
    expect(romajiToKana("texi", "kata", true)).toBe("ティ");
  });
});

describe("힌트 철자", () => {
  it("과정의 모든 레슨 낱말은 힌트 철자를 그대로 치면 그 낱말이 된다", () => {
    const broken = LESSONS.flatMap((l) => l.words)
      .map((w) => w.kana)
      .filter((k) => typed(kanaToRomaji(k, true), k) !== k);
    expect(broken).toEqual([]);
  });
});

describe("레슨마다 가르치는 입력 규칙", () => {
  it("わ행 날(10일째)은 ん과 を를 가르친다", () => {
    expect(rulesOfLesson(lesson("d10")).map((r) => r.id)).toEqual(["n", "wo"]);
  });

  it("가타카나 첫날(16일째)은 가타카나 바꾸기와 장음 ー를 가르친다", () => {
    expect(rulesOfLesson(lesson("d16")).map((r) => r.id)).toEqual([
      "katakana",
      "chouon",
    ]);
  });

  it("모든 규칙은 과정의 어느 레슨에서 한 번 나온다", () => {
    const taught = LESSONS.flatMap(rulesOfLesson).map((r) => r.id);
    expect(taught.sort()).toEqual(TYPING_RULES.map((r) => r.id).sort());
  });

  it("지난 규칙은 그 레슨 앞날까지 배운 것만이다", () => {
    expect(rulesBefore(LESSONS, "d10").map((r) => r.id)).toEqual([
      "romaji",
      "shi",
      "chi-tsu",
      "fu",
    ]);
    expect(rulesBefore(LESSONS, "d01")).toEqual([]);
  });
});

describe("낱말이 규칙을 쓰는지", () => {
  const rule = (id: string) => {
    const r = TYPING_RULES.find((x) => x.id === id);
    if (!r) throw new Error(id);
    return r;
  };

  it("소리·표시·글자 종류로 알아본다", () => {
    expect(usesRule("ほんをよむ", rule("wo"))).toBe(true);
    expect(usesRule("ほし", rule("wo"))).toBe(false);
    expect(usesRule("きって", rule("sokuon"))).toBe(true);
    expect(usesRule("しゃしん", rule("yoon"))).toBe(true);
    expect(usesRule("ココア", rule("katakana"))).toBe(true);
    expect(usesRule("カフェ", rule("ext"))).toBe(true);
  });

  it("히라가나 긴 소리는 모음이 겹친 낱말만이다", () => {
    expect(usesRule("おとうさん", rule("hira-long"))).toBe(true);
    expect(usesRule("きって", rule("hira-long"))).toBe(false);
  });
});

describe("입력 단계 낱말 고르기", () => {
  it("わ행 날은 하나뿐인 を 낱말과 ん 낱말을 꼭 넣어 세 개를 고른다", () => {
    const words = pickTypeWords(lesson("d10"), seededRng(1)).map((w) => w.kana);
    expect(words).toHaveLength(3);
    expect(words).toContain("ほんをよむ");
    expect(words.some((k) => k.includes("ん"))).toBe(true);
  });

  it("わ행 날은 어느 씨앗에서도 を 낱말(ほんをよむ)과 그와 다른 ん 낱말을 함께 고른다", () => {
    const short: number[] = [];
    for (let seed = 1; seed <= 60; seed++) {
      const words = pickTypeWords(lesson("d10"), seededRng(seed)).map(
        (w) => w.kana,
      );
      const otherN = words.filter(
        (k) => k !== "ほんをよむ" && k.includes("ん"),
      );
      if (!words.includes("ほんをよむ") || otherN.length === 0)
        short.push(seed);
    }
    expect(short).toEqual([]);
  });

  it("모든 새 글자 날, 여러 씨앗에서 그날 새 규칙마다 그 규칙을 쓰는 낱말이 하나 이상 있다", () => {
    const missing: string[] = [];
    for (const l of newDays) {
      for (let seed = 1; seed <= 20; seed++) {
        const words = pickTypeWords(l, seededRng(seed));
        expect(new Set(words).size).toBe(TYPE_SIZE);
        for (const r of rulesOfLesson(l)) {
          if (r.id === "romaji") continue;
          if (!words.some((w) => usesRule(w.kana, r)))
            missing.push(`${l.id}:${r.id}:${seed}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("고른 낱말은 그 레슨 낱말 안에서만 나온다", () => {
    const l = lesson("d05");
    for (const w of pickTypeWords(l, seededRng(3)))
      expect(l.words).toContain(w);
  });

  it("규칙이 없는 날은 그날 새 글자가 든 낱말을 먼저 고른다", () => {
    // 2일째 か행 낱말 9개 가운데 あ행만으로 된 것이 없어도, 고른 셋에는 늘 か행 글자가 든다
    const l = lesson("d02");
    for (let seed = 1; seed <= 10; seed++) {
      const words = pickTypeWords(l, seededRng(seed)).map((w) => w.kana);
      expect(words.every((k) => /[かきくけこ]/.test(k))).toBe(true);
    }
  });
});

describe("로마자 힌트 줄이기", () => {
  it("1주는 늘 보이고, 2주는 틀릴 때만, 3주부터 숨긴다", () => {
    expect([1, 7, 8, 14, 15, 24].map((d) => typeHintFor(d, false))).toEqual([
      "always",
      "always",
      "after-miss",
      "after-miss",
      "on-request",
      "on-request",
    ]);
  });

  it("그날 새 입력 규칙을 쓰는 낱말은 한 단계 쉽게 둔다", () => {
    expect(typeHintFor(10, true)).toBe("always");
    expect(typeHintFor(15, true)).toBe("after-miss");
    expect(typeHintFor(3, true)).toBe("always");
  });

  it("틀릴 때만 단계는 한 번 틀리면 철자가 저절로 보인다", () => {
    expect(showKeys("after-miss", 0, false)).toBe(false);
    expect(showKeys("after-miss", 1, false)).toBe(true);
    expect(showKeysButton("after-miss", 0, false)).toBe(false);
  });

  it("숨김 단계는 틀린 뒤 단추가 나오고, 눌러야 철자가 보인다", () => {
    expect(showKeysButton("on-request", 0, false)).toBe(false);
    expect(showKeysButton("on-request", 1, false)).toBe(true);
    expect(showKeys("on-request", 1, false)).toBe(false);
    expect(showKeys("on-request", 1, true)).toBe(true);
    expect(showKeysButton("on-request", 1, true)).toBe(false);
  });

  it("늘 보임 단계는 처음부터 철자가 보이고 단추가 없다", () => {
    expect(showKeys("always", 0, false)).toBe(true);
    expect(showKeysButton("always", 0, false)).toBe(false);
  });
});
