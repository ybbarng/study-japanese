import Link from "next/link";
import type { BuzzQuarter } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";
import { standingTone, TONE_CLASS } from "@/lib/today/pace-text";

/** 분기 전체 요약: 달마다 범위·끝낸 수·막대·판정. 누르면 그 달을 고른다 */
export function QuarterSummary({
  quarter,
  selected,
  monthHref,
}: {
  quarter: BuzzQuarter;
  selected: number;
  monthHref: (month: number) => string;
}) {
  const { def } = quarter;
  return (
    <section
      aria-label="분기 전체 요약"
      className="rounded-2xl bg-bg-raised p-4 lg:p-5"
    >
      <h2 className="text-sm font-medium">
        분기 전체
        <span className="ml-2 text-ink-faint">
          끝낸 {quarter.done}/{quarter.total}
          {def.unit}
        </span>
      </h2>
      <ol className="mt-2 space-y-2">
        {quarter.months.map((m) => {
          const pct = Math.round((m.done / m.total) * 100);
          const tone = standingTone(m.summary.standing);
          return (
            <li key={m.month}>
              <Link
                href={monthHref(m.month)}
                data-month-summary={m.month}
                className={cn(
                  "block rounded-xl bg-bg p-3 text-sm",
                  m.month === selected && "ring-1 ring-accent",
                )}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span>
                    {m.month}월{" "}
                    <span className="text-ink-soft">
                      {m.from}~{m.to}
                      {def.unit}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {m.done === m.total ? (
                      <span aria-hidden className="mr-1 text-good">
                        ✓
                      </span>
                    ) : null}
                    {m.done}/{m.total}
                  </span>
                </span>
                <span
                  aria-hidden
                  className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-bg-sunken"
                >
                  <span
                    className="block h-full rounded-full bg-good"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span
                  className={cn(
                    "mt-1 block text-xs",
                    tone === "faint" ? "text-ink-faint" : TONE_CLASS[tone],
                  )}
                >
                  {m.headline}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
