import { describe, expect, it } from "vitest";
import { wordPictureId } from "@/lib/pictures";
import {
  buildCards,
  type CardSource,
  candidateForms,
  findWords,
  heardLineWorthShowing,
  reviewedCard,
  wordLineMatcher,
} from "./cards";
import { EMOJI } from "./emoji";

// 교재 문장이 아니라 모양만 같은 가짜 문장을 쓴다(저장소 규칙)

const source: CardSource = {
  sentences: [
    { ja: "山は高い。", ko: "산은 높아." },
    { ja: "山は高い。", ko: "산은 높아.", speaker: "A" },
    { ja: "山", ko: "산", reading: "やま" },
    { ja: "うん。今日は山へ行く。", ko: "응. 오늘은 산에 가." },
  ],
  glossary: { 山: "やま", 今日: "きょう", 高い: "たかい" },
  words: [
    { ja: "山", reading: "やま", ko: "산" },
    { ja: "今日", reading: "きょう", ko: "오늘" },
    { ja: "は", ko: "는" },
  ],
};

const ja = (text: string) => ({ text, lang: "ja" as const });
const ko = (text: string) => ({ text, lang: "ko" as const });

describe("낱말 하나만 있는 줄", () => {
  const words = [
    { ja: "山", reading: "やま", ko: "산" },
    { ja: "高い", reading: "たかい", ko: "높다" },
    { ja: "雨", reading: "あめ", ko: "비" },
  ];
  const lineWord = wordLineMatcher(words, [words[2]]);

  it("표기가 낱말 하나면 그 낱말", () => {
    expect(lineWord("山。")?.ja).toBe("山");
  });

  it("세 글자 이상 읽는 법으로 적은 줄도 그 낱말", () => {
    expect(lineWord("たかい")?.ja).toBe("高い");
  });

  it("두 글자 읽는 법은 익히는 낱말일 때만, 가타카나로 적었으면 보지 않는다", () => {
    expect(lineWord("あめ")?.ja).toBe("雨");
    expect(lineWord("アメ")).toBeNull();
    expect(lineWord("やま")).toBeNull();
  });

  it("읽는 법이 같은 낱말이 둘이면 가나로 적힌 줄은 어느 낱말인지 고르지 않는다", () => {
    const twins = [
      { ja: "暑い", reading: "あつい", ko: "덥다" },
      { ja: "熱い", reading: "あつい", ko: "뜨겁다" },
    ];
    const twinLine = wordLineMatcher(twins, twins);
    expect(twinLine("あつい")).toBeNull();
    expect(twinLine("暑い")?.ko).toBe("덥다");
  });

  it("낱말에 조사가 붙은 줄은 낱말 줄이 아니다(조사가 사라지지 않게)", () => {
    expect(lineWord("山が")).toBeNull();
  });

  it("낱말 줄은 받아쓰기 대신 낱말 카드(구간 전체)로 보인다", () => {
    const card = buildCards([ja("たかい")], {
      sentences: [],
      glossary: {},
      words,
    })["0"];
    expect(card.whole).toBe(true);
    expect(card.sentences.map((s) => [s.ja, s.ko])).toEqual([["高い", "높다"]]);
  });
});

describe("소책자 문장 카드", () => {
  it("일본어 구간을 맞춘 소책자 문장과 읽는 법·뜻으로 카드를 만든다", () => {
    const cards = buildCards([ko("설명"), ja("山は高い")], source);
    expect(Object.keys(cards)).toEqual(["1"]);
    expect(cards["1"].sentences).toEqual([
      {
        ja: "山は高い。",
        ko: "산은 높아.",
        ruby: [
          { text: "山", reading: "やま" },
          { text: "は" },
          { text: "高", reading: "たか" },
          { text: "い。" },
        ],
      },
    ]);
    expect(cards["1"].whole).toBe(true);
  });

  it("단어 코너 낱말은 그 낱말의 읽는 법을 달고, 낱말 칸에 다시 두지 않는다", () => {
    const card = buildCards([ja("山")], source)["0"];
    expect(card.sentences[0].ruby).toEqual([{ text: "山", reading: "やま" }]);
    expect(card.words).toEqual([]);
  });

  it("짧은 맞장구가 앞에 붙은 줄도 통째로 맞춰 구간 전체 카드로 만든다", () => {
    const card = buildCards([ja("うん。今日は山へ行く")], source)["0"];
    expect(card.whole).toBe(true);
    expect(card.sentences.map((s) => s.ja)).toEqual(["うん。今日は山へ行く。"]);
  });

  it("가나로 받아 적은 구간도 읽는 법으로 맞춘다", () => {
    expect(buildCards([ja("やまはたかい")], source)["0"].sentences[0].ja).toBe(
      "山は高い。",
    );
  });

  it("한 항목 속 긴 문장 하나만 읽어도 그 항목을 띄운다", () => {
    expect(
      buildCards([ja("今日は山へ行く")], source)["0"].sentences[0].ko,
    ).toBe("응. 오늘은 산에 가.");
  });

  it("일부 조각만 맞추면 whole이 false이고 못 맞춘 조각의 낱말을 찾는다", () => {
    const card = buildCards(
      [ja("山は高い。今日はまったくべつのはなし。")],
      source,
    )["0"];
    expect(card.whole).toBe(false);
    expect(card.sentences.map((s) => s.ja)).toEqual(["山は高い。"]);
    expect(card.words.map((w) => w.ja)).toEqual(["山", "今日"]);
  });

  it("구체적인 낱말 카드에는 그림을 붙이고, 그림이 없는 낱말은 그대로 둔다", () => {
    const card = buildCards([ja("山は高い。意味はまったくべつのはなし。")], {
      ...source,
      words: [...source.words, { ja: "意味", reading: "いみ", ko: "뜻" }],
    })["0"];
    expect(card.words).toEqual([
      { ja: "山", reading: "やま", ko: "산", picture: "mountain" },
      { ja: "意味", reading: "いみ", ko: "뜻" },
    ]);
  });

  it("그린 그림이 없는 낱말에는 그림 문자를 붙인다", () => {
    // 그림이 늘어도 깨지지 않게, 그린 그림이 없는 그림 문자 낱말을 골라 본다
    const word = Object.keys(EMOJI).find(
      (w) => [...w].length >= 2 && !wordPictureId(w),
    ) as string;
    const card = buildCards([ja(`${word}はまったくべつのはなし。`)], {
      ...source,
      words: [{ ja: word, ko: "뜻" }],
    })["0"];
    expect(card.words).toEqual([{ ja: word, ko: "뜻", emoji: EMOJI[word] }]);
  });

  it("그린 그림이 있는 낱말에는 그림 문자 대신 그림 id를 붙인다", () => {
    const card = buildCards([ja("傘はどこ")], {
      ...source,
      words: [{ ja: "傘", reading: "かさ", ko: "우산" }],
    })["0"];
    expect(card.words).toEqual([
      { ja: "傘", reading: "かさ", ko: "우산", picture: "m01-umbrella" },
    ]);
  });

  it("맞춘 문장도 아는 낱말도 없으면 카드를 두지 않는다", () => {
    expect(buildCards([ja("まったくべつのはなし")], source)).toEqual({});
  });

  it("한국어 구간에는 카드를 두지 않는다", () => {
    expect(buildCards([ko("山は高い")], source)).toEqual({});
  });

  it("소책자 문장 카드에는 출처 필드를 두지 않는다(일무따 카드가 그대로)", () => {
    expect(buildCards([ja("山は高い")], source)["0"]).not.toHaveProperty(
      "origin",
    );
  });
});

describe("받아 적은 글 카드", () => {
  const fromTranscript: CardSource = { ...source, origin: "transcript" };

  it("자막 짝으로 맞춘 문장 카드는 출처를 transcript로 표시한다", () => {
    expect(buildCards([ja("山は高い")], fromTranscript)["0"].origin).toBe(
      "transcript",
    );
  });

  it("문장 없이 낱말만 붙은 카드는 출처를 표시하지 않는다", () => {
    const card = buildCards([ja("今日のはなし")], fromTranscript)["0"];
    expect(card.sentences).toEqual([]);
    expect(card).not.toHaveProperty("origin");
  });
});

describe("소리가 같은 다른 낱말 문장", () => {
  const glossary = { 暑: "あつ", 熱: "あつ", 雨: "あめ", 飴: "あめ" };
  const heat = { ja: "熱い", ko: "뜨겁다", reading: "あつい" };
  const warm = { ja: "暑い", ko: "덥다", reading: "あつい" };
  const rain = { ja: "雨", ko: "비", reading: "あめ" };
  const candy = { ja: "飴", ko: "사탕", reading: "あめ" };
  const first = (cards: ReturnType<typeof buildCards>, i: number) =>
    cards[String(i)]?.sentences.map((s) => s.ja) ?? null;

  it("옆 한국어 줄이 없으면 받아 적은 한자와 같은 낱말을 고른다", () => {
    const cards = buildCards([ja("暑い")], {
      sentences: [heat, warm],
      glossary,
      words: [],
    });
    expect(first(cards, 0)).toEqual(["暑い"]);
  });

  it("받아 적은 한자보다 옆 한국어 줄 뜻에 맞는 낱말을 고른다", () => {
    const cards = buildCards([ko("사탕"), ja("雨。")], {
      sentences: [rain, candy],
      glossary,
      words: [],
    });
    expect(first(cards, 1)).toEqual(["飴"]);
  });

  it("옆 한국어 줄이 받아쓰기 오타여도 자모 하나씩만 다르면 그 뜻의 낱말을 고른다", () => {
    const cards = buildCards([ja("開く。"), ko("속 아니 비다")], {
      sentences: [
        { ja: "開く", ko: "열다", reading: "あく" },
        { ja: "空く", ko: "(속, 안이)비다", reading: "あく" },
      ],
      glossary: { 開: "あ", 空: "あ" },
      words: [],
    });
    expect(first(cards, 0)).toEqual(["空く"]);
  });

  it("낱말 목록 차례로 같은 소리 낱말을 고른다(뒤 낱말 바로 앞, 앞 낱말 바로 뒤)", () => {
    const list = [
      heat,
      { ja: "冷たい", ko: "차갑다", reading: "つめたい" },
      warm,
      { ja: "寒い", ko: "춥다", reading: "さむい" },
    ];
    const cards = buildCards(
      [ja("暑い"), ja("冷たい"), ja("暑い"), ja("寒い")],
      {
        sentences: list,
        glossary: { ...glossary, 冷: "つめ", 寒: "さむ" },
        words: [],
      },
    );
    expect(first(cards, 0)).toEqual(["熱い"]);
    expect(first(cards, 2)).toEqual(["暑い"]);
  });

  it("옆 일본어 줄에 나온 한자로 같은 소리 낱말을 고른다", () => {
    const cards = buildCards([ja("雨です"), ja("この飴は甘いです")], {
      sentences: [
        { ja: "飴です。", ko: "사탕이에요.", reading: "あめです" },
        { ja: "雨です。", ko: "비예요.", reading: "あめです" },
      ],
      glossary: { ...glossary, 甘: "あま" },
      words: [],
    });
    expect(first(cards, 0)).toEqual(["飴です。"]);
  });

  it("가나로만 적혀 같은 소리 낱말 둘과 같고 옆 줄로 가를 수 없으면 붙이지 않는다", () => {
    const cards = buildCards([ja("あつい")], {
      sentences: [heat, warm],
      glossary,
      words: [],
    });
    expect(first(cards, 0)).toBeNull();
  });

  it("한자가 다른 같은 소리 문장이 하나뿐이고 옆 한국어 줄이 없으면 받아쓰기 한자 오타로 보고 그 문장을 둔다", () => {
    const cards = buildCards([ja("こんにちは"), ja("雨ですか")], {
      sentences: [{ ja: "飴ですか。", ko: "사탕이요?", reading: "あめですか" }],
      glossary,
      words: [],
    });
    expect(first(cards, 1)).toEqual(["飴ですか。"]);
  });

  it("한자가 다른 같은 소리 낱말 하나뿐이고 옆 한국어 줄 뜻이 맞지 않으면 붙이지 않는다", () => {
    const cards = buildCards([ja("暑い"), ko("덥다")], {
      sentences: [heat],
      glossary,
      words: [],
    });
    expect(first(cards, 0)).toBeNull();
  });
});

describe("받아쓰기가 낱말을 크게 틀린 줄", () => {
  const scolded: CardSource = {
    sentences: [
      { ja: "父にきのうしかられました。", ko: "아버지에게 어제 혼났어요." },
    ],
    glossary: { 父: "ちち" },
    words: [],
  };
  const shownJa = (cards: ReturnType<typeof buildCards>, i: number) =>
    cards[String(i)]?.sentences.map((s) => s.ja) ?? null;

  it("한자가 어긋나도 옆 한국어 줄이 그 문장 뜻이면 그 문장을 붙인다", () => {
    const cards = buildCards(
      [ja("竹田さにきのうしかられました"), ko("아버지에게 어제 혼났어요.")],
      scolded,
    );
    expect(shownJa(cards, 0)).toEqual(["父にきのうしかられました。"]);
  });

  it("믿기 어려운 후보가 여럿이면 옆 한국어 줄 뜻에 맞는 것을 고른다", () => {
    const cards = buildCards(
      [ja("竹田さにきのうしかられました"), ko("어머니에게 어제 혼났어요.")],
      {
        ...scolded,
        sentences: [
          ...scolded.sentences,
          { ja: "母にきのうしかられました。", ko: "어머니에게 어제 혼났어요." },
        ],
        glossary: { 父: "ちち", 母: "はは" },
      },
    );
    expect(shownJa(cards, 0)).toEqual(["母にきのうしかられました。"]);
  });

  it("옆 한국어 줄이 뒷받침하지 않으면 붙이지 않는다", () => {
    const cards = buildCards(
      [ja("竹田さにきのうしかられました"), ko("다른 이야기예요.")],
      scolded,
    );
    expect(shownJa(cards, 0)).toBeNull();
  });
});

describe("같은 일본어가 뜻이 다른 짝으로 두 번 나올 때", () => {
  const twoMeanings: CardSource = {
    sentences: [
      { ja: "おまたせ。", ko: "일어나세요." },
      { ja: "おまたせ。", ko: "나가세요." },
    ],
    origin: "transcript",
    glossary: {},
    words: [],
  };
  const meanings = (cards: ReturnType<typeof buildCards>) =>
    Object.fromEntries(
      Object.entries(cards).map(([k, c]) => [k, c.sentences[0]?.ko]),
    );

  it("일본어 뒤나 앞에 붙은 한국어 줄과 같은 뜻의 짝을 고른다", () => {
    const cards = buildCards(
      [
        ja("おまたせ"),
        ko("일어나세요."),
        ja("おまたせ"),
        ja("ねえ"),
        ko("다른 이야기."),
        ja("おまたせ"),
        ko("나가세요."),
        ja("おまたせ"),
      ],
      twoMeanings,
    );
    expect(meanings(cards)).toEqual({
      "0": "일어나세요.",
      "2": "일어나세요.",
      "5": "나가세요.",
      "7": "나가세요.",
    });
  });

  it("앞뒤 한국어 줄로 가를 수 없으면 앞의 짝을 쓴다", () => {
    const cards = buildCards(
      [ko("다른 이야기."), ja("おまたせ"), ko("또 다른 이야기.")],
      twoMeanings,
    );
    expect(meanings(cards)).toEqual({ "1": "일어나세요." });
  });

  it("같은 일본어·같은 뜻의 짝은 하나로 합쳐 문장을 한 번만 보인다", () => {
    const same: CardSource = {
      ...twoMeanings,
      sentences: [
        { ja: "おまたせ。", ko: "일어나세요." },
        { ja: "おまたせ", ko: "일어나세요" },
      ],
    };
    const card = buildCards([ja("おまたせ"), ko("나가세요.")], same)["0"];
    expect(card.sentences.map((s) => s.ko)).toEqual(["일어나세요."]);
  });

  it("받아 적은 뜻이 오타로 조금 다르면 같은 뜻으로 보고 앞의 짝을 쓴다", () => {
    const typo: CardSource = {
      ...twoMeanings,
      sentences: [
        { ja: "おまたせ。", ko: "물을 마셔요." },
        { ja: "おまたせ。", ko: "무들 마셔요." },
      ],
    };
    const card = buildCards([ja("おまたせ"), ko("무들 마셔요.")], typo)["0"];
    expect(card.sentences.map((s) => s.ko)).toEqual(["물을 마셔요."]);
  });

  /** 받아 적은 뜻 a·b를 짝으로 두고 b를 읽은 줄 뒤에서 카드가 고른 뜻(같은 뜻으로 합치면 a) */
  const chosenAfter = (a: string, b: string) => {
    const pair: CardSource = {
      ...twoMeanings,
      sentences: [
        { ja: "おまたせ。", ko: a },
        { ja: "おまたせ。", ko: b },
      ],
    };
    return buildCards([ja("おまたせ"), ko(b)], pair)["0"].sentences[0].ko;
  };

  it.each([
    ["앉으세요.", "드세요."],
    ["가요.", "와요."],
    ["가세요.", "오세요."],
    ["사과예요.", "사자예요."],
  ])("짧은 말 「%s」·「%s」는 닮았어도 뜻이 달라 따로 남긴다", (a, b) => {
    expect(chosenAfter(a, b)).toBe(b);
  });

  it.each([
    ["선물.", "산물."],
    ["선물이에요.", "산물이에요."],
    ["점심 먹어요.", "잠심 먹어요."],
  ])(
    "자모 하나만 다른 글자가 든 「%s」·「%s」는 받아쓰기 오타로 보고 합친다",
    (a, b) => {
      expect(chosenAfter(a, b)).toBe(a);
    },
  );
});

describe("문장이 곧 그 낱말인 카드의 낱말 칩", () => {
  const withWord = (sentence: string, meaning: string, wordKo: string) =>
    buildCards([ja("おまたせ")], {
      sentences: [{ ja: sentence, ko: meaning }],
      glossary: {},
      words: [{ ja: "おまたせ", ko: wordKo }],
    })["0"].words.map((w) => w.ko);

  it("문장 뜻과 낱말 뜻이 같으면 문장부호가 있든 없든 칩을 다시 두지 않는다", () => {
    expect(withWord("おまたせ。", "기다렸지.", "기다렸지")).toEqual([]);
    expect(withWord("おまたせ", "기다렸지.", "기다렸지")).toEqual([]);
  });

  it("낱말 뜻이 문장 뜻에 차례만 바뀌어 다 들어 있으면 칩을 다시 두지 않는다", () => {
    expect(withWord("おまたせ", "대기, 기다림", "기다림, 대기")).toEqual([]);
  });

  it("낱말 뜻에 문장 뜻에 없는 다른 뜻이 더 있으면 칩을 보인다", () => {
    expect(withWord("おまたせ", "기다림", "기다림, 대기")).toEqual([
      "기다림, 대기",
    ]);
  });

  it("문장 뜻과 낱말 뜻이 다르면 문장부호가 있든 없든 낱말 뜻 칩을 보인다", () => {
    expect(withWord("おまたせ。", "늦어서 미안.", "기다리게 함")).toEqual([
      "기다리게 함",
    ]);
    expect(withWord("おまたせ", "늦어서 미안.", "기다리게 함")).toEqual([
      "기다리게 함",
    ]);
  });
});

describe("칩을 다시 두지 않는 카드의 문장 그림", () => {
  const umbrella = { ja: "傘", reading: "かさ", ko: "우산" };
  const drawn = { ...umbrella, picture: "m01-umbrella" };

  it("단어 코너 카드는 칩 없이 그 낱말의 그림을 문장 그림으로 둔다", () => {
    const card = buildCards([ja("山")], source)["0"];
    expect(card.words).toEqual([]);
    expect(card.pictures).toEqual([
      { ja: "山", reading: "やま", ko: "산", picture: "mountain" },
    ]);
  });

  it("뜻이 같아 뺀 칩의 그림은 문장 그림으로 남긴다(문장부호가 있어도)", () => {
    const card = buildCards([ja("傘")], {
      sentences: [{ ja: "傘。", ko: "우산이야." }],
      glossary: {},
      words: [umbrella],
    })["0"];
    expect(card.words).toEqual([]);
    expect(card.pictures).toEqual([drawn]);
  });

  it("칩이 남아 칩에 그림이 있으면 문장 그림을 겹쳐 두지 않는다", () => {
    const card = buildCards([ja("傘")], {
      sentences: [{ ja: "傘。", ko: "그거 줘." }],
      glossary: {},
      words: [umbrella],
    })["0"];
    expect(card.words).toEqual([drawn]);
    expect(card).not.toHaveProperty("pictures");
  });

  it("줄 전체가 낱말 하나인 낱말 카드도 그 그림을 문장 그림으로 둔다", () => {
    const card = buildCards([ja("傘。")], {
      sentences: [],
      glossary: {},
      words: [umbrella],
    })["0"];
    expect(card.words).toEqual([]);
    expect(card.pictures).toEqual([drawn]);
  });

  it("교정 카드도 뜻이 같아 뺀 칩의 그림을 문장 그림으로 남긴다", () => {
    const card = reviewedCard("傘。", null, "우산이야.", {
      sentences: [],
      origin: "transcript",
      glossary: {},
      words: [umbrella],
    });
    expect(card.words).toEqual([]);
    expect(card.pictures).toEqual([drawn]);
  });

  it("그림 없는 낱말 문장에는 문장 그림을 두지 않는다", () => {
    const card = buildCards([ja("おまたせ")], {
      sentences: [{ ja: "おまたせ。", ko: "기다렸지." }],
      glossary: {},
      words: [{ ja: "おまたせ", ko: "기다렸지" }],
    })["0"];
    expect(card).not.toHaveProperty("pictures");
  });
});

describe("비교용 글", () => {
  it("문장이 여럿인 항목은 충분히 긴 조각을 따로 둔다(짧은 맞장구는 빼고)", () => {
    expect(
      candidateForms({ ja: "うん。今日は山へ行く。", ko: "" }, (t) => t),
    ).toEqual(["うん今日は山へ行く", "今日は山へ行く"]);
  });
});

describe("낱말 찾기", () => {
  it("앞에서부터 가장 긴 낱말을 찾고, 한 글자 가나 낱말은 띄우지 않는다", () => {
    const words = [
      { ja: "山", ko: "산" },
      { ja: "山道", ko: "산길" },
      { ja: "は", ko: "는" },
    ];
    expect(findWords("山道は山", words).map((w) => w.ja)).toEqual([
      "山道",
      "山",
    ]);
  });

  it("같은 낱말은 한 번만", () => {
    expect(findWords("山と山", [{ ja: "山", ko: "산" }])).toHaveLength(1);
  });
});

describe("받아 적은 글로 만든 카드의 읽는 법·낱말 칩", () => {
  const sentence = {
    ja: "花子は花瓶を下さった。",
    ko: "하나코는 꽃병을 주셨다.",
  };
  const base = {
    sentences: [sentence],
    glossary: {
      花: "はな",
      子: "こ",
      花瓶: "かびん",
      下: "した",
      下さ: "くださ",
    },
    words: [
      { ja: "花", reading: "はな", ko: "꽃" },
      { ja: "子", reading: "こ", ko: "아이" },
      { ja: "花瓶", reading: "かびん", ko: "꽃병" },
      { ja: "下", reading: "した", ko: "아래" },
    ],
  };

  it("이름 속 한자·높임 동사 앞부분에는 낱말 칩과 틀린 읽기를 달지 않는다", () => {
    const card = buildCards([ja(sentence.ja)], {
      ...base,
      origin: "transcript",
    })["0"];
    expect(card?.words.map((w) => w.ja)).toEqual(["花瓶"]);
    expect(card?.sentences[0]?.ruby.filter((r) => r.reading)).toEqual([
      { text: "花瓶", reading: "かびん" },
      { text: "下", reading: "くだ" },
    ]);
  });

  it("소책자 문장 카드는 예전처럼 사전 낱말을 모두 찾는다(확인 모드는 받아 적은 글만)", () => {
    const card = buildCards([ja(sentence.ja)], base)["0"];
    expect(card?.words.map((w) => w.ja)).toEqual(["花", "子", "花瓶", "下"]);
  });

  it("소책자 카드라도 맞추지 못한 받아쓰기 조각의 낱말은 자리가 확인된 것만 단다", () => {
    const card = buildCards([ja("花子は来なかった")], base)["0"];
    expect(card).toBeUndefined();
  });
});

describe("활용한 꼴로 찾는 낱말 칩", () => {
  const eat = { ja: "食べる", reading: "たべる", ko: "먹다" };
  const inflected = [
    { form: "食べました", word: eat },
    { form: "食べ", word: eat },
  ];

  it("받아 적은 글(엄격)에서는 활용한 꼴이 나오면 사전형 칩을 단다", () => {
    expect(findWords("朝ご飯を食べました", [], 6, true, inflected)).toEqual([
      eat,
    ]);
  });

  it("낱말 목록에 같은 낱말이 있으면 활용한 꼴의 칩은 목록 쪽 뜻(모은 뜻)을 쓴다", () => {
    const listed = { ...eat, ko: "먹다, 마시다" };
    expect(
      findWords("朝ご飯を食べました", [listed], 6, true, inflected),
    ).toEqual([listed]);
  });

  it("엄격하지 않으면 활용한 꼴을 보지 않는다", () => {
    expect(findWords("朝ご飯を食べました", [], 6, false, inflected)).toEqual(
      [],
    );
  });

  it("활용한 꼴도 뒤에 한자가 붙으면(합성어) 그 낱말로 보지 않는다", () => {
    expect(findWords("食べ物が好き", [], 6, true, inflected)).toEqual([]);
  });
});

describe("원문이 없는 오디오의 받아 적은 줄", () => {
  const heard: CardSource = {
    sentences: [],
    glossary: {},
    words: [{ ja: "今日", reading: "きょう", ko: "오늘" }],
    noBookText: true,
  };

  it("낱말이 확인된 줄은 받아 적은 글(뜻 없음)로 표시하고 칩을 단다", () => {
    const card = buildCards([ja("今日はいい天気")], heard)["0"];
    expect(card).toMatchObject({ noBookText: true, sentences: [] });
    expect(card.words.map((w) => w.ja)).toEqual(["今日"]);
  });

  it("낱말이 없어도 히라가나가 든 긴 문장 꼴이면 받아 적은 글로 표시한다", () => {
    expect(buildCards([ja("それはとてもいいです")], heard)["0"]).toEqual({
      sentences: [],
      whole: false,
      words: [],
      noBookText: true,
    });
  });

  it("한자가 어긋나는 다른 연습 문장은 소리가 닮아도 붙이지 않는다", () => {
    const drill = {
      ...heard,
      sentences: [{ ja: "ううん、会わなかった。", ko: "아니, 안 만났어." }],
      glossary: { 会: "あ", 習: "なら" },
    };
    const card = buildCards([ja("ううん、習わなかった。")], drill)["0"];
    expect(card).toMatchObject({ noBookText: true, sentences: [] });
    // 원문이 있는 오디오라면 받아쓰기 오타로 보고 붙인다
    const booked = buildCards([ja("ううん、習わなかった。")], {
      ...drill,
      noBookText: false,
    })["0"];
    expect(booked.sentences.map((s) => s.ja)).toEqual([
      "ううん、会わなかった。",
    ]);
  });

  it("한자가 어긋나도 바로 앞 물음 줄에 그 문장의 한자가 나오면 한자만 잘못 적은 것으로 보고 붙인다", () => {
    const drill = {
      ...heard,
      sentences: [
        { ja: "いいえ、まだ消していません。", ko: "아니요, 아직 안 지웠어요." },
      ],
      glossary: { 消: "け" },
    };
    const cards = buildCards(
      [ja("字はもう消しましたか"), ja("いいえまだ決していません")],
      drill,
    );
    expect(cards["1"].sentences.map((s) => s.ja)).toEqual([
      "いいえ、まだ消していません。",
    ]);
  });

  it("「대답 + 말 + 소책자 문장의 나머지」 꼴의 줄은 그 문장을 붙인다", () => {
    const drill = {
      ...heard,
      sentences: [{ ja: "いいえ、寝ませんでした。", ko: "아니요, 안 잤어요." }],
      glossary: { 寝: "ね", 時: "じ" },
    };
    const card = buildCards([ja("いえ12時に寝ませんでした")], drill)["0"];
    expect(card.sentences.map((s) => s.ja)).toEqual([
      "いいえ、寝ませんでした。",
    ]);
  });

  it("짧은 소리나 가타카나만인 줄은 흐린 받아쓰기로 둔다", () => {
    expect(buildCards([ja("さあ。"), ja("イル")], heard)).toEqual({});
  });

  it("원문이 있는 오디오에서는 표시하지 않는다", () => {
    const card = buildCards([ja("今日はいい天気")], {
      ...heard,
      noBookText: false,
    })["0"];
    expect(card.noBookText).toBeUndefined();
  });
});

describe("받아 적은 줄로 볼 만한가", () => {
  it("낱말이 있으면 짧아도 받는다", () => {
    expect(heardLineWorthShowing("山", [{ ja: "山", ko: "산" }])).toBe(true);
  });

  it("낱말이 없으면 여섯 글자 이상이고 히라가나가 있어야 한다", () => {
    expect(heardLineWorthShowing("それはいいです", [])).toBe(true);
    expect(heardLineWorthShowing("いいです", [])).toBe(false);
    expect(heardLineWorthShowing("アイウエオカキ", [])).toBe(false);
  });
});
