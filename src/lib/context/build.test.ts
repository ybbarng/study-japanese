import { describe, expect, it } from "vitest";
import { contextTranscript } from "./build";
import type { Transcript } from "./card-schema";
import type { ReviewLine, TranscriptReview } from "./review";

// 교정 파일을 자막에 반영하는 흐름 전체(가짜 문장, 교재 글이 아니다).
// 일문따 강의에 일무따 교재 없이(드릴 낱말만) 카드를 붙인다.

const transcript: Transcript = {
  book: "ilmunta",
  item: "L02-01",
  kind: "lecture",
  durationSec: 30,
  segments: [
    { start: 0, end: 4, text: "시험 설명입니다", lang: "ko" },
    { start: 5, end: 7, text: "朝ご飯を食べるう", lang: "ja" },
    { start: 8, end: 10, text: "다음 설명입니다", lang: "ko" },
    { start: 11, end: 12, text: "名は無二だ", lang: "ja" },
    { start: 13, end: 15, text: "上手な分析だ", lang: "ja" },
    { start: 15, end: 15.2, text: "上手な分析だ", lang: "ja" },
  ],
};

const fixed: ReviewLine = {
  start: 5,
  end: 7,
  original: "朝ご飯を食べるう",
  corrected: "朝ご飯を食べる。",
  reading: "あさごはんをたべる",
  ko: "아침밥을 먹는다",
  confidence: "high",
  kind: "japanese",
  audioVerified: true,
  audio: { simPlain: 0.95, simOriginal: 0.6, spellingOnly: false },
};
const noise: ReviewLine = {
  start: 11,
  end: 12,
  original: "名は無二だ",
  corrected: "",
  confidence: "high",
  kind: "korean-noise",
};
const review: TranscriptReview = {
  book: "ilmunta",
  item: "L02-01",
  lines: [fixed, noise],
};

const build = (r: TranscriptReview | null) =>
  contextTranscript("ilmunta", "L02-01", transcript, null, [], null, r);

describe("교정 파일을 반영한 자막", () => {
  it("올린 줄은 고친 글·읽는 법·뜻을 단 정상 카드가 되고 교정 표시가 붙는다", () => {
    const out = build(review);
    const i = out.segments.findIndex((s) => s.start === 5);
    expect(out.segments[i].text).toBe("朝ご飯を食べる。");
    const card = out.cards?.[String(i)];
    expect(card?.reviewed).toBe(true);
    expect(card?.whole).toBe(true);
    expect(card?.sentences[0].ko).toBe("아침밥을 먹는다");
    expect(card?.sentences[0].ruby[0]).toEqual({ text: "朝", reading: "あさ" });
    expect(card?.words.map((w) => w.ja)).toContain("食べる");
  });

  it("글을 확정한 한국어 줄에는 소리가 닮은 일본어를 덧붙이지 않는다", () => {
    const corrected = "そこで 뒤에 다베르 모양을 붙이는 연습이에요";
    const settled = (on: boolean): TranscriptReview => ({
      ...review,
      lines: [
        {
          start: 8,
          end: 10,
          original: "다음 설명입니다",
          corrected,
          confidence: "high",
          kind: "korean",
          settled: on,
        },
      ],
    });
    const cardOf = (r: TranscriptReview) => {
      const out = build(r);
      return out.cards?.[String(out.segments.findIndex((s) => s.start === 8))];
    };
    expect(cardOf(settled(false))?.text).toContain("다베르(食べる)");
    expect(cardOf(settled(true))).toBeUndefined();
  });

  it("한국어를 가나로 적은 줄은 일본어 줄로 내주지 않는다", () => {
    expect(build(review).segments.map((s) => s.start)).not.toContain(11);
    // 교정 파일이 없으면 그 줄은 남아 있었다
    expect(build(null).segments.map((s) => s.start)).toContain(11);
  });

  it("교정 파일이 없으면 고친 글도 교정 표시도 없다", () => {
    const out = build(null);
    const i = out.segments.findIndex((s) => s.start === 5);
    expect(out.segments[i].text).toBe("朝ご飯を食べるう");
    expect(out.cards?.[String(i)]?.reviewed).toBeUndefined();
  });

  it("앞 줄 꼬리 조각은 교정 파일이 없어도 뺀다", () => {
    expect(build(null).segments.map((s) => s.start)).not.toContain(15);
  });
});

describe("짧은 줄·대답 낱말·한글로 받아 적은 낱말의 교정", () => {
  const short: Transcript = {
    ...transcript,
    segments: [
      { start: 0, end: 4, text: "시험 설명입니다", lang: "ko" },
      { start: 5, end: 6, text: "多米流", lang: "ja" },
      { start: 7, end: 8, text: "다배루", lang: "ko" },
      { start: 9, end: 10, text: "이에?", lang: "ko" },
      { start: 11, end: 12, text: "エー。", lang: "ja" },
      { start: 13, end: 17, text: "다음 설명입니다", lang: "ko" },
    ],
  };
  const base = { confidence: "high", kind: "japanese" } as const;
  const lines: ReviewLine[] = [
    // 드릴 낱말과 같은 짧은 줄(소리 확인 통과)
    {
      ...base,
      start: 5,
      end: 6,
      original: "多米流",
      corrected: "食べる",
      reading: "たべる",
      ko: "먹다",
      audioVerified: true,
      audio: { simPlain: 1, simOriginal: 0, spellingOnly: false },
    },
    // 한글로 받아 적은 낱말을 '일본어 (뜻)'으로 고친 한국어 줄
    {
      ...base,
      kind: "korean",
      start: 7,
      end: 8,
      original: "다배루",
      corrected: "食べる (먹다)",
    },
    // 한글로 받아 적은 대답 낱말
    {
      ...base,
      kind: "korean",
      start: 9,
      end: 10,
      original: "이에?",
      corrected: "いいえ (아니요)",
    },
    // 소리 확인을 통과한 대답 낱말
    {
      ...base,
      start: 11,
      end: 12,
      original: "エー。",
      corrected: "ええ。",
      reading: "ええ",
      ko: "네.",
      audioVerified: true,
      audio: { simPlain: 1, simOriginal: 1, spellingOnly: true },
    },
  ];
  const out = contextTranscript("ilmunta", "L02-01", short, null, [], null, {
    book: "ilmunta",
    item: "L02-01",
    lines,
  });
  const at = (start: number) => {
    const i = out.segments.findIndex((s) => s.start === start);
    return { seg: out.segments[i], card: out.cards?.[String(i)] };
  };

  it("교재 낱말과 같은 짧은 줄은 고친 글의 정상 카드가 된다", () => {
    const { seg, card } = at(5);
    expect(seg.text).toBe("食べる");
    expect([card?.whole, card?.reviewed]).toEqual([true, true]);
    expect(card?.sentences[0].ko).toBe("먹다");
  });

  it("'일본어 (뜻)'으로 고친 한국어 줄이 교재 낱말이면 일본어 카드가 된다", () => {
    const { seg, card } = at(7);
    expect([seg.lang, seg.text]).toEqual(["ja", "食べる"]);
    expect(card?.sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["食べる", "먹다"],
    ]);
  });

  it("대답 낱말은 정해진 대답 카드가 된다", () => {
    expect(at(9).seg.lang).toBe("ja");
    expect(at(9).card?.sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["いいえ", "아니요"],
    ]);
    expect(at(11).card?.sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["ええ", "네"],
    ]);
    expect(at(11).card?.whole).toBe(true);
  });
});

describe("읽는 법으로 소리를 확인한 줄과 한글로 받아 적은 낱말 줄", () => {
  const segs: Transcript = {
    ...transcript,
    segments: [
      { start: 0, end: 4, text: "시험 설명입니다", lang: "ko" },
      { start: 5, end: 7, text: "朝ご飯を田べる", lang: "ja" },
      { start: 8, end: 9, text: "다배루", lang: "ko" },
      { start: 10, end: 11, text: "아사바나", lang: "ko" },
      { start: 12, end: 16, text: "다음 설명입니다", lang: "ko" },
    ],
  };
  const base = { confidence: "high", kind: "japanese" } as const;
  const lines: ReviewLine[] = [
    // whisper가 같은 소리를 다른 한자로 적어 표기 닮음은 낮지만, 낱말 표로 푼 읽기는 고친 글과 같다
    {
      ...base,
      start: 5,
      end: 7,
      original: "朝ご飯を田べる",
      corrected: "朝ご飯を食べる。",
      reading: "あさごはんをたべる",
      ko: "아침밥을 먹는다",
      audioVerified: false,
      audio: { simPlain: 0.7, simOriginal: 0.8, plain: "あさごはんを食べる" },
    },
    // 한글로 받아 적은 낱말을 일본어 줄로 고침(드릴 낱말과 같다)
    {
      ...base,
      start: 8,
      end: 9,
      original: "다배루",
      corrected: "食べる",
      reading: "たべる",
      ko: "먹다",
    },
    // 낱말 목록에 없는 글은 올리지 않는다
    {
      ...base,
      start: 10,
      end: 11,
      original: "아사바나",
      corrected: "朝花",
      reading: "あさばな",
      ko: "아침 꽃",
    },
  ];
  const out = contextTranscript("ilmunta", "L02-01", segs, null, [], null, {
    book: "ilmunta",
    item: "L02-01",
    lines,
  });
  const at = (start: number) => {
    const i = out.segments.findIndex((s) => s.start === start);
    return { seg: out.segments[i], card: out.cards?.[String(i)] };
  };

  it("whisper 글을 낱말 표로 푼 읽기가 고친 글의 읽기와 같으면 정상 카드로 올린다", () => {
    const { seg, card } = at(5);
    expect(seg.text).toBe("朝ご飯を食べる。");
    expect([card?.whole, card?.reviewed]).toEqual([true, true]);
  });

  it("한글 원문을 일본어로 고친 줄이 교재 낱말과 같으면 소리 확인 없이 일본어 카드가 된다", () => {
    const { seg, card } = at(8);
    expect([seg.lang, seg.text]).toEqual(["ja", "食べる"]);
    expect(card?.sentences.map((s) => [s.ja, s.ko])).toEqual([
      ["食べる", "먹다"],
    ]);
  });

  it("교재 낱말이 아니면 한국어 줄 그대로 둔다", () => {
    const { seg, card } = at(10);
    expect([seg.lang, seg.text]).toEqual(["ko", "아사바나"]);
    expect(card?.reviewed).toBeUndefined();
  });
});

describe("받아 적은 문장 카드의 읽는 법", () => {
  const ja = "叔父は朝、来ない。";
  const lecture: Transcript = {
    book: "ilmunta",
    item: "L09-02",
    kind: "lecture",
    durationSec: 10,
    segments: [{ start: 1, end: 3, text: ja, lang: "ja" }],
  };
  const pairs = [
    { ja, ko: "삼촌은 아침에 오지 않는다.", start: 0, end: 5, score: 1 },
  ];
  const rubyOf = (extras: Parameters<typeof contextTranscript>[5]) =>
    contextTranscript("ilmunta", "L09-02", lecture, null, pairs, extras)
      .cards?.["0"]?.sentences[0].ruby;

  it("드릴 낱말의 활용한 꼴은 활용 엔진의 읽기로 단다(来ない → こ)", () => {
    expect(rubyOf(null)).toContainEqual({ text: "来", reading: "こ" });
  });

  it("문장 읽기 파일이 있으면 낱말 표에 없는 한자에도 덩어리마다 읽기를 단다", () => {
    const sentenceReadings = new Map([["叔父は朝来ない", "おじはあさこない"]]);
    expect(rubyOf({ sentenceReadings })).toEqual([
      { text: "叔父", reading: "おじ" },
      { text: "は" },
      { text: "朝", reading: "あさ" },
      { text: "、" },
      { text: "来", reading: "こ" },
      { text: "ない。" },
    ]);
  });

  it("문장 읽기의 가나가 글과 어긋나면 그 읽기를 쓰지 않는다", () => {
    const sentenceReadings = new Map([["叔父は朝来ない", "おじがあさこない"]]);
    expect(rubyOf({ sentenceReadings })).not.toContainEqual({
      text: "叔父",
      reading: "おじ",
    });
  });
});

describe("카드 뜻과 바로 옆 강사 줄이 낱말 하나만 다를 때", () => {
  // 예문 mp3에서 받아 적은 뜻(카드)과 강사 줄이 같은 뜻을 따로 받아 적었다
  const lecture = (ko: string): Transcript => ({
    book: "ilmunta",
    item: "L09-02",
    kind: "lecture",
    durationSec: 30,
    segments: [
      { start: 1, end: 3, text: "この駅で降りる。", lang: "ja" },
      { start: 4, end: 6, text: ko, lang: "ko" },
      { start: 7, end: 9, text: "この駅で降りる。", lang: "ja" },
    ],
  });
  const pair = (ko: string) => [
    { ja: "この駅で降りる。", ko, start: 0, end: 5, score: 1 },
  ];

  it("일본어에 없는 숫자로 받아 적은 카드 뜻은 강사 줄의 말로 바로잡는다", () => {
    const out = contextTranscript(
      "ilmunta",
      "L09-02",
      lecture("이번 역에서 내린다."),
      null,
      pair("2번 역에서 내린다."),
    );
    expect(out.cards?.["0"]?.sentences[0].ko).toBe("이번 역에서 내린다.");
    expect(out.cards?.["2"]?.sentences[0].ko).toBe("이번 역에서 내린다.");
  });

  it("카드 뜻이 맞으면 강사 줄을 카드의 말로 바로잡는다", () => {
    const out = contextTranscript(
      "ilmunta",
      "L09-02",
      lecture("2번 역에서 내린다."),
      null,
      pair("이번 역에서 내린다."),
    );
    expect(out.cards?.["0"]?.sentences[0].ko).toBe("이번 역에서 내린다.");
    expect(out.cards?.["1"]?.text).toBe("이번 역에서 내린다.");
  });
});
