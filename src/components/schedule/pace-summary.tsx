import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Standing } from "@/lib/today/pace";
import { standingTone, TONE_CLASS } from "@/lib/today/pace-text";

/** 기대 일정 요약 칸: 앞섬·늦음 한마디와 짧은 줄들. side는 PC에서 오른쪽에 두는 것(달별 막대 등) */
export function PaceSummaryCard({
  label,
  standing,
  headline,
  lines,
  side,
  className,
}: {
  label: string;
  standing: Standing;
  headline: string;
  lines: string[];
  side?: ReactNode;
  className?: string;
}) {
  // 일정대로·시작 전은 본문 글자색으로(약한 색은 요약 한마디에 너무 흐리다)
  const tone = standingTone(standing);
  return (
    <section
      aria-label={label}
      className={cn(
        "rounded-2xl bg-bg-raised p-4 lg:flex lg:items-start lg:gap-8 lg:p-5",
        className,
      )}
    >
      <div className="min-w-0 lg:flex-1">
        <p className="text-xs text-ink-faint">{label}</p>
        <p
          data-standing={standing.kind}
          className={cn(
            "mt-1 text-lg font-bold",
            tone === "faint" ? "text-ink" : TONE_CLASS[tone],
          )}
        >
          {headline}
        </p>
        {lines.length > 0 ? (
          <ul className="mt-1 space-y-0.5 text-sm text-ink-soft">
            {lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {side ? <div className="mt-3 lg:mt-0 lg:w-96">{side}</div> : null}
    </section>
  );
}

/** 달마다 범위와 끝낸 수를 막대로(글자로도 n/m) */
export function MonthBars({
  months,
  unit,
  current,
}: {
  months: { month: number; from: number; to: number; done: number }[];
  unit: string;
  /** 이번 달(강조) */
  current: number | null;
}) {
  return (
    <ol className="grid grid-cols-3 gap-2">
      {months.map((m) => {
        const total = m.to - m.from + 1;
        return (
          <li
            key={m.month}
            className={cn(
              "rounded-xl bg-bg p-2 text-xs",
              current === m.month && "ring-1 ring-accent",
            )}
          >
            <span className="block text-ink-soft">
              {m.month}월 {m.from}~{m.to}
              {unit}
            </span>
            <span
              className="mt-1 block h-1.5 overflow-hidden rounded-full bg-bg-sunken"
              aria-hidden
            >
              <span
                className="block h-full rounded-full bg-accent"
                style={{ width: `${Math.round((m.done / total) * 100)}%` }}
              />
            </span>
            <span className="mt-1 block text-ink-faint">
              {m.done} / {total}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
