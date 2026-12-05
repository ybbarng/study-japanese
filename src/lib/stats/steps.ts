import type { ActivityArea, ActivityEvent } from "@/lib/activity/schema";

// 단계에 머문 시간: 활동 기록 step 줄(item = "L12:words", "d03:quiz")을 단계 이름마다 더한다.

export interface StepTotal {
  step: string;
  ms: number;
  /** 그 단계를 본 강·레슨 수 */
  units: number;
}

export function stepTotals(
  events: readonly ActivityEvent[],
  area: ActivityArea,
): StepTotal[] {
  const byStep = new Map<string, { ms: number; units: Set<string> }>();
  for (const e of events) {
    if (e.kind !== "step" || e.area !== area || !e.ms) continue;
    const i = e.item.lastIndexOf(":");
    if (i <= 0) continue;
    const unit = e.item.slice(0, i);
    const step = e.item.slice(i + 1);
    const s = byStep.get(step) ?? { ms: 0, units: new Set<string>() };
    s.ms += e.ms;
    s.units.add(unit);
    byStep.set(step, s);
  }
  return [...byStep]
    .map(([step, s]) => ({ step, ms: s.ms, units: s.units.size }))
    .sort((a, b) => b.ms - a.ms);
}

/** 가나 레슨 단계 이름(src/components/kana/lesson-runner.tsx STEPS, 점검일 check-day.tsx) */
export const KANA_STEP_LABEL: Record<string, string> = {
  intro: "소개",
  quiz: "알아보기",
  write: "쓰기",
  mix: "섞어 복습",
  game: "게임",
  type: "입력",
  words: "낱말 읽기",
  ready: "점검 준비",
  check: "점검",
  fix: "틀린 글자 보기",
  fixquiz: "틀린 글자 다시",
};
