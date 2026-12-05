import Link from "next/link";
import type { BuzzUnit } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";
import { paceBadge, shortDate } from "@/lib/today/pace-text";

/** 칸 하나의 상태: 끝냄·지연(기대 날짜 지남)·오늘(기대 날짜가 오늘)·아직 */
export type SquareState = "done" | "late" | "today" | "upcoming";

export function squareState(u: BuzzUnit): SquareState {
  if (u.doneAt !== null) return "done";
  if (u.pace.kind === "late") return "late";
  if (u.pace.kind === "today") return "today";
  return "upcoming";
}

const STATE_CLASS: Record<SquareState, string> = {
  done: "bg-good text-bg font-bold",
  late: "bg-warn/25 text-warn ring-1 ring-warn/60",
  today: "bg-bg-raised text-ink",
  upcoming: "bg-bg-raised/60 text-ink-faint",
};

/** 고른 달의 강·과를 사각형으로: 한 칸 = 한 강·과, 칸 안에 번호, 누르면 그 강·과 화면 */
export function UnitSquares({
  units,
  unit,
  hrefOf,
  titles,
}: {
  units: BuzzUnit[];
  unit: string;
  hrefOf: (no: number) => string;
  titles: ReadonlyMap<number, string>;
}) {
  return (
    <ol
      aria-label={`${unit}마다 진행`}
      className="grid grid-cols-6 gap-1.5 sm:grid-cols-7"
    >
      {units.map((u) => {
        const state = squareState(u);
        const badge = paceBadge(u.pace);
        const label = [
          `${u.no}${unit}`,
          titles.get(u.no),
          state === "done" ? "끝냄" : `기대 ${shortDate(u.plannedMs)}`,
          badge?.text,
          u.next ? "들을 차례" : undefined,
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={u.no}>
            <Link
              href={hrefOf(u.no)}
              aria-label={label}
              title={label}
              data-unit={u.no}
              data-state={state}
              data-next={u.next ? "1" : undefined}
              className={cn(
                "grid aspect-square place-items-center rounded-lg text-sm tabular-nums active:scale-95 lg:hover:brightness-125",
                STATE_CLASS[state],
                u.next && "ring-2 ring-accent",
              )}
            >
              {state === "done" ? (
                <span className="leading-none">
                  {u.no}
                  <span aria-hidden className="block text-[0.6rem]">
                    ✓
                  </span>
                </span>
              ) : (
                u.no
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

/** 사각형 아래 색 풀이(색만으로 알리지 않게) */
export function SquareLegend() {
  const item = (cls: string, text: string) => (
    <li className="flex items-center gap-1">
      <span aria-hidden className={cn("inline-block h-3 w-3 rounded", cls)} />
      {text}
    </li>
  );
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-faint">
      {item("bg-good", "끝냄")}
      {item("bg-warn/25 ring-1 ring-warn/60", "지연")}
      {item("bg-bg-raised ring-2 ring-accent", "들을 차례")}
      {/* 기대 날짜가 오늘인 칸은 '아직'보다 밝다. 풀이에 없으면 무슨 색인지 알 수 없다 */}
      {item("bg-bg-raised", "오늘")}
      {item("bg-bg-raised/60", "아직")}
    </ul>
  );
}
