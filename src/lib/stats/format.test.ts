import { describe, expect, it } from "vitest";
import { formatDuration, lectureLabel, weekLabel } from "./format";

describe("시간 글자", () => {
  it.each([
    [0, "0분"],
    [20_000, "1분 미만"],
    [12 * 60_000, "12분"],
    [60 * 60_000, "1시간"],
    [65 * 60_000 + 20_000, "1시간 5분"],
  ])("%d ms → %s", (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});

describe("강 이름", () => {
  it("일무따 강의 열쇠는 n강과 강 화면 주소로", () => {
    expect(lectureLabel("ilmuta", "L03")).toEqual({
      label: "3강",
      href: "/ilmuta/3",
    });
  });

  it("일문따 강의 열쇠는 과와 몇째 강의, 과 화면 주소로", () => {
    expect(lectureLabel("ilmunta", "L05-02")).toEqual({
      label: "5과 강의 2",
      href: "/ilmunta/5",
    });
  });

  it("모르는 열쇠는 그대로 두고 주소를 비운다", () => {
    expect(lectureLabel("ilmuta", "extra")).toEqual({
      label: "extra",
      href: null,
    });
  });

  it("주 열쇠는 월/일로", () => {
    expect(weekLabel("2027-01-04")).toBe("1/4");
  });
});
