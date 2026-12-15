import { isCount, isNumber, isRecord, isStringArray } from "@/lib/srs-shape";
import { ALL_CARD_IDS, type CardId } from "./data";
import type { Question } from "./quiz";

/**
 * 하다 멈춘 레슨의 자리. 가나 진도(`KanaData.drafts`)에 레슨 id마다 하나씩 두어, 화면을 닫거나 기기를
 * 바꿔도 멈춘 단계의 그 문제부터 이어 한다. 레슨을 끝내면 지운다.
 *
 * 문제는 씨앗(`seed`)으로 다시 만든다(같은 씨앗이면 같은 문제·순서). 그때의 복습 상태로 고르는 문제
 * (섞어 복습·점검)만 풀다 보면 상태가 바뀌어 다시 만들 수 없으므로, 그 단계에 있는 동안 문제째 적어 둔다.
 */
export interface LessonDraft {
  /** 마지막으로 적은 시각(ms) */
  at: number;
  seed: number;
  /** 멈춘 단계(lesson-runner·check-day·bridge-reader의 단계 이름) */
  step: string;
  /** 그 단계 안의 자리. 단계에 막 들어섰으면 없다 */
  pos?: StepPos;
  /** 섞어 복습·점검 단계의 문제 */
  questions?: Question[];
  /** 앞 단계들의 결과(끝 화면에 보인다) */
  results: DraftResults;
}

/** 한 단계 안에서 다음에 할 자리와 거기까지의 셈 */
export interface StepPos {
  /** 다음에 할 문제·장·글자(0부터) */
  i: number;
  correct?: number;
  combo?: number;
  bestCombo?: number;
  missed?: CardId[];
  /** 틀려서 끝에 다시 내는 문제의 원래 차례 */
  retry?: number[];
  /** 점검을 시작한 뒤 지금까지 걸린 시간(ms) */
  ms?: number;
}

interface Score {
  correct: number;
  total: number;
}

export interface DraftResults {
  quiz?: Score & { bestCombo: number; missed: CardId[] };
  mix?: Score;
  game?: Score;
  type?: Score;
  check?: Score & { ms: number; missed: CardId[] };
}

export type LessonDrafts = Record<string, LessonDraft>;

/** 멈춰 둔 레슨은 최근 것만 남긴다(서버와 주고받는 진도 문서가 커지지 않게) */
export const MAX_DRAFTS = 5;

const STEP_LABEL: Record<string, string> = {
  intro: "소개",
  quiz: "알아보기",
  write: "쓰기",
  mix: "섞어 복습",
  game: "게임",
  type: "입력",
  words: "낱말 읽기",
  check: "점검",
  fix: "틀린 글자 되돌리기",
  fixquiz: "틀린 글자 맞히기",
  read: "문장 읽기",
};

/** "쓰기 3번째"처럼 어디서 이어 하는지 */
export function draftLabel(draft: LessonDraft): string {
  const label = STEP_LABEL[draft.step] ?? "하던 곳";
  return draft.pos && draft.pos.i > 0
    ? `${label} ${draft.pos.i + 1}번째`
    : label;
}

/** 자리를 적는다. 오래된 것부터 덜어 `MAX_DRAFTS`개만 남긴다 */
export function putDraft(
  drafts: LessonDrafts,
  lessonId: string,
  draft: LessonDraft,
): LessonDrafts {
  const all = Object.entries({ ...drafts, [lessonId]: draft });
  return Object.fromEntries(
    all.sort(([, a], [, b]) => b.at - a.at).slice(0, MAX_DRAFTS),
  );
}

export function dropDraft(
  drafts: LessonDrafts,
  lessonId: string,
): LessonDrafts {
  const { [lessonId]: _, ...rest } = drafts;
  return rest;
}

/**
 * 틀린 문제를 끝에 다시 붙인 문제 줄. 다시 낼 때는 보기 차례를 뒤집는다(자리를 외워 맞히지 않게)
 */
export function withRetries(
  questions: readonly Question[],
  retry: readonly number[],
): Question[] {
  return [
    ...questions,
    ...retry
      .filter((i) => i < questions.length)
      .map((i) => ({
        ...questions[i],
        choices: [...questions[i].choices].reverse(),
      })),
  ];
}

// ─── 모양 확인 ──────────────────────────────────
// 자리는 잃어도 처음부터 하면 그만이라, 모양이 틀린 것은 오류를 던지지 않고 그 레슨 자리만 버린다.

const cardIds = new Set<string>(ALL_CARD_IDS);
const isCardList = (v: unknown): v is CardId[] =>
  isStringArray(v) && v.every((id) => cardIds.has(id));

const optional = <T>(v: unknown, is: (v: unknown) => v is T) =>
  v === undefined || is(v);

function isPos(v: unknown): v is StepPos {
  return (
    isRecord(v) &&
    isCount(v.i) &&
    optional(v.correct, isCount) &&
    optional(v.combo, isCount) &&
    optional(v.bestCombo, isCount) &&
    optional(v.missed, isCardList) &&
    (v.retry === undefined ||
      (Array.isArray(v.retry) && v.retry.every(isCount))) &&
    optional(v.ms, isNumber)
  );
}

function isQuestions(v: unknown): v is Question[] {
  return (
    Array.isArray(v) &&
    v.every(
      (q) =>
        isRecord(q) &&
        (q.kind === "sound-to-char" || q.kind === "char-to-sound") &&
        isCardList([q.answer]) &&
        isCardList(q.choices),
    )
  );
}

function isResults(v: unknown): v is DraftResults {
  if (!isRecord(v)) return false;
  return Object.entries(v).every(([k, r]) => {
    if (r === undefined) return true;
    if (!isRecord(r) || !isCount(r.correct) || !isCount(r.total)) return false;
    if (k === "quiz") return isCount(r.bestCombo) && isCardList(r.missed);
    if (k === "check") return isNumber(r.ms) && isCardList(r.missed);
    return k === "mix" || k === "game" || k === "type";
  });
}

export function readDrafts(v: unknown): LessonDrafts {
  if (!isRecord(v)) return {};
  const out: LessonDrafts = {};
  for (const [id, d] of Object.entries(v)) {
    if (
      !isRecord(d) ||
      !isNumber(d.at) ||
      !isNumber(d.seed) ||
      typeof d.step !== "string" ||
      !optional(d.pos, isPos) ||
      !optional(d.questions, isQuestions) ||
      !isResults(d.results)
    )
      continue;
    out[id] = {
      at: d.at,
      seed: d.seed,
      step: d.step,
      ...(d.pos ? { pos: d.pos as StepPos } : {}),
      ...(d.questions ? { questions: d.questions as Question[] } : {}),
      results: d.results,
    };
  }
  return out;
}
