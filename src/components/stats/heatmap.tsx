import type { HeatCell } from "@/lib/stats/calendar";
import { formatDuration } from "@/lib/stats/format";

const CELL = 12;
const GAP = 3;
const LEFT = 18;
const TOP = 14;
const LEVEL_FILL = [
  "#262d45",
  "#e8553e44",
  "#e8553e80",
  "#e8553ebb",
  "#e8553e",
];
const WEEKDAY = ["월", "", "수", "", "금", "", ""];

/** 공부한 날 달력 한 장(주마다 세로 한 줄, 위에서 월~일) */
function HeatGrid({ weeks, label }: { weeks: HeatCell[][]; label: string }) {
  const W = LEFT + weeks.length * (CELL + GAP);
  const H = TOP + 7 * (CELL + GAP);
  const studied = weeks.flat().filter((c) => c.level > 0).length;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${label}. 공부한 날 ${studied}일`}
      className="w-full"
      data-heat-weeks={weeks.length}
    >
      {WEEKDAY.map((d, i) =>
        d ? (
          <text
            key={d}
            x={0}
            y={TOP + i * (CELL + GAP) + CELL - 2}
            className="fill-ink-faint"
            fontSize={9}
          >
            {d}
          </text>
        ) : null,
      )}
      {weeks.map((col, w) => {
        const month = Number(col[0].day.slice(5, 7));
        const prev = w > 0 ? Number(weeks[w - 1][0].day.slice(5, 7)) : null;
        const x = LEFT + w * (CELL + GAP);
        return (
          <g key={col[0].day}>
            {prev !== month && w < weeks.length - 1 ? (
              <text x={x} y={10} className="fill-ink-faint" fontSize={9}>
                {month}월
              </text>
            ) : null}
            {col.map((c, d) =>
              c.future ? null : (
                <rect
                  key={c.day}
                  x={x}
                  y={TOP + d * (CELL + GAP)}
                  width={CELL}
                  height={CELL}
                  rx={2.5}
                  fill={LEVEL_FILL[c.level]}
                  data-day={c.day}
                  data-level={c.level}
                >
                  <title>{`${c.day} ${formatDuration(c.ms)}`}</title>
                </rect>
              ),
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** 폰은 끝 26주, PC는 받은 주 전체(1년) */
export function Heatmap({ weeks }: { weeks: HeatCell[][] }) {
  return (
    <figure className="space-y-2">
      <div className="lg:hidden">
        <HeatGrid weeks={weeks.slice(-26)} label="최근 26주 공부한 날" />
      </div>
      <div className="hidden lg:block">
        <HeatGrid weeks={weeks} label={`최근 ${weeks.length}주 공부한 날`} />
      </div>
      <figcaption className="flex items-center justify-end gap-1 text-xs text-ink-faint">
        적게
        {LEVEL_FILL.map((f) => (
          <span
            key={f}
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: f }}
          />
        ))}
        많이 <span className="ml-2">(1분·10분·30분·1시간)</span>
      </figcaption>
    </figure>
  );
}
