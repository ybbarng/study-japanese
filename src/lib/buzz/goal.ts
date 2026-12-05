import { DAY_MS, kstDaysBetween } from "@/lib/today/kst";
import { paceSummary } from "@/lib/today/pace";

// 버즈챌린지 달 목표는 누적 마감이다: "1월 31일까지 1~18강", "2월 28일까지 1~38강".
// 언제 끝냈든(12월이든, 앞 달이든, 순서를 거꾸로든) 마감 전에 끝냈으면 목표에 든다.
// 마감 = 마감 날 다음 날 한국 0시. 그 전(마감 날 23:59)에 끝낸 것까지 센다.
// 하루 단위 기대 일정은 보조 "속도" 정보로만 쓰고, 마감 전에는 실패로 판정하지 않는다.

/** 마감 전 속도: 기대 일정과 견준 앞섬·뒤처짐. 뒤처지면 마감까지 하루 몫을 함께 준다 */
export type GoalPace =
  | { kind: "ahead"; units: number }
  | { kind: "behind"; units: number; perDay: number }
  | { kind: "onTrack" }
  /** 끝낸 것이 없고 아직 첫 기대 날짜 전 */
  | { kind: "notStarted"; firstDayMs: number };

export type GoalStatus =
  /** 마감 전(또는 마감 날까지) 범위를 다 끝냄. early: 지금이 아직 마감 전 */
  | { kind: "achieved"; early: boolean }
  /** 마감이 지났는데 범위를 다 못 끝냄. remaining: 지금도 안 끝낸 수(0이면 마감 뒤에 다 끝냄) */
  | { kind: "missed"; remaining: number }
  /** 마감 전이고 아직 남음. daysLeft는 오늘을 넣어 마감 날까지 남은 날 */
  | { kind: "open"; remaining: number; daysLeft: number; pace: GoalPace };

export interface DeadlineGoal {
  /** 누적 범위 끝 번호(1부터) */
  to: number;
  /** 마감 날 다음 날 한국 0시 */
  deadlineMs: number;
  total: number;
  /** 목표에 든 수: 지금까지, 그리고 마감 전에 끝낸 것 */
  done: number;
  status: GoalStatus;
}

/** 하루 몫: 남은 것을 남은 날로 나눠 소수 첫째 자리에서 올림(덜 보이지 않게) */
export function perDayShare(remaining: number, daysLeft: number): number {
  if (remaining <= 0) return 0;
  return Math.ceil((remaining / Math.max(daysLeft, 1)) * 10) / 10;
}

/**
 * 누적 마감 목표 하나. planned는 범위 안 번호 → 기대 날짜, doneAt은 번호 → 끝낸 시각(범위 밖은 무시).
 * 지금보다 뒤에 끝낸 기록은(날짜를 넣어 미리 보는 화면) 아직 안 끝낸 것으로 본다.
 */
export function deadlineGoal(
  to: number,
  planned: ReadonlyMap<number, number>,
  doneAt: ReadonlyMap<number, number>,
  deadlineMs: number,
  nowMs: number,
): DeadlineGoal {
  const finished = new Map<number, number>();
  for (const no of planned.keys()) {
    const at = doneAt.get(no);
    if (at !== undefined && at <= nowMs) finished.set(no, at);
  }
  const total = planned.size;
  let done = 0;
  for (const at of finished.values()) if (at < deadlineMs) done++;
  const remaining = total - finished.size;

  let status: GoalStatus;
  if (done === total) status = { kind: "achieved", early: nowMs < deadlineMs };
  else if (nowMs >= deadlineMs) status = { kind: "missed", remaining };
  else {
    const daysLeft = kstDaysBetween(nowMs, deadlineMs - DAY_MS) + 1;
    const s = paceSummary(planned, finished, nowMs).standing;
    let pace: GoalPace;
    if (s.kind === "ahead") pace = { kind: "ahead", units: s.units };
    else if (s.kind === "behind")
      pace = {
        kind: "behind",
        units: s.units,
        perDay: perDayShare(remaining, daysLeft),
      };
    else if (s.kind === "notStarted")
      pace = { kind: "notStarted", firstDayMs: s.firstDayMs };
    else pace = { kind: "onTrack" };
    status = { kind: "open", remaining, daysLeft, pace };
  }
  return { to, deadlineMs, total, done, status };
}

/** 칸 하나의 상태: 끝냄·마감 지남(그 칸이 든 달 마감이 지났는데 안 끝냄)·속도보다 늦음(기대 날짜 지남)·아직 */
export type SquareState = "done" | "missed" | "behind" | "upcoming";

export function squareState(
  plannedMs: number,
  doneAt: number | null,
  deadlineMs: number,
  nowMs: number,
): SquareState {
  if (doneAt !== null && doneAt <= nowMs) return "done";
  if (nowMs >= deadlineMs) return "missed";
  if (kstDaysBetween(plannedMs, nowMs) > 0) return "behind";
  return "upcoming";
}
