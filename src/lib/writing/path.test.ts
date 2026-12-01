import { describe, expect, it } from "vitest";
import { pathPoints } from "./path";

const round = (p: { x: number; y: number }) => ({
  x: Math.round(p.x * 10) / 10,
  y: Math.round(p.y * 10) / 10,
});

describe("획 경로를 점으로", () => {
  it("상대 직선 곡선(c)은 시작점에서 끝점까지 고르게 찍힌다", () => {
    const pts = pathPoints("M10,20c10,0,20,0,30,0", 4).map(round);
    expect(pts).toEqual([
      { x: 10, y: 20 },
      { x: 20, y: 20 },
      { x: 30, y: 20 },
      { x: 40, y: 20 },
    ]);
  });

  it("이어진 상대 곡선은 앞 조각의 끝에서 이어 간다", () => {
    const pts = pathPoints("M0,0c0,5,0,10,0,10c5,0,10,0,10,0", 3).map(round);
    expect(pts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
    ]);
  });

  it("절대 좌표 L·C도 읽는다", () => {
    const pts = pathPoints("M0,0L0,10C0,10,10,10,10,10", 3).map(round);
    expect(pts).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 10 },
    ]);
  });

  it("좌우가 같은 굽은 곡선의 가운데 점은 곡선 꼭대기에 놓인다", () => {
    const pts = pathPoints("M0,0c0,40,40,40,40,0", 3).map(round);
    expect(pts[1]).toEqual({ x: 20, y: 30 });
  });
});
