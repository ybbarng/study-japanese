import type { DatabaseSync } from "node:sqlite";
import { loadIlmunta } from "@/lib/ilmunta/load";
import { lectureItem as ilmuntaLectureItem } from "@/lib/ilmunta/progress";
import { lectureItem } from "@/lib/ilmuta/tracks";
import {
  type ItemSummary,
  listListenRows,
  summarizeListening,
} from "@/lib/store/listen";
import { loadIlmuta } from "@/lib/textbook/load";
import { type ListenHistory, listenHistory } from "./history";

// 서버에서 재생 기록을 만든다. 쪼개진 줄을 합쳐 끝까지인지 보려면 오디오 길이가 필요해 교재 JSON에서 읽는다.

export type ListenBook = "ilmuta" | "ilmunta" | "kana" | "song";

/** 들은 기록 열쇠(item) → 오디오 길이(초). 교재가 없거나 길이를 모르는 책은 빈 표 */
export function bookDurations(book: ListenBook): Map<string, number> {
  const out = new Map<string, number>();
  if (book === "ilmuta") {
    for (const l of loadIlmuta()?.lessons ?? []) {
      out.set(lectureItem(l.no), l.lecture.durationSec);
      for (const e of l.examples) out.set(e.id, e.durationSec);
    }
  } else if (book === "ilmunta") {
    for (const l of loadIlmunta()?.lessons ?? []) {
      for (const a of l.lectures)
        out.set(ilmuntaLectureItem(a.file), a.durationSec);
      for (const e of l.examples) out.set(e.id, e.durationSec);
    }
  }
  return out;
}

/** 책 하나의 항목별 요약(회차로 센 횟수) */
export function summarizeBook(
  db: DatabaseSync,
  book: ListenBook,
): ItemSummary[] {
  const durations = bookDurations(book);
  return summarizeListening(db, book, (item) => durations.get(item));
}

/** 항목마다 재생 기록(최근 회차 포함) */
export function historiesOf(
  db: DatabaseSync,
  book: ListenBook,
  items: readonly string[],
): Record<string, ListenHistory> {
  const durations = bookDurations(book);
  const rows = listListenRows(db, book, items);
  const out: Record<string, ListenHistory> = {};
  for (const item of items)
    out[item] = listenHistory(
      rows.filter((r) => r.item === item),
      durations.get(item),
    );
  return out;
}
