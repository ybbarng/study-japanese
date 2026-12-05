import type { AnswerWeek } from "@/lib/stats/answers";
import { weekLabel } from "@/lib/stats/format";

/**
 * 주별 정답률(막대)과 응답 속도 가운뎃값(점·선, 초). 답이 없는 주는 막대 없이 둔다.
 * 막대 위에 비율을 적어 색만으로 읽지 않게 한다
 */
export function AnswerTrend({ weeks }: { weeks: AnswerWeek[] }) {
  const W = 360;
  const H = 140;
  const pad = { l: 4, r: 4, t: 16, b: 18 };
  const slot = (W - pad.l - pad.r) / weeks.length;
  const barW = Math.min(20, slot * 0.6);
  const y = (pct: number) => pad.t + ((100 - pct) / 100) * (H - pad.t - pad.b);
  const secs = weeks.flatMap((w) =>
    w.medianSec === null ? [] : [w.medianSec],
  );
  const maxSec = Math.max(...secs, 1);
  const ySec = (s: number) => pad.t + (1 - s / maxSec) * (H - pad.t - pad.b);
  const cx = (i: number) => pad.l + slot * i + slot / 2;
  const pts = weeks.flatMap((w, i) =>
    w.medianSec === null ? [] : [[cx(i), ySec(w.medianSec)] as const],
  );
  const lastWith = [...weeks].reverse().find((w) => w.percent !== null);
  const lastIndex = weeks.findLastIndex((w) => w.medianSec !== null);
  const lastMedian = lastIndex >= 0 ? weeks[lastIndex].medianSec : null;
  const lastSec =
    lastMedian === null
      ? null
      : { x: cx(lastIndex), y: ySec(lastMedian), sec: lastMedian };
  return (
    <figure className="space-y-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={
          lastWith
            ? `주별 정답률과 응답 속도. 마지막으로 푼 주 ${lastWith.percent}%, 가운데 ${lastWith.medianSec ?? "-"}초`
            : "주별 정답률과 응답 속도"
        }
        className="w-full"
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
        {weeks.map((w, i) => (
          <g key={w.week}>
            {w.percent !== null ? (
              <>
                <rect
                  x={cx(i) - barW / 2}
                  y={y(w.percent)}
                  width={barW}
                  height={y(0) - y(w.percent)}
                  rx={3}
                  className="fill-good/60"
                />
                <text
                  x={cx(i)}
                  y={y(w.percent) - 3}
                  textAnchor="middle"
                  fontSize={8}
                  className="fill-ink-soft"
                >
                  {w.percent}
                </text>
              </>
            ) : null}
            {i % 2 === (weeks.length - 1) % 2 ? (
              <text
                x={cx(i)}
                y={H - 5}
                textAnchor="middle"
                fontSize={8}
                className="fill-ink-faint"
              >
                {weekLabel(w.week)}
              </text>
            ) : null}
          </g>
        ))}
        {pts.length > 1 ? (
          <path
            d={pts.map(([x, yy], i) => `${i ? "L" : "M"}${x},${yy}`).join(" ")}
            fill="none"
            className="stroke-warn"
            strokeWidth={1.5}
          />
        ) : null}
        {pts.map(([x, yy]) => (
          <circle key={x} cx={x} cy={yy} r={2.5} className="fill-warn" />
        ))}
        {/* 마지막 점에 초를 적는다(점만으로는 몇 초인지 읽지 못한다) */}
        {lastSec ? (
          <text
            x={lastSec.x - 5}
            y={lastSec.y + 3}
            textAnchor="end"
            fontSize={8}
            className="fill-warn"
          >
            {lastSec.sec}초
          </text>
        ) : null}
      </svg>
      <figcaption className="text-xs text-ink-faint">
        <span className="text-good">막대</span> 맞힌 %,{" "}
        <span className="text-warn">점</span> 한 문제에 걸린 초(가운뎃값,
        낮을수록 빠름)
      </figcaption>
    </figure>
  );
}
