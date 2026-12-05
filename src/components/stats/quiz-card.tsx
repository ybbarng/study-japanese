import type { AnswerTotals, WeakSpot } from "@/lib/stats/answers";
import { EmptyNote } from "./card";

/** 정답률 한 줄과 약한 묶음 목록 */
export function QuizSummary({
  totals,
  weak,
  name,
  emptyText,
  weakTitle,
}: {
  totals: AnswerTotals;
  weak: WeakSpot[];
  name: string;
  emptyText: string;
  weakTitle: string;
}) {
  return (
    <div>
      {totals.answers === 0 ? (
        <EmptyNote>{emptyText}</EmptyNote>
      ) : (
        <p className="text-sm">
          <b className="text-lg tabular-nums" data-stat={`${name}-percent`}>
            {totals.percent}%
          </b>{" "}
          <span className="text-ink-soft">
            맞힘 ({totals.answers}문제 중 {totals.correct})
          </span>
        </p>
      )}
      {weak.length > 0 ? (
        <>
          <h3 className="mt-4 text-sm font-medium text-ink-soft">
            {weakTitle}
          </h3>
          <ul className="mt-2 space-y-1.5">
            {weak.map((w) => (
              <li
                key={w.key}
                className="rounded-xl bg-bg-sunken/60 px-3 py-2 text-sm"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">{w.label}</span>
                  <span className="shrink-0 text-xs text-ink-faint tabular-nums">
                    {w.correct}/{w.answers} · {w.percent}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                  <span
                    className="block h-full rounded-full bg-good/70"
                    style={{ width: `${w.percent}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}
