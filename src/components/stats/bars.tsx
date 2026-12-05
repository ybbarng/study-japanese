import type { WeekStack } from "@/lib/stats/calendar";
import { formatDuration, weekLabel } from "@/lib/stats/format";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/stats/time";
import { CATEGORY_COLOR, Legend } from "./card";

/** 주별 공부 시간: 갈래별로 쌓은 막대(오래된 주가 왼쪽) */
export function WeekStackChart({ weeks }: { weeks: WeekStack[] }) {
  const W = 360;
  const H = 150;
  const pad = { l: 4, r: 4, t: 16, b: 18 };
  const max = Math.max(...weeks.map((w) => w.total), 60_000);
  const slot = (W - pad.l - pad.r) / weeks.length;
  const barW = Math.min(22, slot * 0.66);
  const h = (ms: number) => (ms / max) * (H - pad.t - pad.b);
  const used = CATEGORIES.filter((c) => weeks.some((w) => w.byCat[c] > 0));
  const last = weeks.at(-1);
  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`주별 공부 시간. 이번 주 ${formatDuration(last?.total ?? 0)}`}
        className="w-full"
      >
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={H - pad.b}
          y2={H - pad.b}
          className="stroke-line"
        />
        {weeks.map((w, i) => {
          const x = pad.l + i * slot + (slot - barW) / 2;
          let y = H - pad.b;
          return (
            <g key={w.week} data-week={w.week} data-week-ms={w.total}>
              <title>{`${weekLabel(w.week)} 주 ${formatDuration(w.total)}`}</title>
              {CATEGORIES.map((c) => {
                const bh = h(w.byCat[c]);
                if (bh <= 0) return null;
                y -= bh;
                return (
                  <rect
                    key={c}
                    x={x}
                    y={y}
                    width={barW}
                    height={bh}
                    fill={CATEGORY_COLOR[c]}
                  />
                );
              })}
              {w.total >= 60_000 ? (
                <text
                  x={x + barW / 2}
                  y={y - 3}
                  textAnchor="middle"
                  fontSize={8}
                  className="fill-ink-soft"
                >
                  {Math.round(w.total / 60_000)}
                </text>
              ) : null}
              {i % 2 === (weeks.length - 1) % 2 ? (
                <text
                  x={x + barW / 2}
                  y={H - 5}
                  textAnchor="middle"
                  fontSize={8}
                  className="fill-ink-faint"
                >
                  {weekLabel(w.week)}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <Legend
          items={used.map((c) => ({
            label: CATEGORY_LABEL[c],
            color: CATEGORY_COLOR[c],
          }))}
        />
        <span className="text-xs text-ink-faint">막대 위 숫자는 분</span>
      </figcaption>
    </figure>
  );
}

/** 작은 세로 막대(시간대·요일). 가장 큰 칸을 진하게 */
export function DistributionBars({
  values,
  labels,
  label,
  highlight,
}: {
  values: number[];
  /** 칸 아래 글자(빈 글자면 비운다) */
  labels: string[];
  label: string;
  /** 연하게 띠를 깔 칸(출퇴근 시간대 등) */
  highlight?: (i: number) => boolean;
}) {
  const W = 360;
  const H = 120;
  const pad = { l: 2, r: 2, t: 8, b: 16 };
  const max = Math.max(...values, 1);
  const slot = (W - pad.l - pad.r) / values.length;
  const barW = Math.max(4, slot * 0.7);
  const top = values.indexOf(Math.max(...values));
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className="w-full"
    >
      {values.map((v, i) => {
        const x = pad.l + i * slot;
        const bh = (v / max) * (H - pad.t - pad.b);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: 칸 차례가 곧 시각·요일이다
          <g key={i}>
            {highlight?.(i) ? (
              <rect
                x={x}
                y={pad.t}
                width={slot}
                height={H - pad.t - pad.b}
                className="fill-ink-faint/10"
              />
            ) : null}
            <title>{`${labels[i] || i} ${formatDuration(v)}`}</title>
            <rect
              x={x + (slot - barW) / 2}
              y={H - pad.b - bh}
              width={barW}
              height={Math.max(bh, v > 0 ? 1 : 0)}
              rx={2}
              className={i === top && v > 0 ? "fill-accent" : "fill-accent/45"}
            />
            {labels[i] ? (
              <text
                x={x + slot / 2}
                y={H - 4}
                textAnchor="middle"
                fontSize={9}
                className="fill-ink-faint"
              >
                {labels[i]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
