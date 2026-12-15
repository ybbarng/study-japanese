"use client";

import Link from "next/link";
import { useState } from "react";
import { PaceSummaryCard } from "@/components/schedule/pace-summary";
import { nextFlowStep, todayFlow } from "@/lib/kana/daily";
import { LESSONS } from "@/lib/kana/lessons";
import { todayPlan } from "@/lib/kana/plan";
import { kanaPace } from "@/lib/kana/schedule";
import { streak } from "@/lib/kana/state";
import { useKanaStore } from "@/lib/kana/store";
import { weeklyTrend } from "@/lib/kana/weekly";
import { BackupPanel } from "./backup-panel";
import s from "./kana.module.css";
import { LessonList } from "./lesson-list";
import { ProgressMap } from "./progress-map";
import { TrendChart } from "./trend-chart";
import { cn, Glyph } from "./ui";

const GLYPH_OF: Record<string, string> = {
  check: "点検",
  review: "復習",
  lesson: "あア",
  bridge: "よむ",
  pairs: "さち",
  dictation: "書",
  drill: "速書",
  words: "言葉",
  lecture: "講義",
};

export function KanaHome() {
  const data = useKanaStore();
  const [now] = useState(() => Date.now());
  const plan = todayPlan(data, now);
  const flow = todayFlow(data, now);
  const next = nextFlowStep(flow);
  const days = streak(data, now);
  const completed = new Set(Object.keys(data.lessons));
  const doneCount = LESSONS.filter((l) => completed.has(l.id)).length;
  // 기대 일정: 레슨 목록 차례대로 1월 1일부터 하루 하나. 진도는 이 브라우저의 가나 기록(방문자도 자기 것)
  const pace = kanaPace(data.lessons, now);
  const trend = weeklyTrend(data.checks);

  const today = next
    ? {
        href: next.href,
        eyebrow:
          doneCount === 0 && next.id === "lesson"
            ? "첫걸음"
            : `오늘 할 것 ${flow.indexOf(next) + 1} / ${flow.length}`,
        title: next.title,
        glyphs: GLYPH_OF[next.id] ?? "",
        sub: next.sub,
      }
    : {
        href: "/kana/game/rush",
        eyebrow: "오늘 할 것 끝",
        title: "더 하고 싶으면 빠르게 읽기",
        glyphs: "速",
        sub: "60초 동안 최고 기록에 도전",
      };

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 pt-[max(env(safe-area-inset-top),1.5rem)] pb-10 lg:max-w-6xl lg:px-10 lg:pt-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="text-sm text-ink-faint lg:invisible">
          ← にほんご
        </Link>
        {days > 0 && (
          <span className="rounded-full bg-bg-raised px-3 py-1 text-xs text-ink-soft">
            {days}일째 이어서
          </span>
        )}
      </header>
      <div>
        <p
          lang="ja"
          className="font-ja-serif text-4xl font-bold tracking-widest"
        >
          かな
        </p>
        <p className="mt-1 text-sm text-ink-soft">
          레슨 {doneCount} / {LESSONS.length} · 하루 하나, 일무따 강의와 나란히
        </p>
      </div>

      <PaceSummaryCard
        label="레슨 기대 일정"
        standing={pace.summary.standing}
        headline={pace.headline}
        lines={pace.lines}
      />

      {/* PC: 오늘 할 것(크게)과 오늘 흐름·놀이 입구를 나란히 */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-4">
        <div className="flex flex-col gap-3">
          <Link
            href={today.href}
            data-today-step={next?.id ?? "done"}
            className={cn(
              "relative block overflow-hidden rounded-3xl bg-accent p-6 text-white active:scale-[0.99] lg:p-8 lg:hover:brightness-110",
              s.enter,
            )}
          >
            <p className="text-sm opacity-80">{today.eyebrow}</p>
            <p className="mt-1 pr-14 text-2xl font-bold">{today.title}</p>
            <Glyph className="mt-4 block text-3xl leading-snug tracking-wider opacity-95">
              {today.glyphs}
            </Glyph>
            <p className="mt-4 text-sm opacity-80">{today.sub}</p>
            <span className="absolute top-5 right-5 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-2xl">
              ▶
            </span>
          </Link>
          {flow.length > 1 && (
            <ol aria-label="오늘 할 것" className="flex flex-col gap-1.5">
              {flow.map((st, k) => (
                <li key={st.id}>
                  <Link
                    href={st.href}
                    data-flow-step={st.id}
                    data-done={st.done ? "1" : "0"}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm",
                      st === next ? "bg-accent-soft" : "bg-bg-raised",
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs",
                        st.done
                          ? "bg-good/20 text-good"
                          : "bg-bg-sunken text-ink-faint",
                      )}
                    >
                      {st.done ? "✓" : k + 1}
                    </span>
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate",
                        st.done && "text-ink-faint line-through",
                      )}
                    >
                      {st.title}
                    </span>
                    <span className="text-xs text-ink-faint">
                      {st.minutes}분
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 폰은 세 칸 줄: 입구가 아홉 개라 3×3으로 빈자리 없이 맞는다 */}
        <div className="grid grid-cols-3 gap-3 text-center lg:grid-cols-1 lg:content-start lg:text-left">
          <GameLink
            href="/kana/review"
            mark={<span className="text-2xl font-bold">{plan.due}</span>}
            label="오늘 복습"
          />
          <GameLink
            href="/kana/check"
            mark={<Glyph className="text-2xl">点</Glyph>}
            label="주간 점검"
          />
          <GameLink
            href="/kana/pairs"
            mark={<Glyph className="text-2xl">さち</Glyph>}
            label="헷갈리는 짝"
          />
          <GameLink
            href="/kana/dictation"
            mark={<Glyph className="text-2xl">聴</Glyph>}
            label="듣고 쓰기"
          />
          <GameLink
            href="/kana/drill"
            mark={<Glyph className="text-2xl">速書</Glyph>}
            label="빠르게 쓰기"
          />
          <GameLink
            href="/kana/game/words"
            mark={<Glyph className="text-2xl">語</Glyph>}
            label="낱말 놀이"
          />
          <GameLink
            href="/kana/game/rush"
            mark={<Glyph className="text-2xl">速</Glyph>}
            label="빠르게 읽기"
          />
          <GameLink
            href="/kana/game/match"
            mark={<Glyph className="text-2xl">あア</Glyph>}
            label="짝 맞추기"
          />
          <GameLink
            href="/kana/write"
            mark={<Glyph className="text-2xl">筆</Glyph>}
            label="써 보기"
          />
        </div>
      </div>

      {trend.length > 0 && (
        <section className="rounded-3xl bg-bg-raised p-5 lg:max-w-xl">
          <h2 className="pb-2 text-sm text-ink-soft">주간 점검 흐름</h2>
          <TrendChart points={trend} />
        </section>
      )}

      <ProgressMap cards={data.cards} />

      <LessonList
        completed={completed}
        drafts={data.drafts}
        lessonDoneAt={data.lessons}
        nowMs={now}
        nextId={
          plan.kind === "bridge" ? plan.bridge.id : (plan.lesson?.id ?? null)
        }
      />

      <BackupPanel />
    </main>
  );
}

/** 복습·놀이·써 보기 입구. 폰은 네 칸 작은 상자, PC는 오늘 카드 옆에 세로로 늘어선 줄 */
function GameLink({
  href,
  mark,
  label,
}: {
  href: string;
  mark: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl bg-bg-raised p-3 active:scale-95 lg:flex lg:items-center lg:gap-4 lg:px-5 lg:py-3 lg:hover:ring-1 lg:hover:ring-accent/50"
    >
      <span className="block lg:w-14">{mark}</span>
      <span className="text-xs text-ink-soft lg:text-sm">{label}</span>
    </Link>
  );
}
