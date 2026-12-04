import { describe, expect, it } from "vitest";
import { LESSONS } from "./lessons";
import { kanaPace, kanaPlannedMs, kanaUnitPace } from "./schedule";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

describe("가나 레슨 기대 일정", () => {
  it("레슨 18개 모두 1/1~1/14 사이에 날짜가 있다(첫 레슨 1/1, 마지막 레슨 1/14)", () => {
    const days = LESSONS.map((l) => kanaPlannedMs(l.id));
    expect(days.filter((d) => d === null)).toEqual([]);
    expect(days[0]).toBe(kst("2027-01-01T00:00"));
    expect(days.at(-1)).toBe(kst("2027-01-14T00:00"));
  });

  it("시작 전에 첫 레슨을 끝냈으면 빠름, 1월 10일에 둘째 레슨을 안 했으면 지연 8일", () => {
    const done = { [LESSONS[0].id]: kst("2026-12-28T20:00") };
    expect(kanaUnitPace(LESSONS[0].id, done, kst("2026-12-29T09:00"))).toEqual({
      kind: "early",
      days: 4,
    });
    expect(kanaUnitPace(LESSONS[1].id, done, kst("2027-01-10T09:00"))).toEqual({
      kind: "late",
      days: 8,
    });
  });

  it("레슨 목록에 없는 id는 날짜가 없다", () => {
    expect(kanaUnitPace("bridge-1", {}, kst("2027-01-10T09:00"))).toBeNull();
  });
});

describe("kanaPace: 가나 요약", () => {
  it("시작 전에 끝낸 레슨이 없으면 1월 1일 시작", () => {
    const v = kanaPace({}, kst("2026-12-20T09:00"));
    expect(v.headline).toBe("1월 1일 시작");
    expect(v.lines[0]).toBe("1주차 히라가나 · 2주차 가타카나 레슨을 고르게");
  });

  it("시작 전에 레슨 두 개를 끝냈으면 2개 앞섬", () => {
    const done = {
      [LESSONS[0].id]: kst("2026-12-28T20:00"),
      [LESSONS[1].id]: kst("2026-12-29T20:00"),
    };
    expect(kanaPace(done, kst("2026-12-30T09:00")).headline).toBe(
      "일정보다 2개 앞섬",
    );
  });

  it("1월 3일 아침에 아무것도 안 했으면 2개 늦음(1/1·1/2 몫)이고 오늘 할 레슨 둘", () => {
    const v = kanaPace({}, kst("2027-01-03T08:00"));
    expect(v.headline).toBe("일정보다 2개 늦음");
    expect(v.summary.dueToday).toEqual([LESSONS[2].id, LESSONS[3].id]);
    expect(v.lines).toContain("밀린 레슨 2개");
  });

  it("다리 레슨처럼 계획 밖 완료 기록은 세지 않는다", () => {
    expect(
      kanaPace({ "bridge-1": kst("2026-12-01T09:00") }, kst("2026-12-02T09:00"))
        .summary.done,
    ).toBe(0);
  });
});
