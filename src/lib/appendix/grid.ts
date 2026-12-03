import type { AppendixLine } from "./schema";

// 규칙이 있는 줄(수·요일·날짜)을 표로 늘어놓는다. 표는 받아 적은 줄 그 자체에서 만들므로
// 표 칸의 글과 소리가 어긋날 수 없다. 칸을 누르면 그 줄의 소리를 튼다(줄 번호를 들고 있다).

export interface GridCell {
  /** 줄 목록에서의 번호 */
  line: number;
  ja: string;
  reading?: string;
  ko?: string;
}

export interface Grid {
  table: string;
  rows: string[];
  cols: string[];
  /** cells[행][열], 빈칸은 null */
  cells: (GridCell | null)[][];
}

/** 줄의 cell 자리로 표를 만든다. 표·행·열은 처음 나온 차례. 같은 칸에 둘이면 먼저 나온 줄을 쓴다 */
export function buildGrids(lines: readonly AppendixLine[]): Grid[] {
  const order: string[] = [];
  const byTable = new Map<
    string,
    { rows: string[]; cols: string[]; at: Map<string, GridCell> }
  >();
  lines.forEach((l, i) => {
    if (!l.cell) return;
    const { table, row, col } = l.cell;
    let t = byTable.get(table);
    if (!t) {
      t = { rows: [], cols: [], at: new Map() };
      byTable.set(table, t);
      order.push(table);
    }
    if (!t.rows.includes(row)) t.rows.push(row);
    if (!t.cols.includes(col)) t.cols.push(col);
    const key = `${row}\u0000${col}`;
    if (!t.at.has(key))
      t.at.set(key, { line: i, ja: l.ja, reading: l.reading, ko: l.ko });
  });
  return order.map((table) => {
    const t = byTable.get(table);
    if (!t) throw new Error("표를 잃었다");
    return {
      table,
      rows: t.rows,
      cols: t.cols,
      cells: t.rows.map((r) =>
        t.cols.map((c) => t.at.get(`${r}\u0000${c}`) ?? null),
      ),
    };
  });
}
