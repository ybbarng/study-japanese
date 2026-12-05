import { TrendChart } from "@/components/kana/trend-chart";
import type { StatsData } from "@/lib/stats/server-data";
import { KANA_STEP_LABEL } from "@/lib/stats/steps";
import { AnswerTrend } from "./answer-trend";
import { EmptyNote, StatCard } from "./card";
import { StepList } from "./step-list";

const MASTERY = [
  { key: "solid", label: "단단함", color: "#7fc8a9" },
  { key: "familiar", label: "익숙함", color: "#e9b44c" },
  { key: "learning", label: "익히는 중", color: "#e8553e" },
  { key: "none", label: "아직", color: "#262d45" },
] as const;

/** 가나: 익힌 글자·자주 틀린 글자·헷갈린 짝·정답률과 속도·주간 점검 */
export function KanaCard({ kana }: { kana: StatsData["kana"] }) {
  const learned = kana.total - kana.mastery.none;
  const hasAnswers = kana.answerWeeks.some((w) => w.answers > 0);
  return (
    <StatCard
      id="kana"
      title="가나"
      sub={
        <>
          25일 과정 레슨{" "}
          <span data-stat="kana-lessons">{kana.lessonsDone}</span>개 끝냄 · 푼
          문제 <span data-stat="kana-answers">{kana.answers.answers}</span>개
          {kana.accuracy !== null ? ` · 지금까지 정답률 ${kana.accuracy}%` : ""}
        </>
      }
      className="lg:col-span-2"
    >
      <div className="lg:grid lg:grid-cols-2 lg:gap-6">
        <div>
          <p className="text-sm">
            익힌 글자{" "}
            <b className="text-lg tabular-nums" data-stat="kana-learned">
              {learned}
            </b>
            <span className="text-ink-faint"> / {kana.total}</span>
          </p>
          <div
            className="mt-2 flex h-3 overflow-hidden rounded-full"
            role="img"
            aria-label={MASTERY.map(
              (m) => `${m.label} ${kana.mastery[m.key]}`,
            ).join(", ")}
          >
            {MASTERY.map((m) =>
              kana.mastery[m.key] > 0 ? (
                <span
                  key={m.key}
                  style={{
                    width: `${(kana.mastery[m.key] / kana.total) * 100}%`,
                    background: m.color,
                  }}
                />
              ) : null,
            )}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
            {MASTERY.map((m) => (
              <li key={m.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-sm"
                  style={{ background: m.color }}
                />
                {m.label}{" "}
                <span className="tabular-nums">{kana.mastery[m.key]}</span>
              </li>
            ))}
          </ul>

          <h3 className="mt-5 text-sm font-medium text-ink-soft">
            자주 틀린 글자
          </h3>
          {kana.missed.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>아직 틀린 글자가 없어요.</EmptyNote>
            </div>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2" data-kana-missed>
              {kana.missed.map((m) => (
                <li
                  key={m.id}
                  className="flex items-baseline gap-1.5 rounded-xl bg-bg-sunken/60 px-3 py-1.5"
                  title={`${m.reps}번 중 ${m.lapses}번 틀림`}
                >
                  <span lang="ja" className="font-ja text-xl">
                    {m.char}
                  </span>
                  <span className="text-xs text-bad tabular-nums">
                    {m.lapses}번
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h3 className="mt-5 text-sm font-medium text-ink-soft">헷갈린 짝</h3>
          {kana.confusions.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>
                보기에서 다른 글자를 고른 기록이 생기면 짝으로 보여요.
              </EmptyNote>
            </div>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {kana.confusions.map((c) => (
                <li
                  key={`${c.a}${c.b}`}
                  className="flex items-baseline gap-1.5 rounded-xl bg-bg-sunken/60 px-3 py-1.5"
                >
                  <span lang="ja" className="font-ja text-xl">
                    {c.a}
                    <span className="mx-1 text-sm text-ink-faint">↔</span>
                    {c.b}
                  </span>
                  <span className="text-xs text-ink-faint tabular-nums">
                    {c.miss}번
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-5 lg:mt-0">
          <h3 className="text-sm font-medium text-ink-soft">
            주별 정답률·응답 속도
          </h3>
          <div className="mt-2">
            {hasAnswers ? (
              <AnswerTrend weeks={kana.answerWeeks} />
            ) : (
              <EmptyNote>
                레슨·복습에서 문제를 풀면 주마다 맞힌 비율과 한 문제에 걸린
                시간이 쌓여요.
              </EmptyNote>
            )}
          </div>
          <h3 className="mt-5 text-sm font-medium text-ink-soft">
            주간 점검 점수
          </h3>
          <div className="mt-2">
            {kana.checks.length > 0 ? (
              <TrendChart points={kana.checks} />
            ) : (
              <EmptyNote>
                아직 점검 기록이 없어요. 한 주에 한 번 점검하면 여기에 흐름이
                쌓여요.
              </EmptyNote>
            )}
          </div>
          {kana.steps.length > 0 ? (
            <>
              <h3 className="mt-5 text-sm font-medium text-ink-soft">
                레슨 단계에 머문 시간
              </h3>
              <div className="mt-2">
                <StepList
                  steps={kana.steps}
                  labels={KANA_STEP_LABEL}
                  name="kana"
                />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </StatCard>
  );
}
