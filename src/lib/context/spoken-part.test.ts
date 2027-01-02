import { describe, expect, it } from "vitest";
import {
  joinedLines,
  onlySpokenSentences,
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

  it("한 문장의 짧은 토막만 말해도 그 말이 든 문장만 보인다", () => {
    const cue = talk("それは");
    expect(shownText(cue)).toBe("それは山じゃない。");
    expect(spokenMeanings(cue)).toEqual(["그건 산이 아니야."]);
  });

  it("짧은 토막이 두 문장에 다 들어 있으면 어느 쪽인지 몰라 다 보인다", () => {
    const ja = "あの山のそばにある木。あの川のそばにある家。";
    const cue = talk("そば");
    cue.card.sentences[0].ja = ja;
    cue.card.sentences[0].ruby = [{ text: ja }];
    expect(shownText(cue)).toBe(ja);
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

describe("대사 여럿을 이어 읽은 줄에서 말하지 않은 문장 빼기", () => {
  const sentence = (ja: string, ko: string) => ({
    ja,
    ko,
    ruby: [{ text: ja }],
  });
  const kept = (text: string, ...sentences: [string, string][]) =>
    onlySpokenSentences(text, {
      whole: true,
      sentences: sentences.map(([ja, ko]) => sentence(ja, ko)),
    }).sentences.map((s) => [s.ja, s.ko]);

  it.each([
    {
      name: "앞 대사의 앞 문장과 뒤 대사의 뒤 문장을 뺀다",
      text: "川は長い。そう、空は？",
      talk: [
        ["山は高い。川は長い。", "산은 높아. 강은 길어."],
        ["そう。空は？海は？", "그래. 하늘은? 바다는?"],
      ],
      want: [
        ["川は長い。", "강은 길어."],
        ["そう。空は？", "그래. 하늘은?"],
      ],
    },
    {
      name: "쉼표 앞까지만 말했으면 거기까지다",
      text: "山は高い? うん",
      talk: [
        ["山は高い？", "산은 높아?"],
        ["うん、とても高い。", "응, 아주 높아."],
      ],
      want: [
        ["山は高い？", "산은 높아?"],
        ["うん、", "응,"],
      ],
    },
    {
      name: "받아쓰기가 빠뜨리는 머뭇거림은 남긴다",
      text: "山はどこですか、はい",
      talk: [
        ["あのう、山はどこですか。", "저, 산은 어디예요?"],
        ["はい。", "네."],
      ],
      want: [
        ["あのう、山はどこですか。", "저, 산은 어디예요?"],
        ["はい。", "네."],
      ],
    },
    {
      name: "대사 속 낱말이 따로 또 붙은 것은 한 번만 보인다",
      text: "山は高い? 川",
      talk: [
        ["空は？山は高い？", "하늘은? 산은 높아?"],
        ["山", "산"],
        ["川", "강"],
      ],
      want: [
        ["山は高い？", "산은 높아?"],
        ["川", "강"],
      ],
    },
    {
      name: "들은 글이 카드와 닮지 않았으면 손대지 않는다",
      text: "ねこがいる",
      talk: [
        ["山は高い。", "산은 높아."],
        ["川は長い。", "강은 길어."],
      ],
      want: [
        ["山は高い。", "산은 높아."],
        ["川は長い。", "강은 길어."],
      ],
    },
  ] as {
    name: string;
    text: string;
    talk: [string, string][];
    want: [string, string][];
  }[])("$name", ({ text, talk, want }) => {
    expect(kept(text, ...talk)).toEqual(want);
  });
});

describe("이어 읽은 줄에 빠진 앞뒤 대사 채우기", () => {
  const script = [
    ["え？ 山は高い？", "어? 산은 높아?"],
    ["うん。川は長くて、とてもきれい。", "응. 강은 길고 아주 예뻐."],
    ["そう。", "그래."],
    ["空は？", "하늘은?"],
  ].map(([ja, ko]) => ({ ja, ko, ruby: [{ text: ja }] }));
  const shown = (text: string, at: number) => {
    const card = { whole: true, sentences: [script[at]] };
    const lines = joinedLines(text, card, script);
    return (
      lines &&
      onlySpokenSentences(text, { ...card, sentences: lines }, true)
        .sentences.map((s) => s.ja)
        .join("/")
    );
  };

  it("앞사람이 대사의 뒤 문장만 말했으면 그 문장을 앞에 붙인다", () => {
    expect(shown("山は高い うん川は長くてとてもきれい", 1)).toBe(
      "山は高い？/うん。川は長くて、とてもきれい。",
    );
  });

  it("뒷사람의 짧은 대답도 붙인다", () => {
    expect(shown("うん川は長くてとてもきれい そう", 1)).toBe(
      "うん。川は長くて、とてもきれい。/そう。",
    );
  });

  it("한 사람 말만 들렸으면 붙이지 않는다", () => {
    expect(shown("うん川は長くてとてもきれいー", 1)).toBeNull();
  });

  it("긴 대사에서 한 마디만 들렸으면 짧은 이웃 대사를 붙이지 않는다", () => {
    expect(shown("ええ", 1)).toBeNull();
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
      name: "문장 사이 빈칸은 뒤 문장에 넣지 않는다",
      ja: "山は？ 川だ。",
      ko: "산은? 강이다.",
      want: [
        ["山は？", "산은?"],
        ["川だ。", "강이다."],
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
