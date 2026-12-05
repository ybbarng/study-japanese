import Link from "next/link";
import {
  BUZZ_TONE_CLASS,
  deadlineDay,
  paceText,
  statusText,
} from "@/lib/buzz/goal-text";
import type { BuzzMonth } from "@/lib/buzz/quarter";
import { cn } from "@/lib/cn";

/**
 * 고른 달의 마감 목표 두 줄: `1/31까지 18강 중 2강 · 마감까지 17일`(마감 지나면 달성·미달),
 * 아래에 사각형 범위·속도(앞서면 여유, 뒤지면 마감까지 하루 몫)·앞 달에 남은 것
 */
export function MonthLine({
  month,
  unit,
  monthHref,
}: {
  month: BuzzMonth;
  unit: string;
  monthHref: (month: number) => string;
}) {
  const { goal } = month;
  const status = statusText(goal.status, unit);
  const pace =
    goal.status.kind === "open" ? paceText(goal.status.pace, unit) : null;
  return (
    <div data-month-line>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm">
          {deadlineDay(goal.deadlineMs)}까지 {goal.total}
          {unit} 중{" "}
          <span data-month-done className="text-lg font-bold tabular-nums">
            {goal.done}
          </span>
          {unit}
        </p>
        <p
          data-goal-status={goal.status.kind}
          className={cn(
            "shrink-0 text-sm font-medium",
            BUZZ_TONE_CLASS[status.tone],
          )}
        >
          {status.text}
        </p>
      </div>
      <p
        data-month-sub
        className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink-faint"
      >
        <span>
          {month.month}월 범위 {month.from}~{month.to}
          {unit} {month.done}/{month.total}
        </span>
        {pace ? (
          <span data-pace-text className={BUZZ_TONE_CLASS[pace.tone]}>
            · {pace.text}
          </span>
        ) : null}
        {month.carry ? (
          <Link
            href={monthHref(month.carry.month)}
            data-carry={month.carry.count}
            className="text-ink-soft underline underline-offset-2"
          >
            · 앞 달 남은 {unit} {month.carry.count}개
          </Link>
        ) : null}
      </p>
    </div>
  );
}
