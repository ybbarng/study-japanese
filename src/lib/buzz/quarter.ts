import { DAY_MS, daysInMonth, kstDate, kstMidnight } from "@/lib/today/kst";
import {
  monthSegments,
  paceSummary,
  spreadDays,
  type UnitPace,
  unitPace,
} from "@/lib/today/pace";
import { type Book, PLANS, START, type StudyPlan } from "@/lib/today/schedule";
import {
  type DeadlineGoal,
  deadlineGoal,
  type SquareState,
  squareState,
} from "./goal";

// 버즈챌린지(회사의 분기 도전) 화면 계산. 1분기 일무따 1~60강, 2분기 일문따 1~56과.
// 계획은 기대 일정(schedule.ts PLANS)을 그대로 읽고, 두 분기가 같은 함수를 쓴다.
// 강·과를 끝낸 것 = 강의를 끝까지 들은 것(일무따 0강은 책 앞 안내라 세지 않는다).
// 달 목표는 누적 마감("1월 31일까지 1~18강", "2월 28일까지 1~38강")이고, 언제·어떤 차례로 끝냈든
// 마감 전이면 든다(goal.ts). 기대 날짜는 보조 속도 정보다.

export type QuarterId = "2027-q1" | "2027-q2";

export interface QuarterDef {
  id: QuarterId;
  /** 화면 이름 `2027 1분기` */
  name: string;
  book: Book;
  bookName: string;
  /** "강" | "과" */
  unit: string;
  plan: StudyPlan;
}

export const QUARTERS: readonly QuarterDef[] = [
  {
    id: "2027-q1",
    name: `${START.year} 1분기`,
    book: "ilmuta",
    bookName: "일무따",
    unit: "강",
    plan: PLANS.ilmuta,
  },
  {
    id: "2027-q2",
    name: `${START.year} 2분기`,
    book: "ilmunta",
    bookName: "일문따",
    unit: "과",
    plan: PLANS.ilmunta,
  },
];

export function quarterById(id: string): QuarterDef | null {
  return QUARTERS.find((q) => q.id === id) ?? null;
}

/** 날짜로 본 분기: 3월 31일까지(시작 전 12월 포함)는 1분기, 4월 1일부터 2분기 */
export function quarterOfNow(nowMs: number): QuarterId {
  return nowMs < kstMidnight(START.year, 4, 1) ? "2027-q1" : "2027-q2";
}

/**
 * `/buzz`가 보낼 분기: 날짜로 본 분기. 다만 1분기 중이라도 1분기 범위를 지금까지 다 끝냈으면
 * 일찍 시작할 수 있게 2분기로 보낸다. q1DoneAt은 1분기 책의 번호 → 끝낸 시각
 */
export function entryQuarter(
  nowMs: number,
  q1DoneAt: ReadonlyMap<number, number>,
): QuarterId {
  const byDate = quarterOfNow(nowMs);
  if (byDate !== "2027-q1") return byDate;
  const planned = plannedDates(QUARTERS[0].plan);
  for (const no of planned.keys()) {
    const at = q1DoneAt.get(no);
    if (at === undefined || at > nowMs) return byDate;
  }
  return "2027-q2";
}

/** 계획의 기대 날짜(0강 빼고): 번호 → 한국 0시 ms */
export function plannedDates(plan: StudyPlan): Map<number, number> {
  const all = spreadDays(monthSegments(plan));
  all.delete(0);
  return all;
}

/**
 * 고를 달의 기본값: 오늘이 든 달, 분기 전이면 첫 달, 분기 뒤면 끝 달.
 * 주소의 `?m=`이 그 분기 달이면 그것을 쓴다.
 */
export function pickMonth(
  plan: StudyPlan,
  nowMs: number,
  param?: string | string[],
): number {
  const months = plan.months.map((m) => m.month);
  const asked = typeof param === "string" ? Number(param) : Number.NaN;
  if (months.includes(asked)) return asked;
  const { year, month } = kstDate(nowMs);
  if (year === plan.year && months.includes(month)) return month;
  const first = months[0];
  return year < plan.year || (year === plan.year && month < first)
    ? first
    : (months.at(-1) ?? first);
}

export interface BuzzUnit {
  no: number;
  plannedMs: number;
  /** 끝낸 시각(지금 이전 것만). 아직이면 null */
  doneAt: number | null;
  /** 기대 날짜와 견준 속도(보조 정보) */
  pace: UnitPace;
  /** 그 강·과가 처음 드는 달의 마감 */
  deadlineMs: number;
  state: SquareState;
  /** 들을 차례: 안 끝낸 것 가운데 기대 날짜가 가장 이른 것 */
  next: boolean;
}

export interface BuzzMonth {
  month: number;
  /** 그 달에 새로 더해지는 범위(사각형) */
  from: number;
  to: number;
  units: BuzzUnit[];
  /** 새 범위에서 지금까지 끝낸 수 */
  done: number;
  total: number;
  /** 누적 마감 목표: 그 달 끝날까지 1~to */
  goal: DeadlineGoal;
  /** 앞 달 범위에 지금 안 끝낸 것. month는 그런 강·과가 있는 가장 이른 달 */
  carry: { count: number; month: number } | null;
}

export interface ChartPoint {
  t: number;
  n: number;
}

export interface BuzzChart {
  /** 가로축 왼쪽 끝. 분기 전에 끝낸 것이 있거나 지금이 시작 직전이면 분기 첫날보다 앞 */
  fromMs: number;
  /** 분기 첫날 0시 */
  startMs: number;
  /** 분기 끝날 다음 날 0시 */
  endMs: number;
  total: number;
  /** 기대 누적: 그날이 끝날 때까지 끝냈어야 할 수 */
  expected: ChartPoint[];
  /** 실제 누적: 끝낸 시각마다 한 칸 오르고, 지금(또는 분기 끝)까지 이어진다 */
  actual: ChartPoint[];
  /** 가로축 안이면 오늘 위치 */
  nowMs: number | null;
  /** 달 경계(둘째 달·셋째 달 첫날 0시) */
  boundaries: number[];
  /** 달마다 목표점: 그 달 끝날 때 누적 목표 */
  goals: { month: number; t: number; n: number }[];
}

export interface BuzzQuarter {
  def: QuarterDef;
  done: number;
  total: number;
  /** 분기 전체 마감 목표(마지막 달 끝날까지 전체) */
  goal: DeadlineGoal;
  /** 가까운 마감: 마감이 아직 안 지났고 달성하지 않은 첫 달. 없으면 null */
  nextDeadline: BuzzMonth | null;
  /** 지금이 그 분기의 어느 달이면 그 달, 분기 밖이면 null */
  currentMonth: number | null;
  months: BuzzMonth[];
  chart: BuzzChart;
}

/** 분기 전 앞 구간을 얼마나 보일지(날). 앞 구간은 많아야 한 달 */
const LEAD_DAYS = 14;
const MAX_LEAD_DAYS = 31;

function chartRange(
  startMs: number,
  doneTimes: number[],
  nowMs: number,
): number {
  const early = doneTimes.some((t) => t < startMs);
  const soon = nowMs < startMs && startMs - nowMs <= MAX_LEAD_DAYS * DAY_MS;
  if (!early && !soon) return startMs;
  let from = startMs - LEAD_DAYS * DAY_MS;
  if (soon) from = Math.min(from, nowMs - 2 * DAY_MS);
  return Math.max(from, startMs - MAX_LEAD_DAYS * DAY_MS);
}

/**
 * 분기 하나의 화면 값. doneAt은 번호 → 끝낸 시각(0강·계획 밖 번호는 무시한다).
 * 지금보다 뒤에 끝낸 기록은(날짜를 넣어 미리 보는 화면) 아직 안 끝낸 것으로 본다.
 */
export function buzzQuarter(
  def: QuarterDef,
  doneAt: ReadonlyMap<number, number>,
  nowMs: number,
): BuzzQuarter {
  const planned = plannedDates(def.plan);
  const finished = new Map<number, number>();
  for (const [no, at] of doneAt)
    if (planned.has(no) && at <= nowMs) finished.set(no, at);
  const nextNo = paceSummary(planned, finished, nowMs).next?.unit ?? null;
  const year = def.plan.year;
  const deadlineOf = (month: number) =>
    kstMidnight(year, month, daysInMonth(year, month)) + DAY_MS;

  const cumPlanned = new Map<number, number>();
  const months: BuzzMonth[] = [];
  for (const m of def.plan.months) {
    const from = Math.max(m.from, 1);
    const deadlineMs = deadlineOf(m.month);
    const units: BuzzUnit[] = [];
    for (let no = from; no <= m.to; no++) {
      const p = planned.get(no);
      if (p === undefined) continue;
      cumPlanned.set(no, p);
      const at = finished.get(no) ?? null;
      units.push({
        no,
        plannedMs: p,
        doneAt: at,
        pace: unitPace(p, at, nowMs),
        deadlineMs,
        state: squareState(p, at, deadlineMs, nowMs),
        next: no === nextNo,
      });
    }
    const behind = months
      .map((prev) => ({
        month: prev.month,
        left: prev.units.filter((u) => u.doneAt === null).length,
      }))
      .filter((x) => x.left > 0);
    const carry =
      behind.length > 0
        ? {
            count: behind.reduce((s, x) => s + x.left, 0),
            month: behind[0].month,
          }
        : null;
    months.push({
      month: m.month,
      from,
      to: m.to,
      units,
      done: units.filter((u) => u.doneAt !== null).length,
      total: units.length,
      goal: deadlineGoal(m.to, cumPlanned, finished, deadlineMs, nowMs),
      carry,
    });
  }

  const first = def.plan.months[0].month;
  const last = def.plan.months.at(-1)?.month ?? first;
  const startMs = kstMidnight(year, first, 1);
  const endMs = deadlineOf(last);
  const quarterGoal = deadlineGoal(
    def.plan.months.at(-1)?.to ?? 0,
    planned,
    finished,
    endMs,
    nowMs,
  );
  const nextDeadline =
    months.find(
      (m) => m.goal.deadlineMs > nowMs && m.goal.status.kind !== "achieved",
    ) ?? null;
  const { year: ny, month: nm } = kstDate(nowMs);
  const currentMonth =
    ny === year && months.some((m) => m.month === nm) ? nm : null;
  const times = [...finished.values()].sort((a, b) => a - b);
  const fromMs = chartRange(startMs, times, nowMs);

  const expected: ChartPoint[] = [{ t: startMs, n: 0 }];
  [...planned.values()]
    .sort((a, b) => a - b)
    .forEach((p, i) => {
      expected.push({ t: p + DAY_MS, n: i + 1 });
    });
  if (fromMs < startMs) expected.unshift({ t: fromMs, n: 0 });

  const actual: ChartPoint[] = [{ t: fromMs, n: 0 }];
  times.forEach((t, i) => {
    const at = Math.max(t, fromMs);
    actual.push({ t: at, n: i }, { t: at, n: i + 1 });
  });
  const tail = Math.min(Math.max(nowMs, fromMs), endMs);
  actual.push({ t: tail, n: times.length });

  // 달 목표점 = 누적 마감: 그 달 마감 시각에 누적 범위 수
  const goals = months.map((m) => ({
    month: m.month,
    t: m.goal.deadlineMs,
    n: m.goal.total,
  }));

  return {
    def,
    done: finished.size,
    total: planned.size,
    goal: quarterGoal,
    nextDeadline,
    currentMonth,
    months,
    chart: {
      fromMs,
      startMs,
      endMs,
      total: planned.size,
      expected,
      actual,
      nowMs: nowMs >= fromMs && nowMs <= endMs ? nowMs : null,
      boundaries: def.plan.months
        .slice(1)
        .map((m) => kstMidnight(def.plan.year, m.month, 1)),
      goals,
    },
  };
}
