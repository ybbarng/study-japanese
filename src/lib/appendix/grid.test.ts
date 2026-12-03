import { describe, expect, it } from "vitest";
import { buildGrids } from "./grid";
import type { AppendixLine } from "./schema";

// 모양만 같은 가짜 줄(교재 글이 아니다)
function line(
  ja: string,
  cell?: AppendixLine["cell"],
  start = 0,
): AppendixLine {
  return { start, end: start + 1, ja, cell };
}

describe("buildGrids", () => {
  it("같은 표의 줄을 처음 나온 행·열 차례로 칸에 놓고 줄 번호를 든다", () => {
    const grids = buildGrids([
      line("머리"),
      line("가1", { table: "수", row: "가", col: "1" }),
      line("가2", { table: "수", row: "가", col: "2" }),
      line("나1", { table: "수", row: "나", col: "1" }),
    ]);
    expect(grids).toHaveLength(1);
    expect(grids[0].rows).toEqual(["가", "나"]);
    expect(grids[0].cols).toEqual(["1", "2"]);
    expect(grids[0].cells[0].map((c) => c?.line)).toEqual([1, 2]);
    expect(grids[0].cells[1]).toEqual([
      { line: 3, ja: "나1", reading: undefined, ko: undefined },
      null,
    ]);
  });

  it("표 이름이 다르면 다른 표로 나눈다", () => {
    const grids = buildGrids([
      line("a", { table: "첫 표", row: "r", col: "c" }),
      line("b", { table: "둘째 표", row: "r", col: "c" }),
    ]);
    expect(grids.map((g) => g.table)).toEqual(["첫 표", "둘째 표"]);
  });

  it("칸 자리가 없는 줄만 있으면 표가 없다", () => {
    expect(buildGrids([line("a"), line("b")])).toEqual([]);
  });
});
