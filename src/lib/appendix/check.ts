import { matchesRule, readByRule } from "./numbers";
import type { Appendix } from "./schema";

// 부록 글 파일 점검(`pnpm appendix:check`). 수를 읽는 줄은 받아 적은 소리가 아니라 수 읽기 규칙과 대조한다.

export interface AppendixProblem {
  item: string;
  /** 줄 번호(1부터). 파일 전체 문제면 없다 */
  line?: number;
  message: string;
}

export function checkAppendix(data: Appendix): AppendixProblem[] {
  const out: AppendixProblem[] = [];
  const ids = new Set<string>();
  for (const item of data.items) {
    if (ids.has(item.id))
      out.push({ item: item.id, message: "같은 항목이 두 번 있다" });
    ids.add(item.id);
    if (item.lines.length === 0)
      out.push({ item: item.id, message: "줄이 없다" });
    const cells = new Set<string>();
    item.lines.forEach((l, i) => {
      const at = { item: item.id, line: i + 1 };
      const prev = item.lines[i - 1];
      if (prev && l.start < prev.start)
        out.push({ ...at, message: "앞 줄보다 먼저 시작한다" });
      if (l.end > item.durationSec + 0.5)
        out.push({ ...at, message: "오디오 길이를 넘는다" });
      if (!l.heading && !l.ko)
        out.push({ ...at, message: "뜻(또는 한글 소리)이 없다" });
      if (l.n !== undefined) {
        const rule = l.rule ?? "number";
        const reading = l.reading ?? l.ja;
        if (!matchesRule(rule, l.n, reading))
          out.push({
            ...at,
            message: `${l.n}의 읽기가 규칙(${readByRule(rule, l.n)})과 다르다`,
          });
      } else if (l.rule)
        out.push({ ...at, message: "읽기 규칙만 있고 수(n)가 없다" });
      if (l.cell) {
        const key = `${l.cell.table}/${l.cell.row}/${l.cell.col}`;
        if (cells.has(key))
          out.push({ ...at, message: `표 칸이 겹친다: ${key}` });
        cells.add(key);
      }
    });
  }
  return out;
}
