import type { ItemSummary } from "@/lib/store/listen";

// 강의 재생 통계: 강 화면 재생 기록과 같은 회차 규칙(src/lib/listening/)으로 센 항목별 요약을 모은다.

export interface LectureRank {
  item: string;
  /** 끝까지 들은 횟수(회차로 센 것) */
  full: number;
  listenedSec: number;
  /** 누적 들은 시간을 강의 길이로 나눈 회분(길이를 모르면 null) */
  equivalent: number | null;
}

export interface LectureStats {
  /** 끝까지 들은 횟수가 많은 순(같으면 오래 들은 순) */
  top: LectureRank[];
  /** 강의 누적 들은 초 */
  listenedSec: number;
  /** 누적 들은 시간을 길이로 환산한 회분 합(길이를 아는 강만) */
  equivalent: number;
  /** 한 번이라도 끝까지 들은 강 수 */
  finished: number;
  /** 끝까지 들은 횟수 합 */
  fullPlays: number;
}

export function lectureStats(
  items: readonly ItemSummary[],
  durationOf: (item: string) => number | null | undefined,
  limit = 5,
): LectureStats {
  const lectures = items.filter((i) => i.kind === "lecture");
  const ranks: LectureRank[] = lectures.map((i) => {
    const d = durationOf(i.item);
    return {
      item: i.item,
      full: i.completedPlays,
      listenedSec: i.listenedSec,
      equivalent: d && d > 0 ? i.listenedSec / d : null,
    };
  });
  return {
    top: ranks
      .filter((r) => r.full > 0)
      .sort((a, b) => b.full - a.full || b.listenedSec - a.listenedSec)
      .slice(0, limit),
    listenedSec: ranks.reduce((s, r) => s + r.listenedSec, 0),
    equivalent: ranks.reduce((s, r) => s + (r.equivalent ?? 0), 0),
    finished: ranks.filter((r) => r.full > 0).length,
    fullPlays: ranks.reduce((s, r) => s + r.full, 0),
  };
}
