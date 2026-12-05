import Link from "next/link";
import { PageFrame } from "@/components/shell/page-frame";
import { DistributionBars, WeekStackChart } from "@/components/stats/bars";
import { BigNumber, EmptyNote, StatCard } from "@/components/stats/card";
import { Heatmap } from "@/components/stats/heatmap";
import { KanaCard } from "@/components/stats/kana-card";
import { LectureCard } from "@/components/stats/lecture-card";
import { QuizSummary } from "@/components/stats/quiz-card";
import { StepList } from "@/components/stats/step-list";
import { STEP_LABEL } from "@/lib/ilmuta/steps";
import { formatDuration } from "@/lib/stats/format";
import { loadStats } from "@/lib/stats/server-data";
import { CATEGORIES, CATEGORY_LABEL, totalMs } from "@/lib/stats/time";

export const metadata = { title: "통계 — にほんご" };

const HOUR_LABELS = Array.from({ length: 24 }, (_, h) =>
  h % 3 === 0 ? String(h) : "",
);
const WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
/** 출퇴근 시간대(7~9시, 18~20시)에 연한 띠 */
const COMMUTE = (h: number) => h === 7 || h === 8 || h === 18 || h === 19;

// 통계 화면: 공부한 날·시간대·강의·가나·문제 정답률을 한 장에. 방문자에게도 같은 기록이 보인다(사이트 규칙).
// 기록은 서버 DB(들은 기록·활동 기록·상태 문서)에서 읽는다. 폰은 한 줄로, PC는 두 칸으로 넓게 쓴다.
export default async function StatsPage() {
  const s = await loadStats();
  const { time } = s;
  const all = totalMs(time.total);
  const peakHour = time.byHour.indexOf(Math.max(...time.byHour));
  const hasTime = all > 0;

  return (
    <PageFrame className="pb-28">
      <div className="flex items-center justify-between lg:hidden">
        <Link href="/" className="text-sm text-ink-faint">
          ← にほんご
        </Link>
      </div>
      <h1 className="mt-2 text-xl font-bold lg:mt-0 lg:text-2xl">통계</h1>
      <p className="mt-1 text-sm text-ink-soft">
        듣기·화면에서 공부한 시간과 문제 기록을 모았어요. 화면을 켜 둔 시간은
        보이는 동안만 세고, 강의를 틀어 둔 채 본 시간은 듣기로 한 번만 세어요.
      </p>

      <section
        aria-label="요약"
        className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3"
      >
        <BigNumber
          label="모두 공부한 시간"
          value={formatDuration(all)}
          sub={
            hasTime
              ? `듣기 ${formatDuration(time.total.listen)}`
              : "아직 기록 없음"
          }
          name="total-time"
        />
        <BigNumber
          label="이어서 공부한 날"
          value={`${time.streaks.current}일`}
          sub={`가장 길게 ${time.streaks.longest}일`}
          name="streak"
        />
        <BigNumber
          label="공부한 날"
          value={`${time.streaks.days}일`}
          sub="하루 1분 넘게"
          name="study-days"
        />
        <BigNumber
          label="끝까지 들은 강의"
          value={`${s.lectures.ilmuta.fullPlays + s.lectures.ilmunta.fullPlays}번`}
          sub={`일무따 ${s.lectures.ilmuta.finished}강 · 일문따 강의 ${s.lectures.ilmunta.finished}개`}
          name="full-plays"
        />
      </section>

      <Link
        href="/buzz"
        className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-bg-raised px-4 py-3 text-sm active:bg-bg-sunken"
        data-stats-buzz
      >
        <span className="min-w-0">
          <span className="font-medium">버즈챌린지 {s.buzz.name}</span>{" "}
          <span className="text-ink-soft">
            {s.buzz.done}/{s.buzz.total}
            {s.buzz.unit}
            {s.buzz.next ? ` · ${s.buzz.next}` : " · 모든 달 목표 달성"}
          </span>
        </span>
        <span className="shrink-0 text-ink-faint">→</span>
      </Link>

      <div className="mt-4 grid gap-3 lg:grid-cols-2 lg:gap-4">
        <StatCard
          id="calendar"
          title="공부한 날"
          sub="듣기와 공부 화면 시간을 합친 하루(한국 날짜)"
          className="lg:col-span-2"
        >
          <Heatmap weeks={time.heatmap} />
          {!hasTime ? (
            <div className="mt-3">
              <EmptyNote>
                아직 기록이 없어요. 강의를 듣거나 가나 레슨을 하면 그날 칸이
                칠해져요.
              </EmptyNote>
            </div>
          ) : null}
        </StatCard>

        <StatCard
          id="weeks"
          title="주별 공부 시간"
          sub="최근 12주, 갈래별로 쌓음"
          fill={!hasTime}
        >
          {hasTime ? (
            <WeekStackChart weeks={time.weeks} />
          ) : (
            <EmptyNote fill>
              아직 기록이 없어요. 공부한 시간이 생기면 주마다 막대가 쌓여요.
            </EmptyNote>
          )}
          {hasTime ? (
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-ink-soft">
              {CATEGORIES.filter((c) => time.total[c] > 0).map((c) => (
                <li key={c} className="flex justify-between gap-2">
                  <span>{CATEGORY_LABEL[c]}</span>
                  <span className="tabular-nums" data-stat={`time-${c}`}>
                    {formatDuration(time.total[c])}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </StatCard>

        <StatCard
          id="hours"
          title="언제 공부하나"
          sub={
            hasTime
              ? `가장 많이 한 때 ${peakHour}시대 · 연한 띠는 출퇴근 시간(7~9시, 18~20시)`
              : "연한 띠는 출퇴근 시간(7~9시, 18~20시)"
          }
        >
          <DistributionBars
            values={time.byHour}
            labels={HOUR_LABELS}
            label="시간대별 공부 시간"
            highlight={COMMUTE}
          />
          <h3 className="mt-4 text-sm font-medium text-ink-soft">요일</h3>
          <DistributionBars
            values={time.byWeekday}
            labels={WEEKDAY_LABELS}
            label="요일별 공부 시간"
          />
        </StatCard>

        <LectureCard
          book="ilmuta"
          title="일무따 강의"
          stats={s.lectures.ilmuta}
          unitTotal="60강"
        />
        <LectureCard
          book="ilmunta"
          title="일문따 강의"
          stats={s.lectures.ilmunta}
          finishedLabel="끝까지 들은 강의 트랙"
        />

        <KanaCard kana={s.kana} />

        <StatCard
          id="ilmuta-activity"
          title="일무따 강 화면"
          sub={`쓴 문장 ${s.ilmuta.sentences}개(${s.ilmuta.lessonsWritten}강)`}
        >
          <QuizSummary
            totals={s.ilmuta.quiz}
            weak={s.ilmuta.weak}
            name="ilmuta-quiz"
            weakTitle="정답률 낮은 문제 종류"
            emptyText="강 화면 끝의 확인 문제·가나로 읽기를 풀면 정답률이 쌓여요."
          />
          <h3 className="mt-4 text-sm font-medium text-ink-soft">
            구역에 머문 시간
          </h3>
          <div className="mt-2">
            {s.ilmuta.steps.length > 0 ? (
              <StepList
                steps={s.ilmuta.steps}
                labels={STEP_LABEL}
                name="ilmuta"
              />
            ) : (
              <EmptyNote>
                강 화면을 읽으면 단어·문형·회화 구역마다 머문 시간이 쌓여요.
              </EmptyNote>
            )}
          </div>
        </StatCard>

        <StatCard id="ilmunta-activity" title="일문따 드릴·시험">
          <QuizSummary
            totals={s.ilmunta.drill}
            weak={s.ilmunta.weak}
            name="ilmunta-drill"
            weakTitle="약한 활용(드릴 기록 전체)"
            emptyText="활용 드릴·과 화면 확인 문제를 풀면 정답률이 쌓여요."
          />
          <h3 className="mt-4 text-sm font-medium text-ink-soft">월말 시험</h3>
          {s.ilmunta.tests.length === 0 ? (
            <div className="mt-2">
              <EmptyNote>
                4~6월 월말 시험을 보면 달마다 최고 점수가 보여요.
              </EmptyNote>
            </div>
          ) : (
            <ul className="mt-2 flex gap-2">
              {s.ilmunta.tests.map((t) => (
                <li
                  key={t.month}
                  className="rounded-xl bg-bg-sunken/60 px-3 py-2 text-sm"
                >
                  {t.month}월 <b className="tabular-nums">{t.best}점</b>
                  <span className={t.passed ? "text-good" : "text-ink-faint"}>
                    {t.passed ? " 통과" : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </StatCard>
      </div>

      <p
        className="mt-6 text-xs text-ink-faint"
        data-activity-count={s.activityCount}
      >
        활동 기록 {s.activityCount}줄 · 학습 기록은 관리자(암호로 들어온 사람)의
        것이고, 방문자의 활동은 남기지 않아요.
      </p>
    </PageFrame>
  );
}
