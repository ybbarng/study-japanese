import Link from "next/link";
import type { BuzzMonth } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";

/** 달 고르기 세 칸: 달마다 누적 목표(`~38강`)와 목표에 든 수. 달성 ✓, 마감 지난 미달은 실패 색 */
export function MonthPicker({
  months,
  selected,
  unit,
  monthHref,
}: {
  months: BuzzMonth[];
  selected: number;
  unit: string;
  monthHref: (month: number) => string;
}) {
  return (
    <nav aria-label="달 고르기" className="grid grid-cols-3 gap-1.5">
      {months.map((m) => {
        const s = m.goal.status.kind;
        return (
          <Link
            key={m.month}
            href={monthHref(m.month)}
            aria-current={m.month === selected ? "page" : undefined}
            data-month={m.month}
            data-goal-status={s}
            className={cn(
              "rounded-xl px-1 py-1.5 text-center text-sm whitespace-nowrap",
              m.month === selected
                ? "bg-bg-raised font-medium text-ink ring-1 ring-accent"
                : "bg-bg-raised/50 text-ink-soft",
            )}
          >
            {m.month}월
            <span className="ml-1 text-xs text-ink-faint tabular-nums">
              ~{m.goal.to}
              {unit}{" "}
              {s === "achieved" ? (
                <span className="text-good">✓</span>
              ) : (
                <span className={cn(s === "missed" && "text-bad")}>
                  {m.goal.done}/{m.goal.total}
                </span>
              )}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
