import { describe, expect, it } from "vitest";
import {
  outside,
  sentenceParts,
  shownText,
  spokenMeanings,
  spokenPart,
  spokenWords,
} from "./spoken-part";

// 교재 글이 아니라 모양만 같은 가짜 문장
const cue = (text: string, ...ja: string[]) => ({
  text,
  card: {
    sentences: ja.map((s) => ({ ja: s, ko: "뜻", ruby: [{ text: s }] })),
    whole: true,
    words: [],
  },
});

describe("지금 읽는 조각의 자리", () => {
  it("대사의 뒤 반만 읽었으면 그 자리를 돌려준다", () => {
    const ja = "ううん、山じゃない。川。";
    const part = spokenPart(cue("川", ja));
    expect(ja.slice(part?.start, part?.end)).toBe("川。");
  });

  it("앞 반만 읽었으면 쉼표까지 그 자리다", () => {
    const ja = "ヤマは、川は？";
    const part = spokenPart(cue("やまは。", ja));
    expect(ja.slice(part?.start, part?.end)).toBe("ヤマは、");
  });

  it("대사를 다 읽었으면(부호만 달라도) 없다", () => {
    expect(spokenPart(cue("山 川", "山、川。"))).toBeNull();
  });

  it("같은 말이 대사에 두 번 나오면 어느 쪽인지 몰라 없다", () => {
    expect(spokenPart(cue("山", "山と山。"))).toBeNull();
  });

  it("받아쓰기 표기가 달라 찾지 못하면 없다", () => {
    expect(spokenPart(cue("やま", "山と川。"))).toBeNull();
  });

  it("문장 여럿을 이어 읽은 줄은 나누지 않는다", () => {
    expect(spokenPart(cue("山", "山。", "川。"))).toBeNull();
  });
});

describe("문장이 여럿인 대사의 한 문장만 말한 줄", () => {
  // 교재 글이 아니라 모양만 같은 가짜 대사. 한자 읽는 법이 달려 있다
  const talk = (text: string) => ({
    kind: "subtitle" as const,
    start: 0,
    end: 1,
    lang: "ja" as const,
    text,
    card: {
      sentences: [
        {
          ja: "それは山じゃない。川の。",
          ko: "그건 산이 아니야. 강 거야.",
          ruby: [
            { text: "それは" },
            { text: "山", reading: "やま" },
            { text: "じゃない。" },
            { text: "川", reading: "かわ" },
            { text: "の。" },
          ],
        },
      ],
      whole: true,
      words: [],
    },
  });

  it("말하지 않은 문장은 글도 뜻도 보이지 않는다", () => {
    const cue = talk("それは山じゃない。");
    expect(shownText(cue)).toBe("それは山じゃない。");
    expect(spokenMeanings(cue)).toEqual(["그건 산이 아니야."]);
  });

  it("받아쓰기가 한자를 가나로 적어도 읽는 법으로 찾는다", () => {
    const cue = talk("かわの");
    expect(shownText(cue)).toBe("川の。");
    expect(spokenMeanings(cue)).toEqual(["강 거야."]);
  });

  it("두 문장을 다 말했으면 다 보인다", () => {
    const cue = talk("それは山じゃない 川の");
    expect(shownText(cue)).toBe("それは山じゃない。川の。");
    expect(spokenMeanings(cue)).toEqual(["그건 산이 아니야. 강 거야."]);
  });

  it("보이지 않는 문장에만 나오는 낱말 칩은 뺀다", () => {
    const words = [{ ja: "山" }, { ja: "川" }, { ja: "行く" }];
    expect(spokenWords(talk("それは山じゃない。"), words)).toEqual([
      { ja: "山" },
      { ja: "行く" },
    ]);
  });
});

describe("대사를 문장마다 나누기", () => {
  const split = (ja: string, ko: string) =>
    sentenceParts({ ja, ko })?.map((p) => [
      ja.slice(p.range.start, p.range.end),
      p.ko,
    ]) ?? null;

  it.each([
    {
      name: "문장 끝 부호",
      ja: "山だ。川は？",
      ko: "산이다. 강은?",
      want: [
        ["山だ。", "산이다."],
        ["川は？", "강은?"],
      ],
    },
    {
      name: "말끝을 흐린 곳",
      ja: "山は……川は？",
      ko: "산은… 강은?",
      want: [
        ["山は……", "산은…"],
        ["川は？", "강은?"],
      ],
    },
    {
      name: "뜻은 쉼표로 이은 문장",
      ja: "うん。山だ。",
      ko: "응, 산이다.",
      want: [
        ["うん。", "응,"],
        ["山だ。", "산이다."],
      ],
    },
    {
      name: "뜻에 덧붙은 상황 설명",
      ja: "山だ。川だ。",
      ko: "산이다. 강이다. (웃으며)",
      want: [
        ["山だ。", "산이다."],
        ["川だ。", "강이다. (웃으며)"],
      ],
    },
  ])("$name: 나눠 뜻과 짝짓는다", ({ ja, ko, want }) => {
    expect(split(ja, ko)).toEqual(want);
  });

  it("문장이 하나이거나 뜻을 같은 수로 나눌 수 없으면 나누지 않는다", () => {
    expect(split("山だ。", "산이다.")).toBeNull();
    expect(split("山だ。川だ。", "산과 강이다.")).toBeNull();
  });
});

describe("읽는 자리 밖인 글 조각", () => {
  it.each([
    { a: 0, b: 2, want: true },
    { a: 1, b: 3, want: false },
    { a: 2, b: 5, want: false },
    { a: 5, b: 6, want: true },
  ])("$a~$b → $want", ({ a, b, want }) => {
    expect(outside({ start: 2, end: 5 }, a, b)).toBe(want);
  });

  it("읽는 자리가 없으면 흐린 곳도 없다", () => {
    expect(outside(null, 0, 1)).toBe(false);
  });
});
