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
import { LESSON_BY_ID, LESSONS } from "./lessons";

// 가나 레슨 기대 일정: 1주차 히라가나 레슨, 2주차 가타카나 레슨. 끝낸 날은 레슨 완료 기록(KanaData.lessons)의 시각.

const PLANNED = spreadDays(kanaSegments(KANA_PLAN, LESSONS));

export function kanaPlannedMs(lessonId: string): number | null {
  return PLANNED.get(lessonId) ?? null;
}

export function kanaUnitPace(
  lessonId: string,
  lessons: Readonly<Record<string, number>>,
  nowMs: number,
): UnitPace | null {
  const planned = kanaPlannedMs(lessonId);
  return planned === null
    ? null
    : unitPace(planned, lessons[lessonId] ?? null, nowMs);
}

export interface KanaPaceView {
  summary: PaceSummary<string>;
  headline: string;
  lines: string[];
}

const titleOf = (id: string) => LESSON_BY_ID.get(id)?.title ?? id;
const lessonNo = (id: string) =>
  LESSONS.findIndex((l) => l.id === id) + 1 || null;

export function kanaPace(
  lessons: Readonly<Record<string, number>>,
  nowMs: number,
): KanaPaceView {
  const doneAt = new Map<string, number>();
  for (const [id, at] of Object.entries(lessons))
    if (PLANNED.has(id)) doneAt.set(id, at);
  const summary = paceSummary(PLANNED, doneAt, nowMs);
  const lines: string[] = [];
  if (summary.standing.kind === "notStarted")
    lines.push("1주차 히라가나 · 2주차 가타카나 레슨을 고르게");
  if (summary.dueToday.length > 0)
    lines.push(
      `오늘 할 레슨 ${summary.dueToday.map((id) => `${lessonNo(id)}. ${titleOf(id)}`).join(", ")}`,
    );
  if (summary.overdue.length > 0)
    lines.push(`밀린 레슨 ${summary.overdue.length}개`);
  if (summary.dueToday.length === 0 && summary.next)
    lines.push(
      `다음 레슨 ${lessonNo(summary.next.unit)}. ${titleOf(summary.next.unit)} ${shortDate(summary.next.plannedMs)}`,
    );
  return {
    summary,
    headline: standingText(summary.standing, "개"),
    lines,
  };
}
