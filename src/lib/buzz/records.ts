import { lectureItem as ilmuntaLectureItem } from "@/lib/ilmunta/progress";
import type { ListenIndex } from "@/lib/ilmuta/progress";
import { ilmutaDoneAt } from "@/lib/ilmuta/schedule";
import { lectureItem as ilmutaLectureItem } from "@/lib/ilmuta/tracks";

// 들은 기록에서 버즈챌린지가 읽는 두 가지: 강·과를 끝낸 시각과 들은 횟수.
// 들은 횟수를 "끝까지 들은 횟수"로 바꾸려면 여기 두 함수만 고치면 된다.

export interface UnitRecord {
  /** 끝낸 시각(ms). 아직이면 null */
  doneAt: number | null;
  plays: number;
}

/** 일무따: 강의를 처음 끝까지 들은 시각(기대 일정과 같은 판정, ilmutaDoneAt) */
export function ilmutaRecords(listens: ListenIndex): Map<number, UnitRecord> {
  const out = new Map<number, UnitRecord>();
  for (const r of ilmutaDoneAt(listens)) {
    if (r.no < 1) continue;
    out.set(r.no, {
      doneAt: r.lectureDoneAt,
      plays: listens[ilmutaLectureItem(r.no)]?.plays ?? 0,
    });
  }
  return out;
}

export interface IlmuntaLessonTracks {
  no: number;
  lectures: readonly { file: string }[];
}

/**
 * 일문따: 그 과의 강의 트랙을 모두 끝까지 들었을 때 끝냄(첫 화면·과 목록과 같은 판정).
 * 끝낸 시각은 마지막 트랙을 처음 끝까지 들은 시각. 들은 횟수는 트랙마다 들은 횟수의 합
 */
export function ilmuntaRecords(
  lessons: readonly IlmuntaLessonTracks[],
  listens: ListenIndex,
): Map<number, UnitRecord> {
  const out = new Map<number, UnitRecord>();
  for (const l of lessons) {
    const counts = l.lectures.map((x) => listens[ilmuntaLectureItem(x.file)]);
    const firsts = counts.map((c) =>
      (c?.completedPlays ?? 0) > 0 ? (c?.firstCompletedAt ?? null) : null,
    );
    const all = firsts.length > 0 && firsts.every((t) => t !== null);
    out.set(l.no, {
      doneAt: all ? Math.max(...(firsts as number[])) : null,
      plays: counts.reduce((s, c) => s + (c?.plays ?? 0), 0),
    });
  }
  return out;
}

/** 끝낸 것만 번호 → 시각 */
export function doneTimes(
  records: ReadonlyMap<number, UnitRecord>,
): Map<number, number> {
  const out = new Map<number, number>();
  for (const [no, r] of records) if (r.doneAt !== null) out.set(no, r.doneAt);
  return out;
}
