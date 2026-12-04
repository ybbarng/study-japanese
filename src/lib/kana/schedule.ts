import {
  kanaSegments,
  type PaceSummary,
  paceSummary,
  spreadDays,
  type UnitPace,
  unitPace,
} from "@/lib/today/pace";
import { shortDate, standingText } from "@/lib/today/pace-text";
import { KANA_PLAN } from "@/lib/today/schedule";
import { LESSONS } from "./lessons";

// 가나 레슨 기대 일정: 레슨 목록 차례대로 1월 1일부터 하루 하나. 끝낸 날은 레슨 완료 기록(KanaData.lessons)의 시각.
// 레슨 수·id는 목록에서 읽는다(레슨을 다시 짜도 그대로 맞게).

export interface KanaPaceView {
  summary: PaceSummary<string>;
  headline: string;
  lines: string[];
}

export interface KanaSchedule {
  plannedMs(lessonId: string): number | null;
  unitPace(
    lessonId: string,
    done: Readonly<Record<string, number>>,
    nowMs: number,
  ): UnitPace | null;
  pace(done: Readonly<Record<string, number>>, nowMs: number): KanaPaceView;
}

/** 레슨 목록으로 일정을 만든다(시험은 가짜 목록으로) */
export function kanaSchedule(
  lessons: readonly { id: string; title: string }[],
): KanaSchedule {
  const planned = spreadDays(kanaSegments(KANA_PLAN, lessons));
  const plannedMs = (id: string) => planned.get(id) ?? null;
  const label = (id: string) => {
    const i = lessons.findIndex((l) => l.id === id);
    return i < 0 ? id : `${i + 1}. ${lessons[i].title}`;
  };
  return {
    plannedMs,
    unitPace(id, done, nowMs) {
      const ms = plannedMs(id);
      return ms === null ? null : unitPace(ms, done[id] ?? null, nowMs);
    },
    pace(done, nowMs) {
      const doneAt = new Map<string, number>();
      for (const [id, at] of Object.entries(done))
        if (planned.has(id)) doneAt.set(id, at);
      const summary = paceSummary(planned, doneAt, nowMs);
      const lines: string[] = [];
      if (summary.standing.kind === "notStarted")
        lines.push(
          `레슨 ${lessons.length}개를 ${KANA_PLAN.month}월 ${KANA_PLAN.firstDay}일부터 하루 하나씩`,
        );
      if (summary.dueToday.length > 0)
        lines.push(`오늘 할 레슨 ${summary.dueToday.map(label).join(", ")}`);
      if (summary.overdue.length > 0)
        lines.push(`밀린 레슨 ${summary.overdue.length}개`);
      if (summary.dueToday.length === 0 && summary.next)
        lines.push(
          `다음 레슨 ${label(summary.next.unit)} ${shortDate(summary.next.plannedMs)}`,
        );
      return {
        summary,
        headline: standingText(summary.standing, "개"),
        lines,
      };
    },
  };
}

const SCHEDULE = kanaSchedule(LESSONS);
export const kanaPlannedMs = SCHEDULE.plannedMs;
export const kanaUnitPace = SCHEDULE.unitPace;
export const kanaPace = SCHEDULE.pace;
