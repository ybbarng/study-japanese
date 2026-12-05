import { describe, expect, it } from "vitest";
import { homeBuzzLine } from "./home-buzz";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

describe("homeBuzzLine", () => {
  it("시작 전 12월에 끝낸 강이 없으면 첫 마감(1/31)까지 18강을 더 끝내야 한다고 보인다", () => {
    expect(homeBuzzLine([], kst("2026-12-05T09:00"))).toEqual({
      text: "다음 마감 1/31까지 18강 더",
      tone: "soft",
    });
  });

  it("1월 중에 2강을 끝냈으면 이번 달 마감까지 16강 더", () => {
    const done: [number, number][] = [
      [2, kst("2026-12-20T10:00")],
      [4, kst("2027-01-12T10:00")],
    ];
    expect(homeBuzzLine(done, kst("2027-01-20T09:00"))?.text).toBe(
      "이번 달 마감 1/31까지 16강 더",
    );
  });

  it("2분기와 교재가 없을 때는 판정을 두지 않는다", () => {
    expect(homeBuzzLine([], kst("2027-04-07T09:00"))).toBeNull();
    expect(homeBuzzLine(null, kst("2027-01-20T09:00"))).toBeNull();
  });
});
