import { describe, expect, it } from "vitest";
import { LESSONS } from "./lessons";
import { kanaPlannedMs, kanaSchedule } from "./schedule";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const DAY = 24 * 3600_000;

/** 가짜 레슨 목록 n개(id l1, l2, …) */
const fakeLessons = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `l${i + 1}`,
    title: `가짜 레슨 ${i + 1}`,
  }));

describe("가나 레슨 기대 일정: 목록 차례대로 1월 1일부터 하루 하나", () => {
  it("30개면 첫 레슨 1/1, 마지막 레슨 1/30(1/31은 여유)", () => {
    const s = kanaSchedule(fakeLessons(30));
    expect(s.plannedMs("l1")).toBe(kst("2027-01-01T00:00"));
    expect(s.plannedMs("l2")).toBe(kst("2027-01-02T00:00"));
    expect(s.plannedMs("l30")).toBe(kst("2027-01-30T00:00"));
  });

  it("18개면 1/1~1/18", () => {
    expect(kanaSchedule(fakeLessons(18)).plannedMs("l18")).toBe(
      kst("2027-01-18T00:00"),
    );
  });

  it("실제 레슨 목록도 n번째 레슨이 1월 n일이다(레슨 수는 목록에서 읽는다)", () => {
    const days = LESSONS.map((l) => kanaPlannedMs(l.id));
    expect(days).toEqual(
      LESSONS.map((_, i) => kst("2027-01-01T00:00") + i * DAY),
    );
  });

  it("목록에 없는 id(다리 레슨)는 날짜가 없다", () => {
    const s = kanaSchedule(fakeLessons(3));
    expect(s.unitPace("bridge-1", {}, kst("2027-01-10T09:00"))).toBeNull();
  });
});

describe("레슨 하나의 상태", () => {
  const s = kanaSchedule(fakeLessons(30));

  it("시작 전(12월 28일)에 첫 레슨을 끝냈으면 빠름 4일", () => {
    expect(
      s.unitPace(
        "l1",
        { l1: kst("2026-12-28T20:00") },
        kst("2026-12-29T09:00"),
      ),
    ).toEqual({ kind: "early", days: 4 });
  });

  it("1월 10일에 둘째 레슨(1/2)을 안 했으면 지연 8일", () => {
    expect(s.unitPace("l2", {}, kst("2027-01-10T09:00"))).toEqual({
      kind: "late",
      days: 8,
    });
  });
});

describe("가나 요약", () => {
  const s = kanaSchedule(fakeLessons(30));

  it("시작 전에 끝낸 레슨이 없으면 1월 1일 시작과 하루 하나씩 안내", () => {
    const v = s.pace({}, kst("2026-12-20T09:00"));
    expect(v.headline).toBe("1월 1일 시작");
    expect(v.lines).toEqual([
      "레슨 30개를 1월 1일부터 하루 하나씩",
      "다음 레슨 1. 가짜 레슨 1 1/1 (금)",
    ]);
  });

  it("시작 전에 레슨 두 개를 끝냈으면 2개 앞섬", () => {
    const done = {
      l1: kst("2026-12-28T20:00"),
      l2: kst("2026-12-29T20:00"),
    };
    expect(s.pace(done, kst("2026-12-30T09:00")).headline).toBe(
      "일정보다 2개 앞섬",
    );
  });

  it("1월 3일 아침에 아무것도 안 했으면 2개 늦음(1/1·1/2 몫), 오늘 할 레슨은 셋째", () => {
    const v = s.pace({}, kst("2027-01-03T08:00"));
    expect(v.headline).toBe("일정보다 2개 늦음");
    expect(v.lines).toEqual(["오늘 할 레슨 3. 가짜 레슨 3", "밀린 레슨 2개"]);
  });

  it("계획 밖 완료 기록(다리 레슨)은 세지 않는다", () => {
    expect(
      s.pace({ "bridge-1": kst("2026-12-01T09:00") }, kst("2026-12-02T09:00"))
        .summary.done,
    ).toBe(0);
  });
});
