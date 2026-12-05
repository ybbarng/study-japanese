import Link from "next/link";
import type { SquareState } from "@/lib/buzz/goal";
import type { BuzzUnit } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/today/pace-text";

// 칸 색은 셋만 뚜렷하게: 끝냄(녹색), 마감 지남(실패 색), 나머지는 옅게. 기대 날짜가 지났지만 마감 전인 칸은
// 실패가 아니므로 아주 옅은 노랑으로만 알린다.
const STATE_CLASS: Record<SquareState, string> = {
  done: "bg-good text-bg font-bold",
  missed: "bg-bad/25 text-bad ring-1 ring-bad/60",
  behind: "bg-warn/10 text-ink-soft",
  upcoming: "bg-bg-raised/60 text-ink-faint",
};

const STATE_TEXT: Record<SquareState, string> = {
  done: "끝냄",
  missed: "마감 지남",
  behind: "속도보다 늦음",
  upcoming: "아직",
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
        const label = [
          `${u.no}${unit}`,
          titles.get(u.no),
          STATE_TEXT[u.state],
          u.state === "done" ? undefined : `기대 ${shortDate(u.plannedMs)}`,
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
              data-state={u.state}
              data-next={u.next ? "1" : undefined}
              className={cn(
                "grid aspect-square place-items-center rounded-lg text-sm tabular-nums active:scale-95 lg:hover:brightness-125",
                STATE_CLASS[u.state],
                u.next && "ring-2 ring-accent",
              )}
            >
              {u.state === "done" ? (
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

/** 사각형 아래 색 풀이(색만으로 알리지 않게). 칸 색과 같은 클래스를 쓴다 */
export function SquareLegend() {
  const item = (cls: string, text: string) => (
    <li className="flex items-center gap-1">
      <span aria-hidden className={cn("inline-block h-3 w-3 rounded", cls)} />
      {text}
    </li>
  );
  return (
    <ul
      data-legend
      className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-faint"
    >
      {item(STATE_CLASS.done, STATE_TEXT.done)}
      {item(STATE_CLASS.missed, STATE_TEXT.missed)}
      {item(STATE_CLASS.behind, STATE_TEXT.behind)}
      {item("bg-bg-raised ring-2 ring-accent", "들을 차례")}
      {item(STATE_CLASS.upcoming, STATE_TEXT.upcoming)}
    </ul>
  );
}
