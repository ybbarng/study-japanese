import { describe, expect, it } from "vitest";
import type { ContextCue } from "@/lib/context/cues";
import { indexAt } from "@/lib/player/follow";
import type { Example, IlmutaLesson, Sentence } from "@/lib/textbook/schema";
import { type NoteTrack, noteTrack, partLabels } from "./note-marks";

// 교재 글이 아니라 모양만 같은 가짜 문장
const TALK: Sentence[] = [
  { ja: "山はたかい？", ko: "산은 높아?", speaker: "가" },
  { ja: "うん、とてもたかい。", ko: "응, 아주 높아.", speaker: "나" },
  { ja: "川はながい？", ko: "강은 길어?", speaker: "가" },
  { ja: "ううん、みじかい。", ko: "아니, 짧아.", speaker: "나" },
];
const WORDS: Sentence[] = [
  { ja: "山", ko: "산" },
  { ja: "川", ko: "강" },
];

function example(
  id: string,
  kind: Example["kind"],
  sentences: Sentence[],
  patterns?: Example["patterns"],
): Example {
  return {
    id,
    kind,
    file: `${id}.mp3`,
    durationSec: 60,
    sentences,
    ...(patterns ? { patterns } : {}),
  } as Example;
}

const LESSON = {
  no: 7,
  title: "가짜",
  conversationWords: WORDS,
  examples: [
    example("07-2", "words", WORDS),
    example(
      "07-3",
      "patterns",
      [
        { ja: "山だ。", ko: "산이다.", pattern: 1 },
        { ja: "山じゃない。", ko: "산이 아니다.", pattern: 2 },
      ],
      [
        { no: 1, ja: "〜だ", ko: "~이다" },
        { no: 2, ja: "〜じゃない", ko: "~이 아니다" },
      ],
    ),
    example("07-4-1", "conversationBasic", TALK),
    example("07-4-2", "conversationAdvanced", TALK),
  ],
} as unknown as IlmutaLesson;

/** [시작, 글] 줄. 길이 1초, 한글이 있으면 한국어 줄 */
function cues(...lines: [number, string][]): ContextCue[] {
  return lines.map(([start, text]) => ({
    kind: "subtitle",
    start,
    end: start + 1,
    text,
    lang: /[가-힣]/u.test(text) ? "ko" : "ja",
  }));
}

const at = (t: NoteTrack, pos: number) => t.marks[indexAt(t.marks, pos)];
const read = (from: number, step: number): [number, string][] =>
  TALK.map((s, i) => [from + i * step, s.ja]);

describe("회화 Basic", () => {
  const meaning = TALK.flatMap((s, i): [number, string][] => [
    [40 + i * 6, s.ja],
    [42 + i * 6, s.ko ?? ""],
    [44 + i * 6, s.ja],
  ]);
  const track = noteTrack(
    LESSON,
    "07-4-1",
    cues(
      [2, "단어"],
      [4, "山"],
      [6, "산"],
      [8, "川"],
      [12, "두 사람이 산을 보고 있습니다."],
      ...read(20, 2),
      ...meaning,
      ...read(70, 4),
      ...read(90, 2),
    ),
  );

  it("낱말·이어서 듣기·뜻과 함께·따라 말하기·다시 듣기로 다섯 바퀴를 나눈다", () => {
    expect(track.parts.map((p) => p.label)).toEqual([
      "새 낱말",
      "이어서 듣기",
      "한 문장씩 뜻과 함께",
      "따라 말하기",
      "다시 이어서 듣기",
    ]);
    expect([5, 21, 45, 75, 95].map((t) => indexAt(track.parts, t))).toEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  it("새 낱말을 읽는 동안에는 대사가 아니라 낱말을 짚는다", () => {
    expect(at(track, 4.5).target).toBe("07-4-1-word-0");
    expect(at(track, 8.5).target).toBe("07-4-1-word-1");
  });

  it("상황을 설명하는 동안에는 아무것도 짚지 않는다", () => {
    expect(at(track, 12.5).target).toBeNull();
  });

  it("묻는 대사와 글이 겹치는 대답은 뜻을 읽는 동안에도 대답을 짚는다", () => {
    const answer: Sentence[] = [
      { ja: "山じゃなかった？", ko: "산이 아니었어?", speaker: "가" },
      {
        ja: "うん、山じゃなかった。川だった。",
        ko: "응, 산이 아니었어. 강이었어.",
        speaker: "나",
      },
    ];
    const lesson = {
      ...LESSON,
      conversationWords: [],
      examples: [example("07-4-1", "conversationBasic", answer)],
    } as unknown as IlmutaLesson;
    const round = (t: number): [number, string][] => [
      [t, "山じゃなかった？"],
      [t + 2, "うん、山じゃなかった。"],
      [t + 4, "川だった。"],
    ];
    const track = noteTrack(
      lesson,
      "07-4-1",
      cues(
        ...round(10),
        [30, "山じゃなかった？"],
        [32, "산이 아니었어?"],
        [34, "山じゃなかった？"],
        [36, "うん、山じゃなかった。川だった。"],
        [38, "산이 아니었어."],
        [40, "川だった。"],
        ...round(50),
        ...round(70),
      ),
    );
    expect([34.5, 36.5, 38.5, 40.5].map((t) => at(track, t).target)).toEqual([
      "07-4-1-0",
      "07-4-1-1",
      "07-4-1-1",
      "07-4-1-1",
    ]);
  });

  it("대답의 첫마디만 따로 나와도 묻는 대사가 아니라 그 대답을 짚는다", () => {
    const answer: Sentence[] = [
      { ja: "山はたかい？", ko: "산은 높아?", speaker: "가" },
      { ja: "ううん、たかくない。", ko: "아니, 안 높아.", speaker: "나" },
    ];
    const lesson = {
      ...LESSON,
      conversationWords: [],
      examples: [example("07-4-1", "conversationBasic", answer)],
    } as unknown as IlmutaLesson;
    const rounds = [10, 30, 50, 70].flatMap((t): [number, string][] => [
      [t, "山はたかい？"],
      [t + 2, "ううん"],
      [t + 3.4, "たかくない。"],
    ]);
    const split = noteTrack(lesson, "07-4-1", cues(...rounds));
    expect([10.5, 12.1, 13.5].map((t) => at(split, t).target)).toEqual([
      "07-4-1-0",
      "07-4-1-1",
      "07-4-1-1",
    ]);
  });

  it("한 바퀴 안에서는 위로 되돌아가지 않는다", () => {
    for (const [i, part] of track.parts.entries()) {
      if (i === 0) continue;
      const end = track.parts[i + 1]?.start ?? Number.POSITIVE_INFINITY;
      const seen = track.marks
        .filter((m) => m.target && m.start >= part.start && m.start < end)
        .map((m) => Number(m.target?.split("-").at(-1)));
      expect(seen).toEqual(seen.toSorted((a, b) => a - b));
      expect(new Set(seen).size).toBe(TALK.length);
    }
  });
});

describe("한 사람이 두 문장을 잇는 회화", () => {
  const LINES: Sentence[] = [
    { ja: "山はどこ？", ko: "산은 어디야?" },
    { ja: "あっちだよ。川もあるよ。", ko: "저쪽이야. 강도 있어." },
  ];
  const lesson = {
    ...LESSON,
    examples: [example("07-4-1", "conversationBasic", LINES)],
    conversationWords: [],
  } as typeof LESSON;
  const [ask, answer] = LINES;
  const track = noteTrack(
    lesson,
    "07-4-1",
    cues(
      [20, ask.ja],
      [22, answer.ja],
      [40, ask.ja],
      [42, ask.ko ?? ""],
      [44, "あっちだよ。"],
      [46, "저쪽이야."],
      [48, "川もあるよ。"],
      [50, "강도 있어."],
      // 따라 말하기와 다시 이어서 듣기 바퀴
      [70, ask.ja],
      [74, answer.ja],
      [90, ask.ja],
      [92, answer.ja],
    ),
  );
  const spokenAt = (pos: number) => {
    const m = at(track, pos);
    return {
      target: m.target,
      text: m.spoken && answer.ja.slice(m.spoken.start, m.spoken.end),
    };
  };

  it("한 문장씩 읽는 동안에는 말하는(뜻을 읽는) 문장만 짚는다", () => {
    const target = "07-4-1-1";
    expect([44.5, 46.5, 48.5, 50.5].map(spokenAt)).toEqual([
      { target, text: "あっちだよ。" },
      { target, text: "あっちだよ。" },
      { target, text: "川もあるよ。" },
      { target, text: "川もあるよ。" },
    ]);
  });

  it("둘째 문장과 글이 똑같은 되묻는 대사가 이어져도, 묻기 전에는 앞 대사를 짚는다", () => {
    const lines: Sentence[] = [
      { ja: "山はどこ？", ko: "산은 어디야?" },
      { ja: "あれは山じゃない。川だよ。", ko: "저건 산이 아니야. 강이야." },
      { ja: "川だよ？", ko: "강이야?" },
      { ja: "うん、そうだ。", ko: "응, 그래." },
    ];
    const round = (from: number): [number, string][] =>
      lines.map((s, i) => [from + i * 2, s.ja]);
    const talk = noteTrack(
      {
        ...lesson,
        examples: [example("07-4-1", "conversationBasic", lines)],
      } as typeof LESSON,
      "07-4-1",
      cues(
        ...round(20),
        [40, "山はどこ？"],
        [42, "산은 어디야?"],
        [44, "山はどこ？"],
        [46, "あれは山じゃない。"],
        [48, "저건 산이 아니야."],
        [50, "川だよ。"],
        [52, "강이야."],
        [54, "川だよ。"],
        [56, "川だよ？"],
        [58, "강이야?"],
        [60, "うん、そうだ。"],
        ...round(70),
        ...round(90),
      ),
    );
    expect([50.5, 54.5, 56.5].map((t) => at(talk, t).target)).toEqual([
      "07-4-1-1",
      "07-4-1-1",
      "07-4-1-2",
    ]);
  });

  it("두 문장을 이어 읽으면 대사 전체를 짚는다", () => {
    expect(spokenAt(92.5)).toEqual({ target: "07-4-1-1", text: undefined });
  });
});

describe("회화 Advanced", () => {
  const track = noteTrack(
    LESSON,
    "07-4-2",
    cues(
      [2, TALK[0].ja],
      [6, TALK[2].ja],
      [10, "♪"],
      [14, TALK[1].ja],
      [18, TALK[3].ja],
    ),
  );

  it("음성이 읽는 대사는 듣는 차례, 비워 둔 대사는 내가 말할 차례로 짚는다", () => {
    expect(at(track, 2.5)).toMatchObject({ target: "07-4-1-0" });
    expect(at(track, 2.5).mine).toBeUndefined();
    expect(at(track, 4)).toMatchObject({ target: "07-4-1-1", mine: true });
    expect(at(track, 8)).toMatchObject({ target: "07-4-1-3", mine: true });
  });

  it("둘째 바퀴는 알림 소리 뒤에 첫 대사(내 차례)부터다", () => {
    expect(track.parts[1].start).toBe(11);
    expect(at(track, 12)).toMatchObject({ target: "07-4-1-0", mine: true });
    expect(at(track, 14.5)).toMatchObject({ target: "07-4-1-1" });
  });

  it("「저,」를 떼고 뒷부분만 읽은 줄도 그 대사라, 말하는 동안 내 차례로 넘어가지 않는다", () => {
    const talk: Sentence[] = [
      { ja: "山はあっちです。", ko: "산은 저쪽입니다.", speaker: "가" },
      {
        ja: "ああ、本当に高いですね。すみません。あのう、川はどこですか。",
        ko: "아아, 정말 높네요. 미안합니다. 저, 강은 어디예요?",
        speaker: "나",
      },
      {
        ja: "川ですか。こっちです。",
        ko: "강이요? 이쪽입니다.",
        speaker: "가",
      },
      { ja: "とても近いですね。", ko: "아주 가깝네요.", speaker: "나" },
    ];
    const { marks } = noteTrack(
      {
        ...LESSON,
        examples: [example("07-4-2", "conversationAdvanced", talk)],
      } as typeof LESSON,
      "07-4-2",
      cues(
        [2, talk[0].ja],
        [8, talk[2].ja],
        [14, "♪"],
        [16, "ああ、本当に高いですね。"],
        [18, "すみません。"],
        [20, "川はどこですか。"],
        [26, talk[3].ja],
      ),
    );
    const now = (pos: number) => marks[indexAt(marks, pos)];
    expect(now(20.5).target).toBe("07-4-2-1");
    expect(now(20.5).mine).toBeUndefined();
    expect(now(23)).toMatchObject({ target: "07-4-2-2", mine: true });
  });

  it("바퀴 이름은 학습자가 맡는 사람이다(먼저 말하는 사람이 왼쪽)", () => {
    expect(partLabels(LESSON.examples[3])).toEqual([
      "오른쪽 사람 되어 말하기",
      "왼쪽 사람 되어 말하기",
    ]);
  });
});

describe("강의", () => {
  const track = noteTrack(
    LESSON,
    "L07",
    cues(
      [5, "첫 낱말입니다"],
      [8, "山"],
      [12, "川"],
      [20, "이제 문형을 배우겠습니다"],
      [30, "山だ"],
      [40, "이번에는 부정하는 말입니다"],
      [50, "山じゃない"],
      [60, "山"],
    ),
  );

  it("강사가 읽는 단어와 예문을 차례대로 짚는다", () => {
    expect(at(track, 9).target).toBe("07-2-0");
    expect(at(track, 13).target).toBe("07-2-1");
    expect(at(track, 31).target).toBe("07-3-0");
    expect(at(track, 51).target).toBe("07-3-1");
  });

  it("문형을 설명하는 동안에는 그 문형 머리를 짚는다", () => {
    expect(at(track, 21).target).toBe("07-3-head-1");
    expect(at(track, 41).target).toBe("07-3-head-2");
  });

  it("「1단계」 앞에서 맛보기로 들려주는 회화의 낱말은 짚지 않는다", () => {
    const preview = noteTrack(
      LESSON,
      "L07",
      cues([2, "山"], [5, "1단계"], [8, "山"], [12, "川"]),
    );
    expect(preview.marks.map((m) => [m.start, m.target])).toEqual([
      [8, "07-2-0"],
      [12, "07-2-1"],
    ]);
  });

  it("설명 중에 앞 낱말이 다시 나와도 위로 되돌아가지 않는다", () => {
    expect(at(track, 61).target).toBe("07-3-1");
  });
});

describe("강의에서 대답의 첫마디와 나머지를 끊어 읽는 문형", () => {
  const ANSWERS = [
    { ja: "うん、山の。", ko: "응, 산 거야.", pattern: 1 },
    { ja: "うん、川の。", ko: "응, 강 거야.", pattern: 1 },
    { ja: "ううん、山のじゃない。", ko: "아니, 산 게 아니야.", pattern: 2 },
    { ja: "誰の山？", ko: "누구 산이야?", pattern: 3 },
  ];
  const lesson = {
    ...LESSON,
    examples: [
      example("07-3", "patterns", ANSWERS, [
        { no: 1, ja: "うん、〜の", ko: "응, ~ 거야" },
        { no: 2, ja: "ううん、〜のじゃない", ko: "아니, ~ 게 아니야" },
        { no: 3, ja: "誰の〜？", ko: "누구 ~?" },
      ]),
    ],
  } as unknown as IlmutaLesson;
  const track = noteTrack(
    lesson,
    "L07",
    cues(
      [10, "うん"],
      [11.5, "山の"],
      [20, "うん"],
      [21.5, "川の"],
      [30, "이번에는 아니라고 대답합니다"],
      [40, "ううん"],
      [41.5, "山のじゃない"],
      [50, "이번에는 누구인지 묻습니다"],
      [60, "誰の山？"],
    ),
  );

  it.each([
    { pos: 10.5, target: "07-3-0" },
    { pos: 12, target: "07-3-0" },
    { pos: 20.5, target: "07-3-1" },
    { pos: 22, target: "07-3-1" },
    { pos: 31, target: "07-3-head-2" },
    { pos: 40.5, target: "07-3-2" },
    { pos: 42, target: "07-3-2" },
    { pos: 51, target: "07-3-head-3" },
  ])("$pos초에는 $target", ({ pos, target }) => {
    expect(at(track, pos).target).toBe(target);
  });
});

it("문장 여럿을 이어 읽은 줄은 시간을 나눠 차례로 짚는다", () => {
  const sentence = (s: Sentence) => ({
    ja: s.ja,
    ko: s.ko ?? "",
    ruby: [{ text: s.ja }],
  });
  const joined: ContextCue = {
    kind: "subtitle",
    start: 10,
    end: 20,
    text: "山川",
    lang: "ja",
    card: { sentences: WORDS.map(sentence), whole: true, words: [] },
  };
  const track = noteTrack(LESSON, "07-2", [joined]);
  expect(at(track, 12).target).toBe("07-2-0");
  expect(at(track, 16).target).toBe("07-2-1");
});
