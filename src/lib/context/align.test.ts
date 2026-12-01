import { describe, expect, it } from "vitest";
import { undoubled, undoubledText } from "./align";
import { buildCards, type CardSource } from "./cards";

// 교재 문장이 아니라 모양만 같은 가짜 회화를 쓴다(저장소 규칙)

const conversation = [
  { ja: "タロウさん、山は好きですか。", ko: "타로 씨, 산 좋아해요?" },
  { ja: "ええ、好きです。", ko: "네, 좋아해요." },
  { ja: "じゃ、一緒に行きますか。", ko: "그럼 같이 갈래요?" },
  { ja: "ええ。いつ行きますか。", ko: "네. 언제 가요?" },
];

const source: CardSource = {
  sentences: conversation,
  ordered: conversation,
  glossary: { 山: "やま", 好: "す", 一緒: "いっしょ", 行: "い" },
  words: [],
};

const ja = (text: string) => ({ text, lang: "ja" as const });
const ko = (text: string) => ({ text, lang: "ko" as const });
const shown = (cards: ReturnType<typeof buildCards>, i: number) =>
  cards[String(i)]?.whole ? cards[String(i)].sentences.map((s) => s.ja) : null;

describe("문장이 여럿인 소책자 항목의 일부만 받아 적은 줄", () => {
  const call = [
    { ja: "あ、もしもし。", ko: "아, 여보세요." },
    {
      ja: "うん。今、着いたよ。さっき電車を降りた。",
      ko: "응. 지금 도착했어. 좀 전에 전철 내렸어.",
    },
  ];
  const callSource: CardSource = {
    sentences: call,
    ordered: call,
    glossary: { 今: "いま", 着: "つ", 電車: "でんしゃ", 降: "お" },
    words: [],
  };

  it("뒤 줄이 항목의 뒷부분만 맞췄으면 앞 줄은 같은 항목의 앞부분과 맞춘다", () => {
    const cards = buildCards(
      [ja("あ、もしもし"), ja("今着いたよ"), ja("さっき電車を降りた")],
      callSource,
    );
    expect(shown(cards, 1)).toEqual([call[1].ja]);
  });
});

describe("예문 mp3를 읽는 차례로 맞추기", () => {
  it("두 문장을 붙여 받아 적은 줄을 앞뒤 닻 사이 문장 둘로 맞춘다", () => {
    const cards = buildCards(
      [
        ja("タロウさん。"),
        ja("山は好きですかええ好きです"),
        ja("じゃ、一緒に行きますか"),
      ],
      source,
    );
    expect(shown(cards, 1)).toEqual([conversation[0].ja, conversation[1].ja]);
  });

  it("쉼표 앞 조각만 받아 적은 줄도 그 문장으로 맞춘다", () => {
    const cards = buildCards(
      [ja("タロウさん。"), ja("山は好きですか"), ja("ええ、好きです。")],
      source,
    );
    expect(shown(cards, 0)).toEqual([conversation[0].ja]);
  });

  it("닻 사이에 든 짧은 맞장구는 그 문장 조각으로 맞춘다", () => {
    const cards = buildCards(
      [ja("じゃ、一緒に行きますか"), ja("ええ。"), ja("いつ行きますか")],
      source,
    );
    expect(shown(cards, 1)).toEqual([conversation[3].ja]);
  });

  it("되풀이 연습에서 같은 맞장구가 두 군데 있으면 닻에 가까운 조각을 고른다", () => {
    // 넷째 문장을 되풀이하는 사이라 창이 끝에서 처음으로 돌아 「ええ」가 둘째·넷째 문장 둘 다 든다
    const cards = buildCards(
      [ja("ええ。いつ行きますか"), ja("ええ。"), ja("ええ。いつ行きますか")],
      source,
    );
    expect(shown(cards, 1)).toEqual([conversation[3].ja]);
  });

  it("닻 사이 문장과 닮지 않은 줄은 맞추지 않는다", () => {
    const cards = buildCards(
      [
        ja("タロウさん、山は好きですか"),
        ja("ぬるぽがっ"),
        ja("ええ、好きです"),
      ],
      source,
    );
    expect(shown(cards, 1)).toBeNull();
  });

  it("읽는 차례가 없으면(강의) 낮춘 기준으로 맞추지 않는다", () => {
    const { ordered: _, ...lecture } = source;
    const cards = buildCards(
      [ja("タロウさん。"), ja("山は好きですかええ好きです")],
      lecture,
    );
    expect(shown(cards, 1)).toBeNull();
  });

  it("한국어 줄은 차례 맞추기에 쓰지 않는다", () => {
    const cards = buildCards([ko("타로 씨"), ja("ええ、好きです")], source);
    expect(cards["0"]).toBeUndefined();
  });
});

describe("대답말만 받아 적은 줄", () => {
  const answers = [
    { ja: "いいえ、医者です。", ko: "아니요, 의사예요." },
    { ja: "はい、山田のです。", ko: "네, 야마다 것이에요." },
  ];
  const answerSource: CardSource = {
    sentences: answers,
    ordered: answers,
    glossary: { 医者: "いしゃ", 山田: "やまだ" },
    words: [],
  };

  it("대답으로 시작하는 다른 문장을 붙이지 않고 정해진 대답 카드로 보인다", () => {
    const cards = buildCards(
      [ko("아니요, 회사원이에요."), ja("いいえ?"), ja("会社員です。")],
      answerSource,
    );
    expect(cards["1"].sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["いいえ", "아니요"],
    ]);
  });

  it("はい 하나만 받아 적은 줄도 대답 카드로 보인다", () => {
    const cards = buildCards(
      [ko("네, 선생님 것이에요."), ja("はい。"), ja("先生のです。")],
      answerSource,
    );
    expect(cards["1"].sentences.map((s) => s.ja)).toEqual(["はい"]);
  });

  it("소책자 문장이 대답말 하나뿐이면 그 문장과 맞춘다", () => {
    const short = [
      { ja: "山田さんですか。", ko: "야마다 씨예요?" },
      { ja: "はい。", ko: "네." },
    ];
    const cards = buildCards([ja("山田さんですか"), ja("はい!")], {
      ...answerSource,
      sentences: short,
      ordered: short,
    });
    expect(cards["1"].sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["はい。", "네."],
    ]);
  });
});

describe("대답말 줄의 앞뒤 줄이 같은 문장의 나머지를 읽을 때", () => {
  const talk = [
    { ja: "この山、高い？", ko: "이 산 높아?" },
    { ja: "うん。川も遠い？", ko: "응. 강도 멀어?" },
    { ja: "あ、僕の。ありがとう。", ko: "아, 내 거야. 고마워." },
    { ja: "窓、閉めなかった？", ko: "창문 안 닫았어?" },
    { ja: "うん、閉めなかった。", ko: "응, 안 닫았어." },
  ];
  const talkSource: CardSource = {
    sentences: talk,
    ordered: talk,
    glossary: {
      山: "やま",
      高: "たか",
      川: "かわ",
      遠: "とお",
      僕: "ぼく",
      窓: "まど",
      閉: "し",
    },
    words: [],
  };

  it("사이에 한국어 뜻 줄이 끼어도 뒤 일본어 줄이 나머지를 읽으면 그 문장이다", () => {
    const cards = buildCards(
      [ja("この山高い"), ja("うん。"), ko("응."), ja("川も遠い?")],
      talkSource,
    );
    expect(shown(cards, 1)).toEqual([talk[1].ja]);
  });

  it("늘여 적은 대답(ウーン)도 대답말 줄로 보고 같은 규칙으로 맞춘다", () => {
    const cards = buildCards(
      [ja("この山高い"), ja("ウーン。"), ja("川も遠い?")],
      talkSource,
    );
    expect(shown(cards, 1)).toEqual([talk[1].ja]);
  });

  it("대답이 문장 끝이면 앞 줄이 대답 앞부분을 읽었을 때 그 문장이다", () => {
    const cards = buildCards(
      [ja("この山高い"), ja("あ、僕の。"), ja("ありがとう")],
      talkSource,
    );
    expect(shown(cards, 2)).toEqual([talk[2].ja]);
  });

  it("뒤 줄이 비슷한 다른 문장과 맞았어도 글이 나머지와 똑같으면 그 문장이다", () => {
    const drill = [
      { ja: "窓、閉めなかった？", ko: "창문 안 닫았어?" },
      { ja: "山に行かなかった？", ko: "산에 안 갔어?" },
      { ja: "うん、閉めなかった。", ko: "응, 안 닫았어." },
    ];
    const cards = buildCards(
      [ja("山に行かなかった?"), ja("うん!"), ja("閉めなかった")],
      { ...talkSource, sentences: drill, ordered: drill },
    );
    expect(shown(cards, 1)).toEqual([drill[2].ja]);
  });
});

describe("유성음 하나만 틀린 짧은 가나 줄", () => {
  const verbs = [
    { ja: "走る", ko: "달리다" },
    { ja: "貸す", ko: "빌려주다" },
    { ja: "返す", ko: "돌려주다" },
  ];
  const verbSource: CardSource = {
    sentences: verbs,
    ordered: verbs,
    glossary: { 走: "はし", 貸: "か", 返: "かえ" },
    words: [],
  };

  it("앞뒤 닻 사이에 소리가 같은 문장이 있으면 뒤 닻이 아니라 그 문장으로 맞춘다", () => {
    const cards = buildCards(
      [ja("走る"), ja("ガス"), ko("빌려주다."), ja("ガス"), ja("返す。")],
      verbSource,
    );
    expect(shown(cards, 1)).toEqual(["貸す"]);
    expect(shown(cards, 3)).toEqual(["貸す"]);
  });

  it("소리가 같은 문장이 둘이면 고르지 않는다", () => {
    const twins = [
      { ja: "走る", ko: "달리다" },
      { ja: "貸す", ko: "빌려주다" },
      { ja: "課す", ko: "부과하다" },
    ];
    const cards = buildCards([ja("走る"), ja("ガス")], {
      ...verbSource,
      sentences: twins,
      ordered: twins,
      glossary: { ...verbSource.glossary, 課: "か" },
    });
    expect(shown(cards, 1)).toBeNull();
  });
});

describe("한 줄에 두 번 받아 적은 말", () => {
  it("비교용 글이 같은 말 두 번이면 한 번만 남긴다", () => {
    expect(undoubled("やまだやまだ")).toBe("やまだ");
    expect(undoubled("やまだかわだ")).toBe("やまだかわだ");
  });

  it("원래 글에서는 빈칸 앞의 것만 남긴다", () => {
    expect(undoubledText("山が好きだ 山が好きだ")).toBe("山が好きだ");
    expect(undoubledText("山が好きだ 川が好きだ")).toBe(
      "山が好きだ 川が好きだ",
    );
  });
});
