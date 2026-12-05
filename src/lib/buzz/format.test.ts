import { describe, expect, it } from "vitest";
import { buzzHref, doneAtLabel } from "./format";

describe("doneAtLabel", () => {
  it("한국 시각으로 날짜·요일·시:분을 쓴다(UTC로는 전날인 아침도 그날로)", () => {
    expect(doneAtLabel(Date.parse("2027-01-01T22:05:00Z"))).toBe(
      "1/2 (토) 07:05",
    );
  });
});

describe("buzzHref", () => {
  it("달과 넣어 본 날짜를 주소에 남긴다", () => {
    expect(
      buzzHref("2027-q1", { month: 2, now: "2027-01-15T09:00+09:00" }),
    ).toBe("/buzz/2027-q1?m=2&now=2027-01-15T09%3A00%2B09%3A00");
  });
  it("아무것도 없으면 분기 주소만", () => {
    expect(buzzHref("2027-q2", {})).toBe("/buzz/2027-q2");
  });
});
