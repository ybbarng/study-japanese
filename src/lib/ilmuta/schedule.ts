import {
  monthRemaining,
  monthSegments,
  type PaceSummary,
  paceSummary,
  spreadDays,
  type UnitPace,
  unitPace,
} from "@/lib/today/pace";
import { shortDate, standingText } from "@/lib/today/pace-text";
import { PLANS } from "@/lib/today/schedule";
import type { ListenIndex } from "./progress";
import { lectureItem } from "./tracks";

// 일무따 기대 일정: 강마다 기대 날짜, 강 하나의 상태, 지도·첫 화면 요약 글.
// 강을 끝냈다고 보는 기준은 강의를 끝까지 들은 것(lectureDone)이고, 끝낸 날은 처음 끝까지 들은 시각이다.

const PLANNED = spreadDays(monthSegments(PLANS.ilmuta));

/** 그 강의 기대 날짜(한국 0시 ms). 계획 밖 번호면 null */
export function ilmutaPlannedMs(no: number): number | null {
  return PLANNED.get(no) ?? null;
}

export function ilmutaUnitPace(
  no: number,
  doneAt: number | null,
  nowMs: number,
): UnitPace | null {
  const planned = ilmutaPlannedMs(no);
  return planned === null ? null : unitPace(planned, doneAt, nowMs);
}

export interface IlmutaPaceRow {
  no: number;
  lectureDoneAt: number | null;
}

/**
 * 계획의 모든 강(0~60강)의 끝낸 시각을 들은 기록에서 읽는다. 교재 줄이 아니라 계획 번호로 세어,
 * 요약이 교재 파일에 든 강 수와 상관없이 60강 목표로 판정되게 한다
 */
export function ilmutaDoneAt(listens: ListenIndex): IlmutaPaceRow[] {
  return [...PLANNED.keys()]
    .sort((a, b) => a - b)
    .map((no) => {
      const c = listens[lectureItem(no)];
      return {
        no,
        lectureDoneAt:
          (c?.completedPlays ?? 0) > 0 ? (c?.firstCompletedAt ?? null) : null,
      };
    });
}

export interface IlmutaPaceView {
  summary: PaceSummary<number>;
  headline: string;
  /** 요약 아래 짧은 줄들(오늘 할 강, 밀린 강, 다음 강, 이번 달 범위) */
  lines: string[];
  /** 달마다 범위와 끝낸 수(PC에서 나란히) */
  months: { month: number; from: number; to: number; done: number }[];
}

const nosText = (nos: number[], max = 5) =>
  `${nos.slice(0, max).join("·")}${nos.length > max ? "…" : ""}강`;

export function ilmutaPace(
  rows: readonly IlmutaPaceRow[],
  nowMs: number,
): IlmutaPaceView {
  const doneAt = new Map<number, number>();
  for (const r of rows)
    if (r.lectureDoneAt !== null) doneAt.set(r.no, r.lectureDoneAt);
  const summary = paceSummary(PLANNED, doneAt, nowMs);
  const month = monthRemaining(PLANS.ilmuta, doneAt, nowMs);
  const lines: string[] = [];
  if (summary.standing.kind === "notStarted" || month === null) {
    if (summary.standing.kind !== "complete")
      lines.push(
        `${PLANS.ilmuta.months.map((m) => `${m.month}월 ${m.from}~${m.to}강`).join(" · ")}을 그달에 고르게`,
      );
  }
  if (summary.dueToday.length > 0)
    lines.push(`오늘 할 강 ${nosText(summary.dueToday)}`);
  if (summary.overdue.length > 0)
    lines.push(`밀린 강 ${nosText(summary.overdue)}`);
  if (summary.dueToday.length === 0 && summary.next)
    lines.push(
      `다음 ${summary.next.unit}강 ${shortDate(summary.next.plannedMs)}`,
    );
  if (month)
    lines.push(
      month.remaining === 0
        ? `${month.month}월 범위 ${month.from}~${month.to}강을 다 끝냄`
        : `${month.month}월 범위 ${month.from}~${month.to}강 · 남은 ${month.remaining}강`,
    );
  const isDone = (no: number) => {
    const at = doneAt.get(no);
    return at !== undefined && at <= nowMs;
  };
  const months = PLANS.ilmuta.months.map((m) => {
    let done = 0;
    for (let no = m.from; no <= m.to; no++) if (isDone(no)) done++;
    return { ...m, done };
  });
  return {
    summary,
    headline: standingText(summary.standing, "강"),
    lines,
    months,
  };
}
