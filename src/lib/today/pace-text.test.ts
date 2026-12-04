import { describe, expect, it } from "vitest";
import { paceBadge, shortDate, standingText } from "./pace-text";

const day = (ymd: string) => Date.parse(`${ymd}T00:00+09:00`);

describe("shortDate", () => {
  it("한국 날짜와 요일로 `1/5 (화)`", () => {
    expect(shortDate(day("2027-01-05"))).toBe("1/5 (화)");
    expect(shortDate(day("2027-02-28"))).toBe("2/28 (일)");
  });
});

describe("paceBadge", () => {
  it("상태마다 글자로 적는다", () => {
    expect(paceBadge({ kind: "early", days: 3 })).toEqual({
      text: "빠름 3일",
      tone: "good",
    });
    expect(paceBadge({ kind: "late", days: 2 })).toEqual({
      text: "지연 2일",
      tone: "warn",
    });
    expect(paceBadge({ kind: "doneLate", days: 4 })).toEqual({
      text: "4일 늦게 끝냄",
      tone: "faint",
    });
    expect(paceBadge({ kind: "onTime" })?.text).toBe("제날 끝냄");
    expect(paceBadge({ kind: "today" })?.text).toBe("오늘");
  });

  it("아직 날짜 전이면 상태 글 없이 날짜만 보인다", () => {
    expect(paceBadge({ kind: "upcoming" })).toBeNull();
  });
});

describe("standingText", () => {
  it("앞섬·늦음·일정대로·시작 전·모두 끝냄", () => {
    expect(standingText({ kind: "ahead", units: 2 }, "강")).toBe(
      "일정보다 2강 앞섬",
    );
    expect(standingText({ kind: "behind", units: 3 }, "개")).toBe(
      "일정보다 3개 늦음",
    );
    expect(standingText({ kind: "onTrack" }, "강")).toBe("일정대로");
    expect(
      standingText({ kind: "notStarted", firstDayMs: day("2027-01-01") }, "강"),
    ).toBe("1월 1일 시작");
    expect(standingText({ kind: "complete" }, "강")).toBe("모두 끝냄");
  });
});
