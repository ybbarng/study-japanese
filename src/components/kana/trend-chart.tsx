"use client";

import type { WeekPoint } from "@/lib/kana/weekly";

/**
 * 주간 점검 점수 흐름: 주마다 맞힌 비율(막대)과 한 문제 평균 초(점선). 오래된 주가 왼쪽.
 * 점이 하나뿐이어도 그린다. 막대 위에 비율을 적어 색만으로 읽지 않게 한다.
 */
export function TrendChart({ points }: { points: WeekPoint[] }) {
  if (points.length === 0)
    return (
      <p className="text-sm text-ink-faint">
        아직 점검 기록이 없어요. 한 주에 한 번 점검하면 여기에 흐름이 쌓여요.
      </p>
    );
  const W = 320;
  const H = 140;
  const pad = { l: 8, r: 8, t: 18, b: 22 };
  const slot = (W - pad.l - pad.r) / Math.max(points.length, 4);
  const barW = Math.min(28, slot * 0.6);
  const y = (pct: number) => pad.t + ((100 - pct) / 100) * (H - pad.t - pad.b);
  const maxSec = Math.max(...points.map((p) => p.secPerItem), 1);
  const ySec = (s: number) => pad.t + (1 - s / maxSec) * (H - pad.t - pad.b);
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  const line = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${cx(i)},${ySec(p.secPerItem)}`)
    .join(" ");
  const last = points.at(-1) as WeekPoint;

  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`주별 점검 점수. 마지막 주 ${last.percent}%, 한 문제 평균 ${last.secPerItem}초`}
        className="w-full"
        data-trend-weeks={points.length}
      >
        {[50, 100].map((g) => (
          <line
            key={g}
            x1={pad.l}
            x2={W - pad.r}
            y1={y(g)}
            y2={y(g)}
            className="stroke-line"
            strokeDasharray="2 3"
          />
        ))}
        {points.map((p, i) => (
          <g key={p.week}>
            <rect
              x={cx(i) - barW / 2}
              y={y(p.percent)}
              width={barW}
              height={y(0) - y(p.percent)}
              rx={4}
              className="fill-accent/70"
            />
            <text
              x={cx(i)}
              y={y(p.percent) - 4}
              textAnchor="middle"
              className="fill-ink text-[10px]"
            >
              {p.percent}%
            </text>
            <text
              x={cx(i)}
              y={H - 6}
              textAnchor="middle"
              className="fill-ink-faint text-[9px]"
            >
              {p.week.slice(5).replace("-", "/")}
            </text>
          </g>
        ))}
        <path
          d={line}
          fill="none"
          className="stroke-ink-soft"
          strokeWidth={1.5}
          strokeDasharray="4 3"
        />
        {points.map((p, i) => (
          <circle
            key={p.week}
            cx={cx(i)}
            cy={ySec(p.secPerItem)}
            r={2.5}
            className="fill-ink-soft"
          />
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 text-xs text-ink-soft">
        <span>
          <span className="inline-block h-2 w-3 rounded-sm bg-accent/70" /> 맞힌
          비율
        </span>
        <span>┄ 한 문제 평균 초(낮을수록 빠름)</span>
      </figcaption>
    </figure>
  );
}
