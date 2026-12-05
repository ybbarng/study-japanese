import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { type ListenRow, listenHistory } from "@/lib/listening/history";

// 들은 기록: 한 번 재생할 때마다 한 줄. 폰이 오프라인일 때 모아 두었다가 다시 보내도
// client_id로 한 번만 들어간다. 버즈챌린지 인증 데이터다.

export const listenEventSchema = z.object({
  clientId: z.string().min(8).max(64),
  // song: 노래 학습(관리자만 재생). item은 노래 slug
  book: z.enum(["ilmuta", "ilmunta", "kana", "song"]),
  item: z.string().min(1).max(64), // 예: "L00", "01-1", "L01-01"
  kind: z.enum(["lecture", "example", "extra"]),
  startedAt: z.number().int().positive(),
  listenedSec: z
    .number()
    .min(0)
    .max(60 * 60 * 3),
  completed: z.boolean(),
});
export type ListenEvent = z.infer<typeof listenEventSchema>;

export function addListenEvents(
  db: DatabaseSync,
  events: ListenEvent[],
): number {
  const insert = db.prepare(
    `INSERT INTO listen_events (client_id, book, item, kind, started_at, listened_sec, completed)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(client_id) DO NOTHING`,
  );
  let added = 0;
  db.exec("BEGIN");
  try {
    for (const e of events) {
      added += Number(
        insert.run(
          e.clientId,
          e.book,
          e.item,
          e.kind,
          e.startedAt,
          e.listenedSec,
          e.completed ? 1 : 0,
        ).changes,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return added;
}

export interface ItemSummary {
  item: string;
  kind: string;
  /** 회차 수(멈췄다 이어 들은 줄은 한 번, 잠깐 재생은 빼고). src/lib/listening/history.ts */
  plays: number;
  /** 끝까지 들은 횟수(회차로 센다) */
  completedPlays: number;
  listenedSec: number;
  lastAt: number;
  /** 처음 끝까지 들은 회차가 끝난 시각(마지막 줄의 시작 시각 + 들은 시간). 끝까지 들은 적이 없으면 null */
  firstCompletedAt: number | null;
}

/** 들은 기록 줄(재생 기록을 회차로 묶을 재료) */
export interface StoredListenRow extends ListenRow {
  item: string;
  kind: string;
}

/** 한 책의 줄을 시작 순으로. items를 주면 그 항목만(book·item 인덱스를 쓴다) */
export function listListenRows(
  db: DatabaseSync,
  book: string,
  items?: readonly string[],
): StoredListenRow[] {
  const where =
    items === undefined
      ? "book = ?"
      : `book = ? AND item IN (${items.map(() => "?").join(",") || "NULL"})`;
  const rows = db
    .prepare(
      `SELECT item, kind, started_at, listened_sec, completed FROM listen_events
       WHERE ${where} ORDER BY started_at, id`,
    )
    .all(book, ...(items ?? [])) as {
    item: string;
    kind: string;
    started_at: number;
    listened_sec: number;
    completed: number;
  }[];
  return rows.map((r) => ({
    item: r.item,
    kind: r.kind,
    startedAt: r.started_at,
    listenedSec: r.listened_sec,
    completed: r.completed === 1,
  }));
}

/**
 * 항목별 요약. 줄을 회차로 묶어 센다(쪼개진 한 번의 청취가 여러 번으로, 잠깐 누른 것이 한 번으로 세지지 않게).
 * durationOf로 오디오 길이를 주면 쪼개진 줄을 합쳐 90%가 된 회차도 끝까지 들은 것으로 본다
 */
export function summarizeListening(
  db: DatabaseSync,
  book: string,
  durationOf: (item: string) => number | null | undefined = () => null,
): ItemSummary[] {
  const groups = new Map<string, StoredListenRow[]>();
  for (const r of listListenRows(db, book)) {
    const key = `${r.item}\u0000${r.kind}`;
    const list = groups.get(key);
    if (list) list.push(r);
    else groups.set(key, [r]);
  }
  return [...groups.values()]
    .map((rows) => {
      const { item, kind } = rows[0];
      const h = listenHistory(rows, durationOf(item), 0);
      return {
        item,
        kind,
        plays: h.sessions,
        completedPlays: h.full,
        listenedSec: h.listenedSec,
        lastAt: h.lastAt ?? 0,
        firstCompletedAt: h.firstFullAt,
      };
    })
    .sort((a, b) =>
      a.item === b.item
        ? a.kind.localeCompare(b.kind)
        : a.item < b.item
          ? -1
          : 1,
    );
}

export function listAllListenEvents(db: DatabaseSync): ListenEvent[] {
  const rows = db
    .prepare(
      "SELECT client_id, book, item, kind, started_at, listened_sec, completed FROM listen_events ORDER BY started_at, id",
    )
    .all() as {
    client_id: string;
    book: ListenEvent["book"];
    item: string;
    kind: ListenEvent["kind"];
    started_at: number;
    listened_sec: number;
    completed: number;
  }[];
  return rows.map((r) => ({
    clientId: r.client_id,
    book: r.book,
    item: r.item,
    kind: r.kind,
    startedAt: r.started_at,
    listenedSec: r.listened_sec,
    completed: r.completed === 1,
  }));
}
