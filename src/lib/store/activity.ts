import type { DatabaseSync } from "node:sqlite";
import type { ActivityEvent } from "@/lib/activity/schema";

// 활동 기록 저장. 오프라인 대기열이 다시 보내도 client_id로 한 번만 들어간다.

export function addActivityEvents(
  db: DatabaseSync,
  events: readonly ActivityEvent[],
): number {
  const insert = db.prepare(
    `INSERT INTO activity_events (client_id, at, kind, area, item, ms, ok, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(client_id) DO NOTHING`,
  );
  let added = 0;
  db.exec("BEGIN");
  try {
    for (const e of events) {
      added += Number(
        insert.run(
          e.clientId,
          e.at,
          e.kind,
          e.area,
          e.item,
          e.ms,
          e.ok === null ? null : e.ok ? 1 : 0,
          e.data === null ? null : JSON.stringify(e.data),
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

interface Row {
  client_id: string;
  at: number;
  kind: ActivityEvent["kind"];
  area: ActivityEvent["area"];
  item: string;
  ms: number | null;
  ok: number | null;
  data: string | null;
}

/** 시각 순으로 전부(since를 주면 그 뒤만) */
export function listActivityEvents(
  db: DatabaseSync,
  since = 0,
): ActivityEvent[] {
  const rows = db
    .prepare(
      `SELECT client_id, at, kind, area, item, ms, ok, data FROM activity_events
       WHERE at >= ? ORDER BY at, id`,
    )
    .all(since) as unknown as Row[];
  return rows.map((r) => ({
    clientId: r.client_id,
    at: r.at,
    kind: r.kind,
    area: r.area,
    item: r.item,
    ms: r.ms,
    ok: r.ok === null ? null : r.ok === 1,
    data: r.data === null ? null : JSON.parse(r.data),
  }));
}
