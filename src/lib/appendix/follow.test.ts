import { describe, expect, it } from "vitest";
import { lineAt, seekPoint } from "./follow";

const LINES = [
  { start: 2, end: 4 },
  { start: 6, end: 9 },
  { start: 12, end: 14 },
];

describe("lineAt", () => {
  it("첫 줄 앞이면 -1이다", () => {
    expect(lineAt(LINES, 0.5)).toBe(-1);
  });

  it("줄 안이면 그 줄이다", () => {
    expect(lineAt(LINES, 7)).toBe(1);
  });

  it("줄 사이 틈에서는 방금 끝난 줄을 그대로 둔다", () => {
    expect(lineAt(LINES, 10.5)).toBe(1);
  });

  it("줄을 눌러 시작 조금 앞으로 옮긴 자리에서도 그 줄이다", () => {
    expect(lineAt(LINES, seekPoint(LINES[2]))).toBe(2);
  });
});

describe("seekPoint", () => {
  it("시작 조금 앞으로 가되 0 아래로는 가지 않는다", () => {
    expect(seekPoint({ start: 6, end: 9 })).toBeCloseTo(5.85);
    expect(seekPoint({ start: 0.05, end: 1 })).toBe(0);
  });
});
