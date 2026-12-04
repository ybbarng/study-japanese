import { kstDate } from "./kst";
import type { Standing, UnitPace } from "./pace";

// 기대 일정·상태를 화면 글로. 색만으로 나타내지 않게 상태마다 글자를 붙인다.

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/** `1/5 (화)` */
export function shortDate(ms: number): string {
  const d = kstDate(ms);
  return `${d.month}/${d.day} (${WEEKDAY[d.weekday]})`;
}

/** good: 앞섬·제때, warn: 지연, accent: 오늘, faint: 약하게 */
export type PaceTone = "good" | "warn" | "accent" | "faint";

/** 단위 하나의 상태 글. 아직 날짜 전이면 null(날짜만 보인다) */
export function paceBadge(
  p: UnitPace,
): { text: string; tone: PaceTone } | null {
  switch (p.kind) {
    case "early":
      return { text: `빠름 ${p.days}일`, tone: "good" };
    case "onTime":
      return { text: "제날 끝냄", tone: "good" };
    case "doneLate":
      return { text: `${p.days}일 늦게 끝냄`, tone: "faint" };
    case "late":
      return { text: `지연 ${p.days}일`, tone: "warn" };
    case "today":
      return { text: "오늘", tone: "accent" };
    case "upcoming":
      return null;
  }
}

/** 전체 요약 한마디. unit은 "강"·"과"·"개" */
export function standingText(s: Standing, unit: string): string {
  switch (s.kind) {
    case "notStarted": {
      const d = kstDate(s.firstDayMs);
      return `${d.month}월 ${d.day}일 시작`;
    }
    case "ahead":
      return `일정보다 ${s.units}${unit} 앞섬`;
    case "behind":
      return `일정보다 ${s.units}${unit} 늦음`;
    case "onTrack":
      return "일정대로";
    case "complete":
      return "모두 끝냄";
  }
}

export function standingTone(s: Standing): PaceTone {
  switch (s.kind) {
    case "ahead":
    case "complete":
      return "good";
    case "behind":
      return "warn";
    default:
      return "faint";
  }
}

/** 화면 글자 색(Tailwind). 글자로도 상태를 적으므로 색은 덧붙임이다 */
export const TONE_CLASS: Record<PaceTone, string> = {
  good: "text-good",
  warn: "text-warn",
  accent: "text-accent",
  faint: "text-ink-faint",
};
