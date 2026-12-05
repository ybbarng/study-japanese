import { formatDuration } from "@/lib/stats/format";
import type { StepTotal } from "@/lib/stats/steps";

/** 단계마다 머문 시간 가로 막대 */
export function StepList({
  steps,
  labels,
  name,
}: {
  steps: StepTotal[];
  labels: Record<string, string>;
  name: string;
}) {
  const max = Math.max(...steps.map((s) => s.ms), 1);
  return (
    <ul className="space-y-1.5" data-step-list={name}>
      {steps.map((s) => (
        <li
          key={s.step}
          className="text-sm"
          data-step={s.step}
          data-step-ms={s.ms}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span>{labels[s.step] ?? s.step}</span>
            <span className="text-xs text-ink-faint tabular-nums">
              {formatDuration(s.ms)} · {s.units}개
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-warn/70"
              style={{ width: `${(s.ms / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
