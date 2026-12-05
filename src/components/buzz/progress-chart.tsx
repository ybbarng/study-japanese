import type { BuzzChart, ChartPoint } from "@/lib/buzz/quarter";
import { kstDate } from "@/lib/today/kst";

// 분기 진행 그림: 가로 날짜, 세로 끝낸 수. 점선 = 기대 일정, 실선 = 실제로 끝낸 누적.
// 선은 SVG(가로세로 늘림, 굵기는 그대로), 글자·점은 HTML로 겹쳐 폰·PC 어디서나 같은 크기로 읽힌다.

const W = 1000;
const H = 1000;

export function ProgressChart({
  chart,
  unit,
}: {
  chart: BuzzChart;
  unit: string;
}) {
  const span = chart.endMs - chart.fromMs;
  const xPct = (t: number) => ((t - chart.fromMs) / span) * 100;
  const yPct = (n: number) => 100 - (n / chart.total) * 100;
  const path = (pts: ChartPoint[]) =>
    pts
      .map(
        (p, i) =>
          `${i === 0 ? "M" : "L"}${(xPct(p.t) * W) / 100},${(yPct(p.n) * H) / 100}`,
      )
      .join(" ");
  const months = [chart.startMs, ...chart.boundaries];
  const monthLabel = (i: number) => {
    const from = months[i];
    const to = months[i + 1] ?? chart.endMs;
    return {
      left: (xPct(from) + xPct(to)) / 2,
      text: `${kstDate(from).month}월`,
    };
  };
  const actualNow = chart.actual.at(-1)?.n ?? 0;
  const lead = chart.fromMs < chart.startMs;

  return (
    <figure
      aria-label="분기 진행 그림"
      className="rounded-2xl bg-bg-raised p-4 lg:p-5"
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-sm font-medium">분기 진행</span>
        <span className="flex gap-3 text-xs text-ink-faint">
          <span className="flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block w-5 border-t-2 border-dashed border-ink-faint"
            />
            기대 일정
          </span>
          <span className="flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block w-5 border-t-[3px] border-good"
            />
            끝낸 {unit}
          </span>
        </span>
      </figcaption>

      <div className="mt-3 flex gap-2">
        {/* 세로축 눈금 */}
        <div className="relative w-6 shrink-0 text-right text-[0.65rem] text-ink-faint tabular-nums">
          <span
            className="absolute right-0 -translate-y-1/2"
            style={{ top: "0%" }}
          >
            {chart.total}
          </span>
          <span
            className="absolute right-0 -translate-y-1/2"
            style={{ top: "50%" }}
          >
            {Math.round(chart.total / 2)}
          </span>
          <span
            className="absolute right-0 -translate-y-1/2"
            style={{ top: "100%" }}
          >
            0
          </span>
        </div>

        <div className="relative h-48 min-w-0 flex-1 lg:h-72">
          {lead ? (
            <div
              className="absolute inset-y-0 left-0 rounded-l bg-bg-sunken/40"
              style={{ width: `${xPct(chart.startMs)}%` }}
            >
              {/* 분기 전에는 오늘 선이 이 구간을 지나므로 글자를 선 위에 바탕과 함께 둔다 */}
              <span className="absolute top-1 left-1 z-10 rounded bg-bg-raised px-0.5 text-[0.65rem] text-ink-faint">
                미리
              </span>
            </div>
          ) : null}
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            aria-hidden
          >
            <line
              x1={0}
              x2={W}
              y1={H}
              y2={H}
              className="stroke-line"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
            {months.map((t) => (
              <line
                key={t}
                x1={(xPct(t) * W) / 100}
                x2={(xPct(t) * W) / 100}
                y1={0}
                y2={H}
                className="stroke-line"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path
              d={path(chart.expected)}
              fill="none"
              className="stroke-ink-faint"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={path(chart.actual)}
              fill="none"
              className="stroke-good"
              strokeWidth={3}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {chart.nowMs !== null ? (
              <line
                x1={(xPct(chart.nowMs) * W) / 100}
                x2={(xPct(chart.nowMs) * W) / 100}
                y1={0}
                y2={H}
                className="stroke-accent"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>

          {/* 달 목표점 */}
          {chart.goals.map((g) => (
            <span
              key={g.month}
              data-goal={g.n}
              className="absolute flex -translate-x-full -translate-y-1/2 items-center gap-1 pr-0.5 text-[0.65rem] text-ink-soft"
              style={{ left: `${xPct(g.t)}%`, top: `${yPct(g.n)}%` }}
            >
              {g.n}
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-full border-2 border-ink-soft bg-bg-raised"
              />
            </span>
          ))}

          {chart.nowMs !== null ? (
            <span
              className="absolute -translate-x-1/2 -translate-y-full rounded bg-accent px-1 text-[0.65rem] text-white"
              style={{
                left: `${Math.min(Math.max(xPct(chart.nowMs), 6), 94)}%`,
                top: `${Math.max(yPct(actualNow) - 4, 8)}%`,
              }}
            >
              오늘 {actualNow}
            </span>
          ) : null}
        </div>
      </div>

      {/* 가로축: 달 이름 */}
      <div className="relative mt-1 ml-8 h-4 text-[0.7rem] text-ink-faint">
        {months.map((_, i) => {
          const m = monthLabel(i);
          return (
            <span
              key={m.text}
              className="absolute -translate-x-1/2"
              style={{ left: `${m.left}%` }}
            >
              {m.text}
            </span>
          );
        })}
      </div>
    </figure>
  );
}
