import { describe, expect, it } from "vitest";
import type { ContextCue } from "@/lib/context/cues";
import { exerciseMarks, exerciseSections } from "./exercise";

// 교재 글이 아니라 모양만 같은 가짜 연습 문제. [앞 줄이 끝난 뒤 쉬는 초, 글] — 한글이 있거나 숫자면 한국어 줄
function cues(...lines: [number, string][]): ContextCue[] {
  let at = 0;
  return lines.map(([gap, text]) => {
    const start = at + gap;
    at = start + 1;
    return {
      kind: "subtitle",
      start,
      end: at,
      text,
      lang: /[가-힣\d]/u.test(text) ? "ko" : "ja",
    };
  });
}

const read = (lines: ContextCue[]) =>
  exerciseSections(lines)?.map((s) => ({
    instruction: s.instruction,
    sample: s.sample && texts(s.sample),
    questions: s.questions.map(texts),
  })) ?? null;
const texts = (q: {
  given: { ja: { ja: string } | null; ko: string }[];
  answers: { ja: { ja: string } | null; ko: string }[];
}) => [
  q.given.map((g) => g.ja?.ja ?? g.ko),
  q.answers.map((g) => g.ja?.ja ?? g.ko),
];

const HEAD: [number, string][] = [
  [3, "연습 문제"],
  [1, "1."],
  [0.7, "주어진 두 단어를 써서"],
  [0.4, "문장을 만들어 보세요."],
  [1.3, "보기"],
  [0.7, "山"],
  [0.5, "花"],
  [1, "山の花。"],
];

describe("연습 문제 음성의 자막에서 문제지 짜기", () => {
  it("지시문·보기·주어진 말·정답을 나눈다", () => {
    expect(
      read(
        cues(
          ...HEAD,
          [1, "1."],
          [0.7, "川"],
          [0.5, "花"],
          [3.2, "川の花。"],
          [3.3, "2."],
          [0.7, "空"],
          [0.5, "花"],
          [3.2, "空の花。"],
        ),
      ),
    ).toEqual([
      {
        instruction: "주어진 두 단어를 써서 문장을 만들어 보세요.",
        sample: [["山", "花"], ["山の花。"]],
        questions: [
          [["川", "花"], ["川の花。"]],
          [["空", "花"], ["空の花。"]],
        ],
      },
    ]);
  });

  it("「1,」처럼 쉼표로 적힌 번호도 번호로 읽는다", () => {
    const got = read(
      cues(
        ...HEAD,
        [1, "1,"],
        [0.7, "川"],
        [3, "川の花。"],
        [3, "2,"],
        [0.7, "空"],
        [3, "空の花。"],
      ),
    );
    expect(got?.[0].questions).toEqual([
      [["川"], ["川の花。"]],
      [["空"], ["空の花。"]],
    ]);
  });

  it("지시문에 덧붙인 말까지 한 지시문으로 본다", () => {
    const got = read(
      cues(
        [3, "연습 문제"],
        [1, "주어진 말로 문장을 만들어 보세요."],
        [0.8, "여기에서는 짧은 꼴로 연습합시다."],
        [1.3, "보기"],
        [0.7, "山"],
        [1, "山の花。"],
        [1, "1."],
        [0.7, "川"],
        [3, "川の花。"],
        [3, "2."],
        [0.7, "空"],
        [3, "空の花。"],
      ),
    );
    expect(got?.map((s) => s.instruction)).toEqual([
      "주어진 말로 문장을 만들어 보세요. 여기에서는 짧은 꼴로 연습합시다.",
    ]);
  });

  it("번호를 받아 적지 못했으면 길게 쉰 곳에서 다음 문제로, 짧게 쉬면 같은 문제의 다른 정답으로 본다", () => {
    expect(
      read(
        cues(
          ...HEAD,
          [2, "川"],
          [0.5, "花"],
          [3.2, "川の花。"],
          [3.2, "川の花だ。"],
          [4.5, "空"],
          [0.5, "花"],
          [3.2, "空の花。"],
        ),
      )?.[0].questions,
    ).toEqual([
      [
        ["川", "花"],
        ["川の花。", "川の花だ。"],
      ],
      [["空", "花"], ["空の花。"]],
    ]);
  });

  it("한국어 문장을 일본어로 옮기는 문제는 한국어 줄이 주어진 말이다", () => {
    expect(
      read(
        cues(
          [3, "주어진 한국어 문장을 일본어로 만들어 보세요."],
          [1, "1."],
          [0.7, "산이야."],
          [1.3, "山だ。"],
          [4.5, "강이야."],
          [1.3, "川だ。"],
        ),
      )?.[0].questions,
    ).toEqual([
      [["산이야."], ["山だ。"]],
      [["강이야."], ["川だ。"]],
    ]);
  });

  it("대답의 첫마디를 끊어 읽었으면 나머지와 한 문장으로 잇는다", () => {
    const sheet = read(
      cues(
        [3, "일본어 질문에 대답해 보세요."],
        [1.3, "보기"],
        [0.7, "山？"],
        [1, "はい"],
        [0.4, "山だ。"],
        [1, "1."],
        [0.7, "川？"],
        [3.2, "はい"],
        [0.4, "川だ。"],
        [3.3, "2."],
        [0.7, "花？"],
        [3.2, "はい"],
        [0.4, "花だ。"],
      ),
    );
    expect(sheet?.[0]).toMatchObject({
      sample: [["山？"], ["はい、山だ。"]],
      questions: [
        [["川？"], ["はい、川だ。"]],
        [["花？"], ["はい、花だ。"]],
      ],
    });
  });

  it("첫마디를 「いいえ?」로 받아 적었어도 나머지와 한 문장으로 잇는다", () => {
    const got = read(
      cues(
        ...HEAD,
        [1, "1."],
        [0.7, "山ですか。"],
        [3, "いいえ?"],
        [0.2, "山じゃありません。"],
        [3, "2."],
        [0.7, "川ですか。"],
        [3, "いいえ、川じゃありません。"],
      ),
    );
    expect(got?.[0].questions.map(([, answers]) => answers)).toEqual([
      ["いいえ、山じゃありません。"],
      ["いいえ、川じゃありません。"],
    ]);
  });

  it("정답이 빠진 문제가 하나라도 있으면 문제지를 짜지 않는다", () => {
    expect(
      read(
        cues(
          ...HEAD,
          [1, "1."],
          [0.7, "川"],
          [3, "2."],
          [0.7, "空"],
          [3.2, "空の花。"],
        ),
      ),
    ).toBeNull();
  });

  it("음성이 지시문·보기·문제를 읽는 시각마다 짚을 자리를 준다", () => {
    const lines = cues(
      ...HEAD,
      [1, "1."],
      [0.7, "川"],
      [3.2, "川の花。"],
      [3.3, "2."],
      [0.7, "空"],
      [3.2, "空の花。"],
    );
    const sections = exerciseSections(lines);
    expect(exerciseMarks("07-5", sections ?? [])).toEqual([
      { start: lines[1].start, target: "07-5-section-0" },
      { start: lines[4].start, target: "07-5-question-0-sample" },
      { start: lines[8].start, target: "07-5-question-0-0" },
      { start: lines[10].start, target: "07-5-question-0-0-answer" },
      { start: lines[11].start, target: "07-5-question-0-1" },
      { start: lines[13].start, target: "07-5-question-0-1-answer" },
    ]);
  });
});
