"use client";

import { KanaSync } from "@/components/kana/kana-sync";
import { ResumeHomeCard } from "@/components/player/resume-home-card";
import { SplitColumns } from "@/components/shell/page-frame";
import { LESSONS } from "@/lib/kana/lessons";
import { todayPlan } from "@/lib/kana/plan";
import { actionHref } from "@/lib/today/actions";
import { homeBuzzLine } from "@/lib/today/home-buzz";
import { homePaceItems } from "@/lib/today/home-pace";
import { kstDate } from "@/lib/today/kst";
import { minutesLabel, studyStreak } from "@/lib/today/listening";
import { pickToday } from "@/lib/today/pick";
import { countInRange } from "@/lib/today/progress";
import { focusBook } from "@/lib/today/schedule";
import type { HomeData } from "@/lib/today/server-data";
import { actionText } from "./action-text";
import { BookLinks } from "./book-links";
import { InstallHint } from "./install-hint";
import { MainCard } from "./main-card";
import { ProgressPanel } from "./progress-panel";
import { RestList } from "./rest-list";
import { Tools } from "./tools";
import { useHomeKana } from "./use-home-kana";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/**
 * 첫 화면 "오늘": 진도로 고른 다음 할 것(1~2개)을 맨 위에 크게, 그 아래 짧은 진도 한 줄, 나머지는 아래로.
 * 날짜로 화면을 나누지 않는다(1월 1일 전에도 다음 레슨·다음 강을 고른다). 시작까지 남은 날은 머리 아래 작은 글로만.
 * PC: 왼쪽에 오늘 할 것, 오른쪽에 진도와 책·도구 입구.
 */
export function TodayHome({ data }: { data: HomeData }) {
  const { kana, ready } = useHomeKana(data.serverKana);
  const { nowMs } = data;
  const date = kstDate(nowMs);
  const kanaPlan = todayPlan(kana, nowMs);
  const kanaLessonsDone = LESSONS.filter((l) => kana.lessons[l.id]).length;
  const today = pickToday({
    nowMs,
    kana: { plan: kanaPlan, lessonsDone: kanaLessonsDone },
    ilmuta: data.ilmuta
      ? {
          pick: data.ilmuta.pick,
          lectureDone: new Set(data.ilmuta.lectureDone),
          nextListen: data.ilmuta.nextListen,
          pendingWriting: data.ilmuta.pendingWriting,
        }
      : null,
    ilmunta: data.ilmunta
      ? { resume: data.ilmunta.resume, done: new Set(data.ilmunta.done) }
      : null,
  });

  const pace = homePaceItems({
    ilmutaDoneAt: data.ilmuta?.lectureDoneAt ?? null,
    kanaLessons: kana.lessons,
    nowMs,
  });

  const days = new Set([...data.listen.days, ...kana.days]);
  const streak = studyStreak(days, nowMs);
  const listened = minutesLabel(data.listen.todaySec);
  const lessonOf = (no: number) =>
    data.ilmuta?.playable.find((l) => l.no === no);
  const subline = [
    today.daysLeft > 0 ? `1월 1일 시작까지 ${today.daysLeft}일` : null,
    listened ? `오늘 ${listened} 들음` : null,
    streak > 1 ? `${streak}일째 이어서` : null,
  ].filter(Boolean);

  return (
    <>
      {ready ? <KanaSync /> : null}
      <header>
        <div className="flex items-baseline justify-between">
          <p
            lang="ja"
            className="font-ja-serif text-3xl font-bold tracking-widest lg:text-4xl"
          >
            にほんご
          </p>
          <p className="text-sm text-ink-soft">
            {date.month}월 {date.day}일 {WEEKDAY[date.weekday]}요일
          </p>
        </div>
        {subline.length > 0 ? (
          <p className="mt-1 text-sm text-ink-soft">{subline.join(" · ")}</p>
        ) : null}
      </header>

      <SplitColumns
        main={
          <>
            <section
              aria-label="오늘 할 것"
              className="flex flex-col gap-3 lg:gap-4"
            >
              {today.main.length === 0 ? (
                <div className="rounded-3xl bg-bg-raised p-6">
                  <p className="text-lg font-bold">
                    오늘 정해 둔 것은 다 했어요
                  </p>
                  <p className="mt-1 text-sm text-ink-soft">
                    좋아하는 강을 골라 다시 들어 보세요.
                  </p>
                </div>
              ) : (
                today.main.map((a, i) => (
                  <MainCard
                    key={actionHref(a)}
                    action={a}
                    text={actionText(a, data, kana.drafts)}
                    primary={i === 0}
                    lesson={
                      a.kind === "ilmuta-listen" ? lessonOf(a.no) : undefined
                    }
                  />
                ))
              )}
            </section>

            <ResumeHomeCard />

            <RestList
              items={today.rest.map((a) => ({
                action: a,
                text: actionText(a, data, kana.drafts),
              }))}
            />

            <InstallHint />
          </>
        }
        side={
          <>
            <ProgressPanel
              kanaLessons={{ done: kanaLessonsDone, total: LESSONS.length }}
              ilmuta={
                data.ilmuta
                  ? countInRange(new Set(data.ilmuta.lectureDone), 1, 60)
                  : null
              }
              ilmunta={
                data.ilmunta && focusBook(nowMs) === "ilmunta"
                  ? data.ilmunta.done.length
                  : null
              }
              buzz={homeBuzzLine(data.ilmuta?.lectureDoneAt ?? null, nowMs)}
              quota={today.quota}
              month={date.month}
              pace={pace}
            />
            <BookLinks title="책" />
            <Tools />
          </>
        }
      />
    </>
  );
}
