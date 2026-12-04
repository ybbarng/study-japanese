import {
  DAY_MS,
  daysInMonth,
  kstDate,
  kstDaysBetween,
  kstMidnight,
} from "./kst";
import type { KANA_PLAN, StudyPlan } from "./schedule";

// 기대 일정과 빠름·지연 판정. 일정한 간격으로 해 나간다고 할 때 강·과·레슨마다 끝낼 날을 정하고,
// 끝낸 날(또는 오늘)과 견준다. 날짜는 모두 한국 날짜로 센다.
// 책마다 계획 모양(달 범위, 주 범위)은 달라도 "구간 하나에 단위들을 고르게"로 같은 함수를 쓴다.

/** 첫날부터 days일 동안 단위들을 고르게 놓은 구간 */
export interface PaceSegment<K> {
  /** 구간 첫날 한국 0시 ms */
  firstDayMs: number;
  days: number;
  units: readonly K[];
  /** 첫 단위와 같은 날에 덧붙이는 단위(일무따 0강 오리엔테이션) */
  withFirst?: readonly K[];
}

/**
 * 구간마다 첫 단위는 첫날, 마지막 단위는 마지막 날에 놓고 사이를 고르게(반올림) 나눈다.
 * 달마다 그달 첫날 시작해 마지막 날 끝내므로, 달 범위를 그달 안에 다 끝낸다.
 * 단위가 하나뿐이면 마지막 날에 둔다.
 */
export function spreadDays<K>(
  segments: readonly PaceSegment<K>[],
): Map<K, number> {
  const out = new Map<K, number>();
  for (const s of segments) {
    const n = s.units.length;
    for (const k of s.withFirst ?? []) out.set(k, s.firstDayMs);
    s.units.forEach((k, i) => {
      const offset =
        n === 1 ? s.days - 1 : Math.round((i * (s.days - 1)) / (n - 1));
      out.set(k, s.firstDayMs + offset * DAY_MS);
    });
  }
  return out;
}

/** 달 범위 계획(일무따·일문따)을 구간으로: 달마다 범위 안의 번호를 그달에 고르게. 0은 1과 같은 날 */
export function monthSegments(plan: StudyPlan): PaceSegment<number>[] {
  return plan.months.map((m) => {
    const units: number[] = [];
    for (let no = Math.max(m.from, 1); no <= m.to; no++) units.push(no);
    return {
      firstDayMs: kstMidnight(plan.year, m.month, 1),
      days: daysInMonth(plan.year, m.month),
      units,
      ...(m.from === 0 ? { withFirst: [0] } : {}),
    };
  });
}

/** 가나 계획을 구간으로: 레슨 목록 차례대로 첫날부터 하루 하나(레슨 수만큼의 날에 고르게 = 하루 하나) */
export function kanaSegments(
  plan: typeof KANA_PLAN,
  lessons: readonly { id: string }[],
): PaceSegment<string>[] {
  if (lessons.length === 0) return [];
  return [
    {
      firstDayMs: kstMidnight(plan.year, plan.month, plan.firstDay),
      days: lessons.length,
      units: lessons.map((l) => l.id),
    },
  ];
}

export type UnitPace =
  /** 아직 기대 날짜 전이고 안 끝냄 */
  | { kind: "upcoming" }
  /** 오늘이 기대 날짜이고 안 끝냄 */
  | { kind: "today" }
  /** 기대 날짜가 지났는데 안 끝냄 */
  | { kind: "late"; days: number }
  /** 기대 날짜보다 일찍 끝냄(시작 전에 끝낸 것도) */
  | { kind: "early"; days: number }
  | { kind: "onTime" }
  /** 기대 날짜 뒤에 끝냄 */
  | { kind: "doneLate"; days: number };

/**
 * 단위 하나의 상태. doneAt이 nowMs보다 뒤면(날짜를 넣어 미리 보는 화면) 아직 안 끝낸 것으로 본다.
 * 시작 전이라고 따로 막지 않는다: 지연은 기대 날짜가 지나야 생기므로 시작 전에는 저절로 생기지 않는다.
 */
export function unitPace(
  plannedMs: number,
  doneAt: number | null | undefined,
  nowMs: number,
): UnitPace {
  if (doneAt != null && doneAt <= nowMs) {
    const early = kstDaysBetween(doneAt, plannedMs);
    if (early > 0) return { kind: "early", days: early };
    if (early === 0) return { kind: "onTime" };
    return { kind: "doneLate", days: -early };
  }
  const late = kstDaysBetween(plannedMs, nowMs);
  if (late > 0) return { kind: "late", days: late };
  if (late === 0) return { kind: "today" };
  return { kind: "upcoming" };
}

export type Standing =
  /** 끝낸 것이 없고 아직 첫 기대 날짜 전 */
  | { kind: "notStarted"; firstDayMs: number }
  | { kind: "ahead"; units: number }
  | { kind: "behind"; units: number }
  | { kind: "onTrack" }
  | { kind: "complete" };

export interface PaceSummary<K> {
  standing: Standing;
  done: number;
  total: number;
  /** 어제까지 끝냈어야 할 수 */
  dueBefore: number;
  /** 오늘까지(오늘 날짜 포함) 끝냈어야 할 수 */
  dueByToday: number;
  /** 오늘이 기대 날짜인데 아직 안 끝낸 단위 */
  dueToday: K[];
  /** 기대 날짜가 지났는데 안 끝낸 단위(날짜 순) */
  overdue: K[];
  /** 다음에 할 단위(안 끝낸 것 가운데 기대 날짜가 가장 이른 것) */
  next: { unit: K; plannedMs: number } | null;
}

/**
 * 전체 요약. 끝낸 수가 오늘까지 끝냈어야 할 수보다 많으면 앞섬, 어제까지 끝냈어야 할 수보다 적으면 늦음,
 * 그 사이면 일정대로(오늘 몫은 오늘 안에 하면 된다). 시작 전에 끝낸 것은 그만큼 앞섬이 된다.
 */
export function paceSummary<K>(
  planned: ReadonlyMap<K, number>,
  doneAt: ReadonlyMap<K, number>,
  nowMs: number,
): PaceSummary<K> {
  const entries = [...planned].sort((a, b) => a[1] - b[1]);
  const isDone = (k: K) => {
    const at = doneAt.get(k);
    return at !== undefined && at <= nowMs;
  };
  let done = 0;
  let dueBefore = 0;
  let dueByToday = 0;
  const dueToday: K[] = [];
  const overdue: K[] = [];
  let next: PaceSummary<K>["next"] = null;
  for (const [k, ms] of entries) {
    const d = kstDaysBetween(ms, nowMs);
    const finished = isDone(k);
    if (finished) done++;
    if (d > 0) dueBefore++;
    if (d >= 0) dueByToday++;
    if (!finished && d === 0) dueToday.push(k);
    if (!finished && d > 0) overdue.push(k);
    if (!finished && next === null) next = { unit: k, plannedMs: ms };
  }
  const total = entries.length;
  const firstDayMs = entries[0]?.[1] ?? nowMs;
  let standing: Standing;
  if (total > 0 && done === total) standing = { kind: "complete" };
  else if (done > dueByToday)
    standing = { kind: "ahead", units: done - dueByToday };
  else if (done < dueBefore)
    standing = { kind: "behind", units: dueBefore - done };
  else if (done === 0 && dueByToday === 0)
    standing = { kind: "notStarted", firstDayMs };
  else standing = { kind: "onTrack" };
  return {
    standing,
    done,
    total,
    dueBefore,
    dueByToday,
    dueToday,
    overdue,
    next,
  };
}

/** 오늘이 든 달의 범위와 그 안에서 안 끝낸 수. 계획에 없는 달이면 null */
export function monthRemaining(
  plan: StudyPlan,
  doneAt: ReadonlyMap<number, number>,
  nowMs: number,
): { month: number; from: number; to: number; remaining: number } | null {
  const { year, month } = kstDate(nowMs);
  if (year !== plan.year) return null;
  const m = plan.months.find((x) => x.month === month);
  if (!m) return null;
  let remaining = 0;
  for (let no = m.from; no <= m.to; no++) {
    const at = doneAt.get(no);
    if (at === undefined || at > nowMs) remaining++;
  }
  return { month: m.month, from: m.from, to: m.to, remaining };
}
