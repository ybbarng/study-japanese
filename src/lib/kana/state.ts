import {
  isNumber,
  isRecord,
  isStringArray,
  readSrsCard,
} from "@/lib/srs-shape";
import { ALL_CARD_IDS, type CardId } from "./data";
import {
  dropDraft,
  type LessonDraft,
  type LessonDrafts,
  putDraft,
  readDrafts,
} from "./lesson-draft";
import { migrateLessons } from "./lesson-migrate";
import { type CardState, newCard, review } from "./srs";

/**
 * 가나 학습 상태 전체. 서버 동기화는 이 JSON 하나를 주고받는 것으로 붙인다.
 * `updatedAt`은 마지막으로 바뀐 시각(ms)이라 두 쪽 중 새것을 고를 때 쓴다.
 */
export interface KanaData {
  version: 1;
  updatedAt: number;
  cards: Partial<Record<CardId, CardState>>;
  /** 끝낸 레슨 id → 끝낸 시각 */
  lessons: Record<string, number>;
  /** 게임 id → 최고 기록 */
  bests: Record<string, number>;
  /** 공부한 날(YYYY-MM-DD, 기기 시간대). 최근 120일만 둔다. */
  days: string[];
  /** 써 보기 연습 기록. 카드 id → 기록 */
  writes: Partial<Record<CardId, WriteRecord>>;
  /** 주간 점검 기록(오래된 것부터, 최근 52번만) */
  checks: CheckRecord[];
  /** 헷갈린 기록. 키는 두 카드 id를 정렬해 `|`로 이은 것(`pairKey`) */
  confusions: Record<string, ConfusionRecord>;
  /** 헷갈리는 짝 묶음 id → 마지막으로 연습한 시각 */
  pairs: Record<string, number>;
  /** 오늘 끝낸 "오늘 할 것" 단계 */
  today: TodayDone;
  /** 빠르게 쓰기(소리 듣고 쓰기 드릴) 글자별 기록. 쓰는 방식마다 따로(손 쓰기와 자판은 걸리는 시간이 다르다, drill.ts) */
  drills: Record<DrillMode, Partial<Record<CardId, DrillStat>>>;
  /** 하다 멈춘 레슨·첫 읽기 id → 멈춘 자리(lesson-draft.ts) */
  drafts: LessonDrafts;
}

/** 빠르게 쓰기 방식: 손으로 그리기 / 자판(로마자) 입력 */
export type DrillMode = "hand" | "keys";
export const DRILL_MODES: readonly DrillMode[] = ["hand", "keys"];

/**
 * 빠르게 쓰기에서 글자 하나를 쓴 기록. 느리거나 자주 틀린 글자를 더 자주 내는 데 쓴다.
 * `miss`·`pace`는 지수 이동 평균이라 최근 판이 무겁다(옛 실수가 언제까지나 끌지 않게).
 */
export interface DrillStat {
  /** 낸 횟수 */
  n: number;
  /** 틀린 정도의 이동 평균(0~1) */
  miss: number;
  /**
   * 맞힌 답의 걸린 시간 ÷ 기본 목표 시간의 이동 평균. 1보다 작으면 목표보다 빠르다. 아직 맞힌 적 없으면 0.
   * 획 수·철자 길이가 다른 글자끼리 견주려고 시간 대신 몫을 둔다.
   */
  pace: number;
  /** 마지막으로 낸 시각(ms) */
  last: number;
}

/** 일주일에 한 번 배운 글자 전체에서 뽑아 보는 시간 잰 점검 */
export interface CheckRecord {
  /** 끝낸 시각(ms) */
  at: number;
  /** 그 주의 월요일(YYYY-MM-DD, 기기 시간대) */
  week: string;
  total: number;
  correct: number;
  /** 첫 문제부터 마지막 답까지 걸린 시간(ms) */
  ms: number;
  /** 틀린 글자 */
  missed: CardId[];
}

/** 정답 대신 다른 글자를 고른 횟수(두 글자 짝마다) */
export interface ConfusionRecord {
  miss: number;
  /** 마지막으로 헷갈린 시각(ms) */
  last: number;
}

export interface TodayDone {
  /** YYYY-MM-DD. 날이 바뀌면 `done`은 지난 것이다 */
  day: string;
  done: string[];
}

/** 헷갈린 기록 키: 두 카드 id를 정렬해 `|`로 잇는다(순서와 상관없이 같은 짝) */
export function pairKey(a: CardId, b: CardId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** 오늘 끝낸 단계들. 날이 바뀌었으면 빈 집합 */
export function doneToday(data: KanaData, now: number): Set<string> {
  return data.today.day === dayKey(now)
    ? new Set(data.today.done)
    : new Set<string>();
}

/** 써 보기에서 한 글자를 다 쓴 기록 */
export interface WriteRecord {
  /** 다 쓴 횟수(단계와 상관없이) */
  done: number;
  /** 빈 칸에 혼자, 한 번도 틀리지 않고 쓴 횟수 */
  solo: number;
  /** 마지막으로 쓴 시각(ms) */
  last: number;
}

export function emptyKanaData(now = 0): KanaData {
  return {
    version: 1,
    updatedAt: now,
    cards: {},
    lessons: {},
    bests: {},
    days: [],
    writes: {},
    checks: [],
    confusions: {},
    pairs: {},
    today: { day: "", done: [] },
    drills: { hand: {}, keys: {} },
    drafts: {},
  };
}

/** 주간 점검 기록은 1년치(52번)만 남긴다 */
export const MAX_CHECKS = 52;

/** "오늘 할 것"의 한 단계를 끝냈다 */
export function markDone(data: KanaData, step: string, now: number): KanaData {
  const done = doneToday(data, now);
  done.add(step);
  return touch({ ...data, today: { day: dayKey(now), done: [...done] } }, now);
}

/**
 * 주간 점검을 끝냈다. 기록을 남기고 오늘 할 것의 "check"를 끝낸 것으로 적는다.
 * 틀린 글자를 앞 상자로 돌리는 일은 문제마다 `answer`가 이미 했다.
 */
export function recordCheck(
  data: KanaData,
  check: Omit<CheckRecord, "week" | "at">,
  week: string,
  now: number,
): KanaData {
  const checks = [...data.checks, { ...check, week, at: now }].slice(
    -MAX_CHECKS,
  );
  return markDone({ ...data, checks }, "check", now);
}

/**
 * 헷갈리는 짝 묶음을 연습했다. 묶음 안 문제를 모두 맞혔으면 그 묶음 글자끼리의 헷갈린 기록을
 * 하나씩 덜어 낸다(고친 짝이 언제까지나 맨 앞에 나오지 않게).
 */
export function recordPairs(
  data: KanaData,
  groupId: string,
  cards: readonly CardId[],
  allCorrect: boolean,
  now: number,
): KanaData {
  const confusions = { ...data.confusions };
  if (allCorrect)
    for (const a of cards)
      for (const b of cards) {
        if (a >= b) continue;
        const k = pairKey(a, b);
        const r = confusions[k];
        if (!r) continue;
        if (r.miss <= 1) delete confusions[k];
        else confusions[k] = { ...r, miss: r.miss - 1 };
      }
  return markDone(
    {
      ...data,
      confusions,
      pairs: { ...data.pairs, [groupId]: now },
    },
    "pairs",
    now,
  );
}

/** 써 보기에서 글자 하나를 다 썼다. `solo`는 빈 칸에 혼자 틀림 없이 썼는지 */
export function recordWrite(
  data: KanaData,
  id: CardId,
  solo: boolean,
  now: number,
): KanaData {
  const prev = data.writes[id] ?? { done: 0, solo: 0, last: 0 };
  const next: WriteRecord = {
    done: prev.done + 1,
    solo: prev.solo + (solo ? 1 : 0),
    last: now,
  };
  return touch({ ...data, writes: { ...data.writes, [id]: next } }, now);
}

export function dayKey(now: number): string {
  const d = new Date(now);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** 바뀐 시각과 공부한 날을 적는다(상태를 바꾸는 함수가 모두 마지막에 부른다) */
export function touch(data: KanaData, now: number): KanaData {
  const today = dayKey(now);
  const days = data.days.includes(today)
    ? data.days
    : [...data.days, today].slice(-120);
  return { ...data, updatedAt: now, days };
}

/** 글자를 배우기 시작한다(이미 있는 카드는 그대로). */
export function introduce(
  data: KanaData,
  ids: readonly CardId[],
  now: number,
): KanaData {
  const cards = { ...data.cards };
  for (const id of ids) if (!cards[id]) cards[id] = newCard(now);
  return touch({ ...data, cards }, now);
}

/**
 * 문제에 답했다. 없는 카드면 새로 만들고 답을 적는다.
 * 틀렸을 때 고른 글자(`picked`)를 주면 두 글자가 헷갈린 기록도 남긴다(같은 글자 종류끼리만).
 */
export function answer(
  data: KanaData,
  id: CardId,
  correct: boolean,
  now: number,
  picked?: CardId,
): KanaData {
  const card = data.cards[id] ?? newCard(now);
  let confusions = data.confusions;
  if (
    !correct &&
    picked &&
    picked !== id &&
    picked.split(":")[0] === id.split(":")[0]
  ) {
    const k = pairKey(id, picked);
    const prev = confusions[k];
    confusions = {
      ...confusions,
      [k]: { miss: (prev?.miss ?? 0) + 1, last: now },
    };
  }
  return touch(
    {
      ...data,
      confusions,
      cards: { ...data.cards, [id]: review(card, correct, now) },
    },
    now,
  );
}

export function completeLesson(
  data: KanaData,
  lessonId: string,
  now: number,
): KanaData {
  const drafts = dropDraft(data.drafts, lessonId);
  if (data.lessons[lessonId]) return touch({ ...data, drafts }, now);
  return touch(
    { ...data, drafts, lessons: { ...data.lessons, [lessonId]: now } },
    now,
  );
}

/**
 * 레슨을 멈춘 자리를 적는다. null이면 지운다("처음부터"). 장을 넘긴 것만으로 공부한 날이 되지 않게
 * 공부한 날은 적지 않고 바뀐 시각만 올린다(서버와 맞추려고).
 */
export function saveDraft(
  data: KanaData,
  lessonId: string,
  draft: Omit<LessonDraft, "at"> | null,
  now: number,
): KanaData {
  return {
    ...data,
    updatedAt: now,
    drafts: draft
      ? putDraft(data.drafts, lessonId, { ...draft, at: now })
      : dropDraft(data.drafts, lessonId),
  };
}

/** 최고 기록. `higherIsBetter`가 거짓이면(걸린 시간 등) 작을수록 좋다. */
export function recordBest(
  data: KanaData,
  gameId: string,
  score: number,
  now: number,
  higherIsBetter = true,
): { data: KanaData; isNew: boolean } {
  const prev = data.bests[gameId];
  const isNew =
    prev === undefined || (higherIsBetter ? score > prev : score < prev);
  if (!isNew) return { data: touch(data, now), isNew };
  return {
    data: touch({ ...data, bests: { ...data.bests, [gameId]: score } }, now),
    isNew,
  };
}

/** 오늘까지 이어서 공부한 날 수(오늘 안 했으면 어제까지). */
export function streak(data: KanaData, now: number): number {
  const set = new Set(data.days);
  let n = 0;
  let t = now;
  if (!set.has(dayKey(t))) t -= 86_400_000;
  while (set.has(dayKey(t))) {
    n += 1;
    t -= 86_400_000;
  }
  return n;
}

// ─── 내보내기·들여오기 ──────────────────────────────────

const cardIdSet = new Set<string>(ALL_CARD_IDS);

// 모양 확인은 zod 없이 손으로 한다(가나 상태는 모든 화면의 아래 막대가 읽는다, srs-shape.ts).

class KanaShapeError extends Error {
  constructor(where: string) {
    super(`가나 상태 모양이 틀립니다: ${where}`);
    this.name = "KanaShapeError";
  }
}

function readCard(v: unknown, id: string): CardState {
  const card = readSrsCard(v);
  if (!card) throw new KanaShapeError(`cards.${id}`);
  return card;
}

function readNumbers(v: unknown, where: string): Record<string, number> {
  if (!isRecord(v)) throw new KanaShapeError(where);
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (!isNumber(n)) throw new KanaShapeError(`${where}.${k}`);
    out[k] = n;
  }
  return out;
}

function readWrites(v: unknown): Partial<Record<CardId, WriteRecord>> {
  // 써 보기가 생기기 전에 저장한 상태에는 없다
  if (v === undefined) return {};
  if (!isRecord(v)) throw new KanaShapeError("writes");
  const out: Partial<Record<CardId, WriteRecord>> = {};
  for (const [k, r] of Object.entries(v)) {
    if (
      !isRecord(r) ||
      !isNumber(r.done) ||
      !isNumber(r.solo) ||
      !isNumber(r.last)
    )
      throw new KanaShapeError(`writes.${k}`);
    if (cardIdSet.has(k))
      out[k as CardId] = { done: r.done, solo: r.solo, last: r.last };
  }
  return out;
}

// 아래 넷은 2026-12 기억 유지(주간 점검·헷갈리는 짝·오늘 할 것 흐름)와 함께 생겼다.
// 그 전에 저장한 상태에는 없으므로 없으면 빈 값으로 읽는다.

function readChecks(v: unknown): CheckRecord[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new KanaShapeError("checks");
  return v.map((r, i) => {
    if (
      !isRecord(r) ||
      !isNumber(r.at) ||
      typeof r.week !== "string" ||
      !isNumber(r.total) ||
      !isNumber(r.correct) ||
      !isNumber(r.ms) ||
      !isStringArray(r.missed)
    )
      throw new KanaShapeError(`checks.${i}`);
    return {
      at: r.at,
      week: r.week,
      total: r.total,
      correct: r.correct,
      ms: r.ms,
      missed: r.missed.filter((id) => cardIdSet.has(id)) as CardId[],
    };
  });
}

function readConfusions(v: unknown): Record<string, ConfusionRecord> {
  if (v === undefined) return {};
  if (!isRecord(v)) throw new KanaShapeError("confusions");
  const out: Record<string, ConfusionRecord> = {};
  for (const [k, r] of Object.entries(v)) {
    if (!isRecord(r) || !isNumber(r.miss) || !isNumber(r.last))
      throw new KanaShapeError(`confusions.${k}`);
    const ids = k.split("|");
    if (ids.length === 2 && ids.every((id) => cardIdSet.has(id)))
      out[k] = { miss: r.miss, last: r.last };
  }
  return out;
}

// 빠르게 쓰기 기록은 2026-12에 생겼다. 그 전에 저장한 상태에는 없다.
function readDrills(v: unknown): KanaData["drills"] {
  const out: KanaData["drills"] = { hand: {}, keys: {} };
  if (v === undefined) return out;
  if (!isRecord(v)) throw new KanaShapeError("drills");
  for (const mode of DRILL_MODES) {
    const byCard = v[mode];
    if (byCard === undefined) continue;
    if (!isRecord(byCard)) throw new KanaShapeError(`drills.${mode}`);
    for (const [k, r] of Object.entries(byCard)) {
      if (
        !isRecord(r) ||
        !isNumber(r.n) ||
        !isNumber(r.miss) ||
        !isNumber(r.pace) ||
        !isNumber(r.last)
      )
        throw new KanaShapeError(`drills.${mode}.${k}`);
      if (cardIdSet.has(k))
        out[mode][k as CardId] = {
          n: r.n,
          miss: r.miss,
          pace: r.pace,
          last: r.last,
        };
    }
  }
  return out;
}

function readToday(v: unknown): TodayDone {
  if (v === undefined) return { day: "", done: [] };
  if (!isRecord(v) || typeof v.day !== "string" || !isStringArray(v.done))
    throw new KanaShapeError("today");
  return { day: v.day, done: v.done };
}

export function serializeKanaData(data: KanaData): string {
  const {
    version,
    updatedAt,
    cards,
    lessons,
    bests,
    days,
    writes,
    checks,
    confusions,
    pairs,
    today,
    drills,
    drafts,
  } = data;
  return JSON.stringify({
    version,
    updatedAt,
    cards,
    lessons,
    bests,
    days,
    writes,
    checks,
    confusions,
    pairs,
    today,
    drills,
    drafts,
  });
}

/** JSON을 읽어 상태로. 모양이 틀리면 오류를 던진다. 모르는 카드 id는 버린다. */
export function parseKanaData(json: string): KanaData {
  const raw: unknown = JSON.parse(json);
  if (!isRecord(raw) || raw.version !== 1) throw new KanaShapeError("version");
  if (!isNumber(raw.updatedAt)) throw new KanaShapeError("updatedAt");
  if (!isRecord(raw.cards)) throw new KanaShapeError("cards");
  if (!isStringArray(raw.days)) throw new KanaShapeError("days");
  const cards: Partial<Record<CardId, CardState>> = {};
  for (const [k, v] of Object.entries(raw.cards)) {
    const card = readCard(v, k);
    if (cardIdSet.has(k)) cards[k as CardId] = card;
  }
  return {
    version: 1,
    updatedAt: raw.updatedAt,
    cards,
    // 옛 18레슨 기록은 25일 과정 id로 옮긴다(lesson-migrate.ts)
    lessons: migrateLessons(readNumbers(raw.lessons, "lessons")),
    bests: readNumbers(raw.bests, "bests"),
    days: raw.days,
    writes: readWrites(raw.writes),
    checks: readChecks(raw.checks),
    confusions: readConfusions(raw.confusions),
    pairs: raw.pairs === undefined ? {} : readNumbers(raw.pairs, "pairs"),
    today: readToday(raw.today),
    drills: readDrills(raw.drills),
    drafts: readDrafts(raw.drafts),
  };
}
