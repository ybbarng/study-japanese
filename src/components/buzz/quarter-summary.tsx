import Link from "next/link";
import {
  BUZZ_TONE_CLASS,
  deadlineDay,
  paceText,
  statusText,
} from "@/lib/buzz/goal-text";
import type { BuzzQuarter } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";

/** 분기 전체 요약: 달마다 누적 마감 목표·목표에 든 수·막대·마감 상태와 속도. 누르면 그 달을 고른다 */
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
          const { goal } = m;
          const pct = Math.round((goal.done / goal.total) * 100);
          const status = statusText(goal.status, def.unit);
          const pace =
            goal.status.kind === "open"
              ? paceText(goal.status.pace, def.unit)
              : null;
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
                      {deadlineDay(goal.deadlineMs)}까지 1~{goal.to}
                      {def.unit}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {goal.status.kind === "achieved" ? (
                      <span aria-hidden className="mr-1 text-good">
                        ✓
                      </span>
                    ) : null}
                    {goal.done}/{goal.total}
                  </span>
                </span>
                <span
                  aria-hidden
                  className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-bg-sunken"
                >
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      goal.status.kind === "missed" ? "bg-bad" : "bg-good",
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="mt-1 flex flex-wrap gap-x-2 text-xs">
                  <span className={BUZZ_TONE_CLASS[status.tone]}>
                    {status.text}
                  </span>
                  {pace ? (
                    <span className={BUZZ_TONE_CLASS[pace.tone]}>
                      · {pace.text}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
