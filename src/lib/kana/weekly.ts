import { type CardId, hasAudio, parseCardId } from "./data";
import { makeQuestion, type Question, type Rng, shuffle } from "./quiz";
import { DAY } from "./srs";
import { type CheckRecord, dayKey, type KanaData } from "./state";

/**
 * 주간 점검: 일주일에 한 번 배운 글자 전체에서 뽑아 시간을 재고 푼다.
 * 간격 반복은 "잊을 때가 된 글자"만 내므로, 오래 안 나온 글자를 정말 기억하는지는 따로 본다.
 * 틀린 글자는 문제마다 `answer`가 상자 0(10분 뒤 다시)으로 돌린다.
 */

/** 점검을 열 만큼 배운 글자 수 */
export const CHECK_MIN_CARDS = 10;
/** 한 번에 낼 문제 수 */
export const CHECK_SIZE = 20;

/** 그 주의 월요일(YYYY-MM-DD, 기기 시간대) */
export function weekKey(now: number): string {
  const d = new Date(now);
  const back = (d.getDay() + 6) % 7; // 월요일 0
  // 시간대가 바뀌는 날에도 날짜가 밀리지 않게 정오로 옮겨 뺀다
  d.setHours(12, 0, 0, 0);
  return dayKey(d.getTime() - back * DAY);
}

/** 이번 주 점검 기록(없으면 null) */
export function thisWeekCheck(data: KanaData, now: number): CheckRecord | null {
  const week = weekKey(now);
  return data.checks.findLast((c) => c.week === week) ?? null;
}

/** 이번 주 점검을 아직 안 했고, 점검할 만큼 배웠는지 */
export function checkDue(data: KanaData, now: number): boolean {
  return (
    Object.keys(data.cards).length >= CHECK_MIN_CARDS &&
    thisWeekCheck(data, now) === null
  );
}

/**
 * 점검에 낼 글자. 절반은 약한 글자(많이 틀림·낮은 상자·마지막에 틀림), 나머지는 남은 글자에서 고루.
 * 배운 글자가 `size`보다 적으면 모두 낸다.
 */
export function pickCheckCards(
  data: KanaData,
  rng: Rng,
  size = CHECK_SIZE,
): CardId[] {
  const entries = Object.entries(data.cards) as [
    CardId,
    NonNullable<KanaData["cards"][CardId]>,
  ][];
  if (entries.length <= size) return shuffle(entries, rng).map(([id]) => id);
  const weakness = (c: (typeof entries)[number][1]) =>
    c.lapses * 2 + (c.lastCorrect ? 0 : 3) - c.box;
  const weakFirst = [...entries].sort(
    ([ka, a], [kb, b]) => weakness(b) - weakness(a) || (ka < kb ? -1 : 1),
  );
  const weak = weakFirst.slice(0, Math.floor(size / 2)).map(([id]) => id);
  const rest = shuffle(
    entries.map(([id]) => id).filter((id) => !weak.includes(id)),
    rng,
  ).slice(0, size - weak.length);
  return shuffle([...weak, ...rest], rng);
}

/** 점검 문제: 소리가 있는 글자는 소리→글자와 글자→소리를 번갈아, 없으면 글자→소리 */
export function makeCheck(data: KanaData, rng: Rng): Question[] {
  const cards = pickCheckCards(data, rng);
  const learned = Object.keys(data.cards) as CardId[];
  return cards.map((id, i) => {
    const { script, soundId } = parseCardId(id);
    const pool = learned.filter((c) => parseCardId(c).script === script);
    const kind =
      hasAudio(soundId) && i % 2 === 0 ? "sound-to-char" : "char-to-sound";
    return makeQuestion(id, pool, kind, rng);
  });
}

/** 주별 점수 흐름의 점 하나 */
export interface WeekPoint {
  week: string;
  /** 맞힌 비율(0~100, 반올림) */
  percent: number;
  /** 한 문제 평균 걸린 초(소수 한 자리) */
  secPerItem: number;
  total: number;
  correct: number;
}

/** 주마다 그 주의 마지막 점검 하나로 점을 찍는다(오래된 주부터, 최근 `weeks`주) */
export function weeklyTrend(
  checks: readonly CheckRecord[],
  weeks = 13,
): WeekPoint[] {
  const byWeek = new Map<string, CheckRecord>();
  for (const c of checks) byWeek.set(c.week, c);
  return [...byWeek.values()]
    .sort((a, b) => (a.week < b.week ? -1 : 1))
    .slice(-weeks)
    .map((c) => ({
      week: c.week,
      percent: c.total ? Math.round((c.correct / c.total) * 100) : 0,
      secPerItem: c.total ? Math.round(c.ms / c.total / 100) / 10 : 0,
      total: c.total,
      correct: c.correct,
    }));
}
