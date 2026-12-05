import { PLANS } from "@/lib/today/schedule";

/** 2027년 2분기 계획: 달마다 공부할 과 범위. 달 말에 그 범위로 시험(90점 목표)을 본다. */
export interface MonthRange {
  month: 4 | 5 | 6;
  from: number;
  to: number;
}

// 범위는 기대 일정(PLANS.ilmunta) 한 곳에서 정한다. 시험 범위와 기대 일정이 어긋나지 않게
export const MONTHS: readonly MonthRange[] = PLANS.ilmunta.months.map((m) => ({
  month: m.month as MonthRange["month"],
  from: m.from,
  to: m.to,
}));

export const PASS_SCORE = 90;

export function monthRange(month: number): MonthRange | null {
  return MONTHS.find((m) => m.month === month) ?? null;
}

export function monthOfLesson(no: number): MonthRange | null {
  return MONTHS.find((m) => no >= m.from && no <= m.to) ?? null;
}
