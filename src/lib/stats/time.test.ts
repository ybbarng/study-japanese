import { describe, expect, it } from "vitest";
import type { ActivityEvent } from "@/lib/activity/schema";
import {
  mergeSpans,
  msByDay,
  msByHour,
  msByWeekday,
  studyIntervals,
  subtractSpans,
  weekOf,
} from "./time";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const MIN = 60_000;

function screen(
  iso: string,
  minutes: number,
  area: ActivityEvent["area"] = "kana",
): ActivityEvent {
  return {
    clientId: `s-${iso}-${area}`,
    at: kst(iso),
    kind: "screen",
    area,
    item: `/${area}`,
    ms: minutes * MIN,
    ok: null,
    data: null,
  };
}

const listen = (iso: string, minutes: number) => ({
  startedAt: kst(iso),
  listenedSec: minutes * 60,
});

describe("구간 계산", () => {
  it("겹치거나 맞닿은 구간을 합치고 시작 순으로 돌려준다", () => {
    expect(
      mergeSpans([
        [50, 60],
        [10, 20],
        [15, 30],
        [30, 40],
      ]),
    ).toEqual([
      [10, 40],
      [50, 60],
    ]);
  });

  it("빼는 구간이 가운데·양 끝을 덮으면 남은 조각만", () => {
    const cuts: [number, number][] = [
      [0, 15],
      [40, 50],
      [90, 200],
    ];
    expect(subtractSpans(10, 100, cuts)).toEqual([
      [15, 40],
      [50, 90],
    ]);
    expect(subtractSpans(20, 30, cuts)).toEqual([[20, 30]]);
    expect(subtractSpans(100, 150, cuts)).toEqual([]);
  });
});

describe("공부한 시간 갈래 나누기", () => {
  it("강의를 틀어 둔 채 강 화면을 본 시간은 듣기로 한 번만 센다", () => {
    const ivs = studyIntervals(
      [listen("2027-01-05T08:00", 20)],
      [screen("2027-01-05T07:55", 30, "ilmuta")],
    );
    const day = msByDay(ivs).get("2027-01-05");
    expect(day?.listen).toBe(20 * MIN);
    // 07:55~08:00 + 08:20~08:25
    expect(day?.ilmuta).toBe(10 * MIN);
  });

  it("창 두 개로 겹친 화면은 먼저 시작한 쪽으로 한 번만 센다", () => {
    const ivs = studyIntervals(
      [],
      [
        screen("2027-01-05T20:00", 10, "kana"),
        screen("2027-01-05T20:05", 10, "ilmunta"),
      ],
    );
    const day = msByDay(ivs).get("2027-01-05");
    expect(day?.kana).toBe(10 * MIN);
    expect(day?.ilmunta).toBe(5 * MIN);
  });

  it("머문 시간이 없는 줄과 화면이 아닌 줄(문제 답)은 시간에 넣지 않는다", () => {
    const answer: ActivityEvent = {
      ...screen("2027-01-05T09:00", 1),
      kind: "answer",
      ms: 3000,
    };
    expect(
      studyIntervals([], [answer, { ...screen("2027-01-05T09:00", 0) }]),
    ).toEqual([]);
  });
});

describe("한국 날짜·시간대·요일에 모으기", () => {
  it("한국 자정을 넘긴 구간은 두 날로 나눈다(UTC 날짜가 아니라)", () => {
    const ivs = studyIntervals([listen("2027-01-05T23:50", 20)], []);
    const byDay = msByDay(ivs);
    expect(byDay.get("2027-01-05")?.listen).toBe(10 * MIN);
    expect(byDay.get("2027-01-06")?.listen).toBe(10 * MIN);
  });

  it("출근길 8시대와 저녁 21시대에 시간이 쌓인다", () => {
    const hours = msByHour(
      studyIntervals(
        [listen("2027-01-05T08:30", 40)],
        [screen("2027-01-05T21:00", 15)],
      ),
    );
    expect(hours[8]).toBe(30 * MIN);
    expect(hours[9]).toBe(10 * MIN);
    expect(hours[21]).toBe(15 * MIN);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(55 * MIN);
  });

  it("요일은 월요일부터 센다(2027-01-04는 월요일, 01-10은 일요일)", () => {
    const days = msByWeekday(
      studyIntervals(
        [listen("2027-01-04T08:00", 10)],
        [screen("2027-01-10T10:00", 5)],
      ),
    );
    expect(days).toEqual([10 * MIN, 0, 0, 0, 0, 0, 5 * MIN]);
  });

  it("주는 그 날이 든 주의 월요일로, 한국 날짜로 정한다", () => {
    expect(weekOf(kst("2027-01-10T23:59"))).toBe("2027-01-04");
    expect(weekOf(kst("2027-01-11T00:01"))).toBe("2027-01-11");
  });
});
