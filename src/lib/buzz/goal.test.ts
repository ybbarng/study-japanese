import { describe, expect, it } from "vitest";
import { deadlineGoal, perDayShare, squareState } from "./goal";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
// 1월 목표 1~3번: 기대 날짜 1/1·1/15·1/31, 마감은 2월 1일 0시(1월 31일 끝)
const PLANNED = new Map([
  [1, kst("2027-01-01T00:00")],
  [2, kst("2027-01-15T00:00")],
  [3, kst("2027-01-31T00:00")],
]);
const DEADLINE = kst("2027-02-01T00:00");
const done = (entries: [number, string][]) =>
  new Map(entries.map(([no, iso]) => [no, kst(iso)]));
const goalAt = (entries: [number, string][], nowIso: string) =>
  deadlineGoal(3, PLANNED, done(entries), DEADLINE, kst(nowIso));

describe("deadlineGoal 마감 경계", () => {
  it("마감 날 23:59(한국)에 마지막을 끝내면 마감 뒤에 봐도 달성", () => {
    const g = goalAt(
      [
        [1, "2027-01-02T10:00"],
        [2, "2027-01-16T10:00"],
        [3, "2027-01-31T23:59"],
      ],
      "2027-02-01T09:00",
    );
    expect([g.done, g.status]).toEqual([3, { kind: "achieved", early: false }]);
  });

  it("다음 날 0:00에 끝내면 끝내긴 했어도 미달(목표에 든 수는 2)", () => {
    const g = goalAt(
      [
        [1, "2027-01-02T10:00"],
        [2, "2027-01-16T10:00"],
        [3, "2027-02-01T00:00"],
      ],
      "2027-02-02T09:00",
    );
    expect([g.done, g.status]).toEqual([2, { kind: "missed", remaining: 0 }]);
  });

  it("마감이 지났는데 안 끝낸 것이 있으면 미달과 지금 남은 수", () => {
    const g = goalAt([[1, "2027-01-02T10:00"]], "2027-02-03T09:00");
    expect(g.status).toEqual({ kind: "missed", remaining: 2 });
  });
});

describe("deadlineGoal 미리·거꾸로 끝냄", () => {
  it("12월에 미리 끝낸 것도 1월 목표에 든다", () => {
    const g = goalAt([[2, "2026-12-20T10:00"]], "2026-12-21T09:00");
    expect(g.done).toBe(1);
  });

  it("차례를 거꾸로(3번부터) 끝내도 마감 전이면 다 들어 달성", () => {
    const g = goalAt(
      [
        [3, "2027-01-03T10:00"],
        [2, "2027-01-04T10:00"],
        [1, "2027-01-05T10:00"],
      ],
      "2027-01-06T09:00",
    );
    expect([g.done, g.status]).toEqual([3, { kind: "achieved", early: true }]);
  });

  it("지금보다 뒤에 끝낸 기록(미리 보는 날짜)은 아직 안 끝낸 것", () => {
    const g = goalAt([[1, "2027-01-10T10:00"]], "2027-01-05T09:00");
    expect(g.done).toBe(0);
  });
});

describe("deadlineGoal 마감 전 속도", () => {
  it("기대 일정보다 뒤져도 마감 전이면 실패가 아니라 남은 날과 하루 몫", () => {
    // 1/20: 1·2번 기대 날짜가 지났는데 아무것도 안 끝냄. 1/20~1/31 열이틀에 3개
    const g = goalAt([], "2027-01-20T09:00");
    expect(g.status).toEqual({
      kind: "open",
      remaining: 3,
      daysLeft: 12,
      pace: { kind: "behind", units: 2, perDay: 0.3 },
    });
  });

  it("오늘까지 몫만큼 끝냈으면 차례가 달라도 일정대로", () => {
    const g = goalAt([[3, "2027-01-02T10:00"]], "2027-01-03T09:00");
    expect(g.status).toEqual({
      kind: "open",
      remaining: 2,
      daysLeft: 29,
      pace: { kind: "onTrack" },
    });
  });

  it("오늘까지 몫보다 많이 끝냈으면 그만큼 여유", () => {
    const g = goalAt(
      [
        [3, "2027-01-02T10:00"],
        [2, "2027-01-02T11:00"],
      ],
      "2027-01-03T09:00",
    );
    expect(g.status.kind === "open" && g.status.pace).toEqual({
      kind: "ahead",
      units: 1,
    });
  });

  it("마감 날 아침에는 남은 날이 하루", () => {
    const g = goalAt([[1, "2027-01-02T10:00"]], "2027-01-31T08:00");
    expect(g.status.kind === "open" && g.status.daysLeft).toBe(1);
  });

  it("끝낸 것 없이 첫 기대 날짜 전이면 시작 전", () => {
    const g = goalAt([], "2026-12-10T09:00");
    expect(g.status.kind === "open" && g.status.pace).toEqual({
      kind: "notStarted",
      firstDayMs: kst("2027-01-01T00:00"),
    });
  });
});

describe("perDayShare", () => {
  it("남은 것을 남은 날로 나눠 소수 첫째 자리에서 올린다", () => {
    expect([
      perDayShare(14, 17),
      perDayShare(16, 16),
      perDayShare(3, 2),
      perDayShare(0, 5),
    ]).toEqual([0.9, 1, 1.5, 0]);
  });
});

describe("squareState", () => {
  const planned = kst("2027-01-15T00:00");
  it("끝냄은 마감 뒤에 끝냈어도 끝냄", () => {
    expect(
      squareState(
        planned,
        kst("2027-02-03T10:00"),
        DEADLINE,
        kst("2027-02-04T09:00"),
      ),
    ).toBe("done");
  });
  it("마감 전에 기대 날짜가 지난 칸은 마감 지남이 아니라 속도보다 늦음", () => {
    expect(squareState(planned, null, DEADLINE, kst("2027-01-31T23:59"))).toBe(
      "behind",
    );
  });
  it("마감 다음 날 0시부터 안 끝낸 칸은 마감 지남", () => {
    expect(squareState(planned, null, DEADLINE, DEADLINE)).toBe("missed");
  });
  it("기대 날짜가 오늘이거나 아직이면 아직", () => {
    expect(squareState(planned, null, DEADLINE, kst("2027-01-15T20:00"))).toBe(
      "upcoming",
    );
  });
});
