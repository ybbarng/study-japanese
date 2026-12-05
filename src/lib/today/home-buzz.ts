import type { BuzzTone } from "@/lib/buzz/goal-text";
import { quarterTail } from "@/lib/buzz/goal-text";
import { buzzQuarter, QUARTERS, quarterOfNow } from "@/lib/buzz/quarter";

// 첫 화면 진도 한 줄의 버즈챌린지 판정: 가까운 마감까지 더 끝낼 수(또는 달성·미달).
// 1분기(시작 전 12월 포함)는 일무따 강의를 처음 끝까지 들은 시각으로 센다.
// 2분기 일문따는 첫 화면 데이터에 끝낸 시각이 없어 판정 없이 입구만 둔다(null).

export function homeBuzzLine(
  /** 일무따 강 번호 → 강의를 처음 끝까지 들은 시각. 교재가 없으면 null */
  ilmutaDoneAt: readonly [number, number][] | null,
  nowMs: number,
): { text: string; tone: BuzzTone } | null {
  if (!ilmutaDoneAt || quarterOfNow(nowMs) !== "2027-q1") return null;
  const q1 = QUARTERS[0];
  return quarterTail(buzzQuarter(q1, new Map(ilmutaDoneAt), nowMs), q1.unit);
}
