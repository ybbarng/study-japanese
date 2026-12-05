import { DAY_MS, kstDate, kstDaysBetween } from "@/lib/today/kst";
import type { UnitPace } from "@/lib/today/pace";
import type { DeadlineGoal, GoalPace, GoalStatus } from "./goal";
import type { BuzzQuarter } from "./quarter";

// 버즈챌린지 마감 목표를 화면 글로. 색만으로 나타내지 않게 상태마다 글자를 붙인다.
// 마감 전에는 실패 색(bad)을 쓰지 않는다: 늦은 속도는 soft(옅은 글자)로만 알린다.

/** good: 달성·앞섬, bad: 마감 지남(진짜 실패), soft: 보조 정보, accent: 오늘, faint: 약하게 */
export type BuzzTone = "good" | "bad" | "soft" | "accent" | "faint";

/** 마감 날 `1/31` */
export function deadlineDay(deadlineMs: number): string {
  const d = kstDate(deadlineMs - DAY_MS);
  return `${d.month}/${d.day}`;
}

/** `1/31까지 18강 중 2강` */
export function goalLine(g: DeadlineGoal, unit: string): string {
  return `${deadlineDay(g.deadlineMs)}까지 ${g.total}${unit} 중 ${g.done}${unit}`;
}

/** 마감 상태 한마디: 마감까지 d일·오늘 마감·달성·미달(n강 남음) */
export function statusText(
  s: GoalStatus,
  unit: string,
): { text: string; tone: BuzzTone } {
  switch (s.kind) {
    case "achieved":
      return { text: "달성", tone: "good" };
    case "missed":
      return {
        text:
          s.remaining === 0
            ? "미달(마감 뒤 다 끝냄)"
            : `미달(${s.remaining}${unit} 남음)`,
        tone: "bad",
      };
    case "open":
      return {
        text: s.daysLeft <= 1 ? "오늘 마감" : `마감까지 ${s.daysLeft}일`,
        tone: "soft",
      };
  }
}

/** 마감 전 속도 한마디. 시작 전이면 null */
export function paceText(
  p: GoalPace,
  unit: string,
): { text: string; tone: BuzzTone } | null {
  switch (p.kind) {
    case "ahead":
      return { text: `속도 ${p.units}${unit} 여유`, tone: "good" };
    case "behind":
      return { text: `마감까지 하루 ${p.perDay}${unit}`, tone: "soft" };
    case "onTrack":
      return { text: "속도 일정대로", tone: "faint" };
    case "notStarted":
      return null;
  }
}

/**
 * 목록 한 줄의 상태 글. 끝낸 것은 기대 날짜와 견준 빠름(마감 뒤에 끝냈으면 그것을 먼저),
 * 안 끝낸 것은 마감이 지났으면 마감 지남, 아니면 기대 날짜가 지난 날 수를 약하게.
 */
export function unitBadge(
  pace: UnitPace,
  doneAt: number | null,
  deadlineMs: number,
  nowMs: number,
): { text: string; tone: BuzzTone } | null {
  if (doneAt !== null && doneAt <= nowMs && doneAt >= deadlineMs)
    return { text: "마감 뒤 끝냄", tone: "faint" };
  if ((doneAt === null || doneAt > nowMs) && nowMs >= deadlineMs)
    return {
      text: `마감 지남 ${kstDaysBetween(deadlineMs - DAY_MS, nowMs)}일`,
      tone: "bad",
    };
  switch (pace.kind) {
    case "early":
      return { text: `빠름 ${pace.days}일`, tone: "good" };
    case "onTime":
      return { text: "제날 끝냄", tone: "good" };
    case "doneLate":
      return { text: `기대보다 ${pace.days}일 늦게`, tone: "faint" };
    case "late":
      return { text: `기대 ${pace.days}일 지남`, tone: "soft" };
    case "today":
      return { text: "오늘", tone: "accent" };
    case "upcoming":
      return null;
  }
}

/**
 * 분기 한 줄 뒤쪽: 분기 마감이 났으면 달성·미달, 아니면 가까운 마감까지 더 끝낼 수
 * (`이번 달 마감 1/31까지 16강 더`). 가까운 마감이 이번 달이 아니면(분기 전, 이번 달 목표 달성) `다음 마감`
 */
export function quarterTail(
  q: Pick<BuzzQuarter, "goal" | "nextDeadline" | "currentMonth">,
  unit: string,
): { text: string; tone: BuzzTone } {
  if (q.goal.status.kind !== "open" || q.nextDeadline === null)
    return statusText(q.goal.status, unit);
  const next = q.nextDeadline;
  const s = next.goal.status;
  const left = s.kind === "open" ? s.remaining : 0;
  const label = next.month === q.currentMonth ? "이번 달 마감" : "다음 마감";
  return {
    text: `${label} ${deadlineDay(next.goal.deadlineMs)}까지 ${left}${unit} 더`,
    tone: "soft",
  };
}

/** 화면 글자 색(Tailwind). 글자로도 상태를 적으므로 색은 덧붙임이다 */
export const BUZZ_TONE_CLASS: Record<BuzzTone, string> = {
  good: "text-good",
  bad: "text-bad",
  soft: "text-ink-soft",
  accent: "text-accent",
  faint: "text-ink-faint",
};
