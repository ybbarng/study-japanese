import { describe, expect, it } from "vitest";
import {
  type ActivityEvent,
  activityBatchSchema,
  activityEventSchema,
} from "@/lib/activity/schema";
import { addActivityEvents, listActivityEvents } from "./activity";
import { openDb } from "./db";

const T0 = Date.UTC(2027, 0, 4, 23, 10); // 2027-01-05 08:10 KST 출근길

function event(overrides: Partial<ActivityEvent> = {}): ActivityEvent {
  return {
    clientId: crypto.randomUUID(),
    at: T0,
    kind: "answer",
    area: "kana",
    item: "hira:sa",
    ms: 2400,
    ok: false,
    data: { picked: "hira:chi" },
    ...overrides,
  };
}

describe("활동 기록 저장", () => {
  it("넣은 줄을 맞음·data까지 그대로 읽는다", () => {
    const db = openDb(":memory:");
    const e = event();
    addActivityEvents(db, [e]);
    expect(listActivityEvents(db)).toEqual([e]);
  });

  it("ok·ms·data가 비어 있는 줄은 null로 읽는다", () => {
    const db = openDb(":memory:");
    const e = event({ kind: "screen", ms: null, ok: null, data: null });
    addActivityEvents(db, [e]);
    expect(listActivityEvents(db)[0]).toEqual(e);
  });

  it("오프라인 뒤 같은 clientId를 다시 보내도 한 번만 들어가고, 더한 수는 새 줄만 센다", () => {
    const db = openDb(":memory:");
    const a = event({ clientId: "aaaaaaaa" });
    expect(addActivityEvents(db, [a])).toBe(1);
    expect(addActivityEvents(db, [a, event({ clientId: "bbbbbbbb" })])).toBe(1);
    expect(listActivityEvents(db).map((e) => e.clientId)).toEqual([
      "aaaaaaaa",
      "bbbbbbbb",
    ]);
  });

  it("시각 순으로 읽고, since를 주면 그 시각부터만", () => {
    const db = openDb(":memory:");
    addActivityEvents(db, [
      event({ clientId: "late0000", at: T0 + 2000 }),
      event({ clientId: "early000", at: T0 }),
    ]);
    expect(listActivityEvents(db).map((e) => e.clientId)).toEqual([
      "early000",
      "late0000",
    ]);
    expect(listActivityEvents(db, T0 + 1).map((e) => e.clientId)).toEqual([
      "late0000",
    ]);
  });
});

describe("활동 기록 모양", () => {
  it("모르는 종류·영역은 받지 않는다", () => {
    expect(activityEventSchema.safeParse(event({})).success).toBe(true);
    expect(
      activityEventSchema.safeParse({ ...event(), kind: "click" }).success,
    ).toBe(false);
    expect(
      activityEventSchema.safeParse({ ...event(), area: "french" }).success,
    ).toBe(false);
  });

  it("긴 글(교재 문장 같은 것)은 item·data에 담기지 않는다", () => {
    const long = "あ".repeat(65);
    expect(activityEventSchema.safeParse(event({ item: long })).success).toBe(
      false,
    );
    expect(
      activityEventSchema.safeParse(event({ data: { s: "あ".repeat(33) } }))
        .success,
    ).toBe(false);
  });

  it("세 시간 넘는 머문 시간과 9개 넘는 data 칸은 거절한다", () => {
    expect(
      activityEventSchema.safeParse(event({ ms: 3 * 60 * 60 * 1000 + 1 }))
        .success,
    ).toBe(false);
    const nine = Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [`k${i}`, i]),
    );
    expect(activityEventSchema.safeParse(event({ data: nine })).success).toBe(
      false,
    );
  });

  it("한 번에 500줄까지 받는다", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        event({ clientId: `id-${String(i).padStart(6, "0")}` }),
      );
    expect(activityBatchSchema.safeParse({ events: many(500) }).success).toBe(
      true,
    );
    expect(activityBatchSchema.safeParse({ events: many(501) }).success).toBe(
      false,
    );
  });
});
