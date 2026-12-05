import { describe, expect, it } from "vitest";
import type { DeadlineGoal } from "./goal";
import {
  goalLine,
  paceText,
  quarterTail,
  statusText,
  unitBadge,
} from "./goal-text";
import { buzzQuarter, QUARTERS } from "./quarter";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const FEB1 = kst("2027-02-01T00:00");

describe("goalLine", () => {
  it("마감 날·누적 수·목표에 든 수", () => {
    const g: DeadlineGoal = {
      to: 18,
      deadlineMs: FEB1,
      total: 18,
      done: 2,
      status: { kind: "achieved", early: true },
    };
    expect(goalLine(g, "강")).toBe("1/31까지 18강 중 2강");
  });
});

describe("statusText", () => {
  it("마감 전에는 실패 색 없이 남은 날, 마감 날엔 오늘 마감", () => {
    const open = (daysLeft: number) =>
      statusText(
        { kind: "open", remaining: 3, daysLeft, pace: { kind: "onTrack" } },
        "강",
      );
    expect([open(17), open(1)]).toEqual([
      { text: "마감까지 17일", tone: "soft" },
      { text: "오늘 마감", tone: "soft" },
    ]);
  });
  it("마감 뒤에는 달성 또는 미달(남은 수)", () => {
    expect([
      statusText({ kind: "achieved", early: false }, "강"),
      statusText({ kind: "missed", remaining: 2 }, "강"),
      statusText({ kind: "missed", remaining: 0 }, "과"),
    ]).toEqual([
      { text: "달성", tone: "good" },
      { text: "미달(2강 남음)", tone: "bad" },
      { text: "미달(마감 뒤 다 끝냄)", tone: "bad" },
    ]);
  });
});

describe("paceText", () => {
  it("앞서면 여유, 뒤지면 마감까지 하루 몫(실패 색 아님)", () => {
    expect([
      paceText({ kind: "ahead", units: 2 }, "강"),
      paceText({ kind: "behind", units: 5, perDay: 0.8 }, "강"),
    ]).toEqual([
      { text: "속도 2강 여유", tone: "good" },
      { text: "마감까지 하루 0.8강", tone: "soft" },
    ]);
  });
});

describe("unitBadge", () => {
  it("마감 전 기대 날짜가 지난 강은 옅은 '기대 n일 지남'", () => {
    expect(
      unitBadge({ kind: "late", days: 9 }, null, FEB1, kst("2027-01-14T09:00")),
    ).toEqual({ text: "기대 9일 지남", tone: "soft" });
  });
  it("마감이 지났는데 안 끝낸 강은 마감 지남 n일(실패 색)", () => {
    expect(
      unitBadge(
        { kind: "late", days: 28 },
        null,
        FEB1,
        kst("2027-02-02T09:00"),
      ),
    ).toEqual({ text: "마감 지남 2일", tone: "bad" });
  });
  it("마감 뒤에 끝낸 강은 마감 뒤 끝냄", () => {
    expect(
      unitBadge(
        { kind: "doneLate", days: 27 },
        kst("2027-02-01T08:00"),
        FEB1,
        kst("2027-02-02T09:00"),
      ),
    ).toEqual({ text: "마감 뒤 끝냄", tone: "faint" });
  });
});

describe("quarterTail", () => {
  const [Q1] = QUARTERS;
  it("1월 15일: 이번 달 마감까지 더 끝낼 수", () => {
    const q = buzzQuarter(
      Q1,
      new Map([[1, kst("2027-01-02T10:00")]]),
      kst("2027-01-15T09:00"),
    );
    expect(quarterTail(q, "강").text).toBe("이번 달 마감 1/31까지 17강 더");
  });
  it("12월에는 다음 마감 1/31", () => {
    const q = buzzQuarter(Q1, new Map(), kst("2026-12-20T09:00"));
    expect(quarterTail(q, "강").text).toBe("다음 마감 1/31까지 18강 더");
  });
  it("1월 목표를 달성했으면 다음 마감 2/28까지 남은 수", () => {
    const all = new Map(
      Array.from(
        { length: 18 },
        (_, i) => [i + 1, kst("2027-01-10T10:00")] as [number, number],
      ),
    );
    const q = buzzQuarter(Q1, all, kst("2027-01-15T09:00"));
    expect(quarterTail(q, "강").text).toBe("다음 마감 2/28까지 20강 더");
  });
});
