"use client";

import type { Grid, GridCell } from "@/lib/appendix/grid";
import { cn } from "@/lib/cn";

interface Props {
  grid: Grid;
  /** 지금 소리 나는 줄 번호 */
  at: number;
  onPlay: (line: number) => void;
}

/**
 * 규칙이 있는 줄(수·요일·날짜)을 표로. 칸은 받아 적은 줄 그 자체라 소리와 어긋나지 않는다.
 * 칸을 누르면 그 소리를 듣고, 지금 나오는 칸을 강조한다. 넓은 표는 표 안에서만 옆으로 민다.
 */
export function AppendixGrid({ grid, at, onPlay }: Props) {
  const single = grid.rows.length === 1;
  return (
    <section aria-label={`${grid.table} 표`} className="min-w-0">
      <h3 className="mb-2 text-sm text-ink-faint">{grid.table}</h3>
      {single ? (
        <ul className="flex flex-wrap gap-2">
          {grid.cells[0].map((cell, i) =>
            cell ? (
              <li key={grid.cols[i]}>
                <CellButton
                  cell={cell}
                  current={cell.line === at}
                  onPlay={onPlay}
                />
              </li>
            ) : null,
          )}
        </ul>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-bg-raised p-2">
          <table className="w-full border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="w-0" />
                {grid.cols.map((c) => (
                  <th
                    key={c}
                    scope="col"
                    className="px-1 text-xs font-normal whitespace-nowrap text-ink-faint"
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((r, ri) => (
                <tr key={r}>
                  <th
                    scope="row"
                    className="pr-1 text-left text-xs font-normal whitespace-nowrap text-ink-faint"
                  >
                    {r}
                  </th>
                  {grid.cells[ri].map((cell, ci) => (
                    <td key={grid.cols[ci]} className="align-top">
                      {cell ? (
                        <CellButton
                          cell={cell}
                          current={cell.line === at}
                          onPlay={onPlay}
                          fill
                        />
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CellButton({
  cell,
  current,
  onPlay,
  fill,
}: {
  cell: GridCell;
  current: boolean;
  onPlay: (line: number) => void;
  fill?: boolean;
}) {
  return (
    <button
      type="button"
      data-grid-line={cell.line}
      aria-current={current ? "true" : undefined}
      onClick={() => onPlay(cell.line)}
      title={cell.ko ? `${cell.ko} · 누르면 소리` : "누르면 소리"}
      className={cn(
        "block rounded-xl px-1 py-1.5 text-center transition-colors",
        fill ? "h-full w-full min-w-[3rem]" : "min-w-[3.5rem] px-1.5",
        current
          ? "bg-accent text-white"
          : "bg-bg-sunken hover:bg-accent-soft active:bg-accent-soft",
      )}
    >
      <span
        lang="ja"
        className={cn(
          "block font-ja-serif leading-tight whitespace-nowrap",
          fill ? "text-base" : "text-lg",
        )}
      >
        {cell.ja}
      </span>
      {/* 두 소리를 이어 읽은 칸(よん・し)은 소리마다 한 줄로 쌓고, 긴 읽기는 칸 안에서 줄을 바꿔 표가 넓어지지 않게 */}
      {cell.reading?.split("・").map((r) => (
        <span
          key={r}
          lang="ja"
          className={cn(
            "block text-[11px] leading-tight",
            fill ? "break-all" : "whitespace-nowrap",
            current ? "text-white/90" : "text-ink-soft",
          )}
        >
          {r}
        </span>
      ))}
    </button>
  );
}
