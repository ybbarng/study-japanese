import { describe, expect, it } from "vitest";
import { todayFlow } from "./daily";
import {
  draftLabel,
  type LessonDraft,
  MAX_DRAFTS,
  putDraft,
  withRetries,
} from "./lesson-draft";
import type { Question } from "./quiz";
import {
  completeLesson,
  emptyKanaData,
  parseKanaData,
  saveDraft,
  serializeKanaData,
} from "./state";

const T0 = Date.UTC(2027, 0, 1);

const QUESTIONS: Question[] = [
  {
    kind: "char-to-sound",
    answer: "hira:a",
    choices: ["hira:a", "hira:i", "hira:u"],
  },
  {
    kind: "sound-to-char",
    answer: "hira:i",
    choices: ["hira:u", "hira:i", "hira:a"],
  },
];

const draft = (over: Partial<LessonDraft> = {}): LessonDraft => ({
  at: T0,
  seed: 7,
  step: "quiz",
  pos: {
    i: 3,
    correct: 2,
    combo: 0,
    bestCombo: 2,
    missed: ["hira:a"],
    retry: [2],
  },
  results: {},
  ...over,
});

describe("멈춘 자리 적기", () => {
  it("적은 자리는 내보냈다 다시 읽어도 그대로다", () => {
    const saved = saveDraft(
      emptyKanaData(),
      "d02",
      draft({
        step: "mix",
        questions: QUESTIONS,
        results: {
          quiz: { correct: 9, total: 10, bestCombo: 5, missed: ["hira:a"] },
        },
      }),
      T0,
    );
    expect(parseKanaData(serializeKanaData(saved)).drafts).toEqual(
      saved.drafts,
    );
  });

  it("자리만 적으면 서버로 보낼 새 기록이 되지만 공부한 날로 세지 않는다", () => {
    const d = saveDraft(emptyKanaData(), "d01", draft(), T0 + 5);
    expect(d.updatedAt).toBe(T0 + 5);
    expect(d.drafts.d01.at).toBe(T0 + 5);
    expect(d.days).toEqual([]);
  });

  it("레슨을 끝내거나 처음부터 하면 그 레슨 자리만 지운다", () => {
    let d = saveDraft(emptyKanaData(), "d01", draft(), T0);
    d = saveDraft(d, "d02", draft(), T0);
    expect(Object.keys(completeLesson(d, "d01", T0).drafts)).toEqual(["d02"]);
    expect(Object.keys(saveDraft(d, "d02", null, T0).drafts)).toEqual(["d01"]);
  });

  it("끝낸 레슨을 다시 하다 끝내도 자리를 지운다", () => {
    let d = completeLesson(emptyKanaData(), "d01", T0);
    d = saveDraft(d, "d01", draft(), T0 + 1);
    expect(completeLesson(d, "d01", T0 + 2).drafts).toEqual({});
  });

  it("오래 안 연 자리부터 덜어 낸다", () => {
    let all = {};
    for (let k = 0; k <= MAX_DRAFTS; k++)
      all = putDraft(all, `d0${k}`, draft({ at: T0 + k }));
    expect(Object.keys(all)).toHaveLength(MAX_DRAFTS);
    expect(all).not.toHaveProperty("d00");
  });
});

describe("멈춘 자리 읽기", () => {
  const parseWith = (drafts: unknown) =>
    parseKanaData(
      JSON.stringify({
        ...JSON.parse(serializeKanaData(emptyKanaData(T0))),
        drafts,
      }),
    ).drafts;

  it("자리를 적기 전의 옛 기록은 빈 자리로 읽는다", () => {
    expect(parseWith(undefined)).toEqual({});
  });

  it.each([
    ["없는 글자", draft({ pos: { i: 1, missed: ["hira:zzz" as "hira:a"] } })],
    ["음수 자리", draft({ pos: { i: -1 } })],
    ["모양이 다른 문제", draft({ questions: [{}] as unknown as Question[] })],
    ["결과 없는 씨앗", { at: T0, seed: "x", step: "quiz" }],
  ])("%s이면 그 레슨 자리만 버리고 나머지는 지킨다", (_, broken) => {
    expect(parseWith({ d01: broken, d02: draft() })).toEqual({ d02: draft() });
  });
});

describe("withRetries", () => {
  it("틀린 문제를 끝에 보기 차례만 뒤집어 다시 붙인다", () => {
    const queue = withRetries(QUESTIONS, [1]);
    expect(queue).toHaveLength(3);
    expect(queue[2]).toEqual({
      ...QUESTIONS[1],
      choices: ["hira:a", "hira:i", "hira:u"],
    });
  });

  it("문제 수가 줄어 없는 차례는 건너뛴다", () => {
    expect(withRetries(QUESTIONS, [9])).toEqual(QUESTIONS);
  });
});

describe("어디서 이어 하는지 보이기", () => {
  it("몇 번째인지까지 말하고, 막 들어선 단계는 단계 이름만 말한다", () => {
    expect(draftLabel(draft({ step: "write", pos: { i: 2 } }))).toBe(
      "쓰기 3번째",
    );
    expect(draftLabel(draft({ step: "type", pos: undefined }))).toBe("입력");
  });

  it("가나 홈 오늘 할 것이 하던 곳을 알려 준다", () => {
    const d = saveDraft(
      emptyKanaData(),
      "d01",
      draft({ step: "write", pos: { i: 2 } }),
      T0,
    );
    const lesson = todayFlow(d, T0).find((s) => s.id === "lesson");
    expect(lesson?.sub).toBe("하던 곳: 쓰기 3번째부터 이어서 해요");
  });
});
