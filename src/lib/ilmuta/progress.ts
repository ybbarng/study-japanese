import type { ItemSummary } from "@/lib/store/listen";
import type { IlmutaLesson } from "@/lib/textbook/schema";
import { lectureItem } from "./tracks";

// 들은 기록·쓴 문장으로 강마다 어디까지 했는지 센다.

/** 항목(item)별 들은 횟수(회차로 센다, src/lib/listening/history.ts) */
export interface ListenCount {
  /** 회차 수(잠깐 재생 빼고) */
  plays: number;
  /** 끝까지 들은 횟수 */
  completedPlays: number;
  /** 처음 끝까지 들은 시각(ms). 기대 일정과 견줄 때 쓴다 */
  firstCompletedAt?: number | null;
}
export type ListenIndex = Record<string, ListenCount>;

function earlier(
  a: number | null | undefined,
  b: number | null | undefined,
): number | null {
  if (a == null) return b ?? null;
  if (b == null) return a;
  return Math.min(a, b);
}

export function indexListens(items: ItemSummary[]): ListenIndex {
  const out: ListenIndex = {};
  for (const i of items) {
    const prev = out[i.item] ?? { plays: 0, completedPlays: 0 };
    out[i.item] = {
      plays: prev.plays + i.plays,
      completedPlays: prev.completedPlays + i.completedPlays,
      firstCompletedAt: earlier(prev.firstCompletedAt, i.firstCompletedAt),
    };
  }
  return out;
}

export interface LessonProgress {
  no: number;
  /** 강의를 끝까지(90% 넘게) 들은 적이 있다 */
  lectureDone: boolean;
  /** 강의를 처음 끝까지 들은 시각(ms). 이 강을 끝낸 날로 기대 일정과 견준다 */
  lectureDoneAt: number | null;
  /** 강의 회차 수(잠깐 재생 빼고) */
  lecturePlays: number;
  /** 강의를 끝까지 들은 횟수(지도에 "n번") */
  lectureListens: number;
  /** 끝까지 들은 예문 수 */
  examplesHeard: number;
  examplesTotal: number;
  /** 강의·예문 차례대로 끝까지 들었는지(지도에 작은 점으로) */
  pips: boolean[];
  /** 쓴 문장 수 */
  written: number;
  /** 문장 3개를 다 썼다(0강은 쓰지 않으므로 늘 참) */
  writingDone: boolean;
}

/**
 * 강의를 들은 강 수와 전체 강 수. 0강은 책 앞의 안내 강의라 세지 않는다(책 차례의 1~60강).
 * 왼쪽 탐색과 일무따 머리가 같은 수를 보이게 한 곳에서 센다.
 */
export function lectureTally(rows: { no: number; lectureDone: boolean }[]): {
  done: number;
  total: number;
} {
  const counted = rows.filter((r) => r.no > 0);
  return {
    done: counted.filter((r) => r.lectureDone).length,
    total: counted.length,
  };
}

export function lessonProgress(
  lesson: IlmutaLesson,
  listens: ListenIndex,
  written: number,
  sentencesPerLesson = 3,
): LessonProgress {
  const heard = (item: string) => (listens[item]?.completedPlays ?? 0) > 0;
  const lecture = lectureItem(lesson.no);
  const exampleHeard = lesson.examples.map((e) => heard(e.id));
  return {
    no: lesson.no,
    lectureDone: heard(lecture),
    lectureDoneAt: heard(lecture)
      ? (listens[lecture]?.firstCompletedAt ?? null)
      : null,
    lecturePlays: listens[lecture]?.plays ?? 0,
    lectureListens: listens[lecture]?.completedPlays ?? 0,
    examplesHeard: exampleHeard.filter(Boolean).length,
    examplesTotal: lesson.examples.length,
    pips: [heard(lecture), ...exampleHeard],
    written,
    writingDone: lesson.no === 0 || written >= sentencesPerLesson,
  };
}
