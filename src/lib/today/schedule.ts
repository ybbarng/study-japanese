import { DAY_MS, daysInMonth, kstDate, kstMidnight } from "./kst";

// 2027년 학습 일정: 1월 1일 시작, 1분기 일무따 60강, 2분기 일문따 56과.

export const START = { year: 2027, month: 1, day: 1 } as const;
const START_MS = kstMidnight(START.year, START.month, START.day);

/** 시작일까지 남은 날(시작일 당일과 그 뒤는 0). 12월 31일이면 1 */
export function daysUntilStart(nowMs: number): number {
  if (nowMs >= START_MS) return 0;
  const { year, month, day } = kstDate(nowMs);
  return Math.round((START_MS - kstMidnight(year, month, day)) / DAY_MS);
}

export type Book = "ilmuta" | "ilmunta";

export interface MonthGoal {
  book: Book;
  /** 이번 달에 끝낼 강·과 번호 범위(양 끝 포함) */
  from: number;
  to: number;
}

export interface PlanMonth {
  month: number;
  /** 그달에 끝낼 강·과 번호 범위(양 끝 포함) */
  from: number;
  to: number;
}

/** 책 하나의 계획: 어느 해 어느 달에 몇 강·과까지. 기대 날짜(pace.ts)와 이번 달 목표가 이것 하나를 읽는다 */
export interface StudyPlan {
  book: Book;
  year: number;
  months: readonly PlanMonth[];
}

/** 버즈챌린지 2027: 1분기 일무따 1~60강(0강은 1월 1일에 1강과 함께), 2분기 일문따 1~56과 */
export const PLANS: Record<Book, StudyPlan> = {
  ilmuta: {
    book: "ilmuta",
    year: START.year,
    months: [
      { month: 1, from: 0, to: 18 },
      { month: 2, from: 19, to: 38 },
      { month: 3, from: 39, to: 60 },
    ],
  },
  ilmunta: {
    book: "ilmunta",
    year: START.year,
    months: [
      { month: 4, from: 1, to: 24 },
      { month: 5, from: 25, to: 41 },
      { month: 6, from: 42, to: 56 },
    ],
  },
};

/** 가나 레슨 계획: 1주차(1/1~1/7) 히라가나 레슨, 2주차(1/8~1/14) 가타카나 레슨을 고르게 */
export interface KanaPlanWeek {
  script: "hira" | "kata";
  month: number;
  firstDay: number;
  days: number;
}

export const KANA_PLAN: { year: number; weeks: readonly KanaPlanWeek[] } = {
  year: START.year,
  weeks: [
    { script: "hira", month: 1, firstDay: 1, days: 7 },
    { script: "kata", month: 1, firstDay: 8, days: 7 },
  ],
};

/** 그달 목표. 계획에 없는 달이면 null */
export function monthGoal(year: number, month: number): MonthGoal | null {
  for (const plan of Object.values(PLANS)) {
    if (plan.year !== year) continue;
    const m = plan.months.find((x) => x.month === month);
    if (m) return { book: plan.book, from: m.from, to: m.to };
  }
  return null;
}

/** 지금 주로 할 책: 1분기는 일무따, 4월부터는 일문따 */
export function focusBook(nowMs: number): Book {
  const { year, month } = kstDate(nowMs);
  return year === START.year && month <= 3 ? "ilmuta" : "ilmunta";
}

export interface MonthQuota {
  goal: MonthGoal;
  /** 범위 안에서 끝낸 강·과 수 */
  done: number;
  total: number;
  remaining: number;
  /** 오늘을 넣어 이달에 남은 날 */
  daysLeft: number;
  /** 남은 것을 남은 날에 고르게 나눈 하루 몫(올림). 다 끝냈으면 0 */
  perDay: number;
}

export function monthQuota(
  goal: MonthGoal,
  doneNos: ReadonlySet<number>,
  nowMs: number,
): MonthQuota {
  const { year, month, day } = kstDate(nowMs);
  const total = goal.to - goal.from + 1;
  let done = 0;
  for (let no = goal.from; no <= goal.to; no++) if (doneNos.has(no)) done++;
  const remaining = total - done;
  const daysLeft = daysInMonth(year, month) - day + 1;
  return {
    goal,
    done,
    total,
    remaining,
    daysLeft,
    perDay: remaining === 0 ? 0 : Math.ceil(remaining / daysLeft),
  };
}
