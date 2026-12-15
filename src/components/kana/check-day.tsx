"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useLessonActivity } from "@/components/activity/use-lesson-activity";
import { KeyHelp } from "@/components/keyboard/key-help";
import { BRIDGES } from "@/lib/bridge/bridges";
import { type CardId, cardChar } from "@/lib/kana/data";
import {
  dayReadWords,
  type LectureWord,
  lectureReadable,
} from "@/lib/kana/lecture-words";
import type { LessonDraft, StepPos } from "@/lib/kana/lesson-draft";
import { LESSONS, type Lesson, learnedThrough } from "@/lib/kana/lessons";
import { makeQuiz, seededRng, shuffle } from "@/lib/kana/quiz";
import { newCard } from "@/lib/kana/srs";
import { emptyKanaData } from "@/lib/kana/state";
import { useKanaStore } from "@/lib/kana/store";
import { makeCheck, weekKey, weeklyTrend } from "@/lib/kana/weekly";
import { wordsOfLessons } from "@/lib/kana/words";
import { type CheckResult, CheckRunner } from "./check-runner";
import { FlowNext } from "./flow-next";
import { IntroStep } from "./intro-step";
import s from "./kana.module.css";
import { QuizRunner } from "./quiz-runner";
import { TrendChart } from "./trend-chart";
import { cn, Glyph, PrimaryButton, Screen, SecondaryButton } from "./ui";
import type { DraftHandle } from "./use-lesson-draft";
import { WordsStep } from "./words-step";

type Step = "ready" | "check" | "fix" | "fixquiz" | "words" | "done";

/** 이어 할 단계. 점검 뒤 단계는 점검 결과가 있어야 그릴 수 있다(없으면 처음부터) */
function resumeStep(draft: LessonDraft | null): Step {
  const step = draft?.step;
  if (step === "check") return draft?.questions ? step : "ready";
  if (step === "fix" || step === "fixquiz" || step === "words")
    return draft?.results.check ? step : "ready";
  return "ready";
}

/**
 * 점검일(새 글자 없음): 그날까지 배운 글자 전체에서 시간 재는 점검 → 틀린 글자 되돌리기(다시 보고 맞힐 때까지)
 * → 방금 들은 강의 낱말 읽기. 점검 기록은 주간 점검으로도 남아 점수 흐름에 쌓인다.
 * 마지막 날은 끝에 첫 읽기(일무따 문장)로 이어 준다.
 */
export function CheckDay({
  lesson,
  lectureWords,
  resume,
}: {
  lesson: Lesson;
  lectureWords: LectureWord[];
  resume: DraftHandle;
}) {
  const recordCheck = useKanaStore((st) => st.recordCheck);
  const answer = useKanaStore((st) => st.answer);
  const { draft } = resume;
  const checks = useKanaStore((st) => st.checks);
  const learned = useMemo(() => learnedThrough(lesson.id), [lesson.id]);
  const lessonIndex = LESSONS.findIndex((l) => l.id === lesson.id);
  const [step, setStep] = useState<Step>(() => resumeStep(draft));
  /** 멈췄던 단계에서만 그 안의 자리를 준다 */
  const startOf = (k: Step) => (draft?.step === k ? draft.pos : undefined);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<CheckResult | null>(
    draft?.results.check ?? null,
  );
  // 문제·낱말은 씨앗으로 만들어, 이어 할 때 멈추기 전과 같은 것이 같은 차례로 나오게 한다
  const [seed] = useState(
    () => draft?.seed ?? Math.floor(Math.random() * 2 ** 31),
  );
  const [wordsRead, setWordsRead] = useState(0);
  useLessonActivity(lesson.id, step);
  const onProgress = useCallback((f: number) => setProgress(f), []);

  // 점검 문제: 그날까지 배운 글자 가운데 이 기기에서 익힌 카드(없으면 새 카드로)
  const [questions] = useState(() => {
    if (draft?.step === "check" && draft.questions) return draft.questions;
    const all = useKanaStore.getState().cards;
    const base = emptyKanaData();
    const cards = Object.fromEntries(
      [...learned.cards].map((id) => [id, all[id] ?? newCard(0)]),
    );
    return makeCheck({ ...base, cards }, Math.random);
  });

  const stat = useMemo(
    () => lectureReadable(lectureWords, lesson.lecture, learned),
    [lectureWords, lesson.lecture, learned],
  );
  const [readWords] = useState(() =>
    dayReadWords(
      stat,
      shuffle(
        wordsOfLessons(new Set(LESSONS.slice(0, lessonIndex).map((l) => l.id))),
        seededRng(seed),
      ),
    ),
  );
  const fixQuiz = useMemo(
    () =>
      makeQuiz(
        result?.missed ?? [],
        Math.max((result?.missed.length ?? 0) * 2, 4),
        seededRng(seed + 1),
      ),
    [result, seed],
  );
  const missed: CardId[] = result?.missed ?? [];
  const fixLesson: Lesson = useMemo(
    () => ({
      ...lesson,
      notes: [
        {
          title: "틀린 글자 되돌리기",
          body: `점검에서 틀린 ${missed.length}글자를 다시 보고, 맞힐 때까지 골라 봐요. 이 글자들은 복습 맨 앞으로 돌아갔어요.`,
        },
      ],
    }),
    [lesson, missed.length],
  );

  const percent = stat.total
    ? Math.round((stat.readable.length / stat.total) * 100)
    : null;
  const trend = weeklyTrend(checks);

  const aside = (
    <>
      <section className="rounded-2xl bg-bg-raised p-4">
        <h2 className="pb-2 text-sm text-ink-soft">점검 점수 흐름</h2>
        <TrendChart points={trend} />
      </section>
      <KeyHelp
        items={[
          { key: "1~4", label: "보기 고르기" },
          { key: "Enter", label: "틀린 뒤 다음 문제" },
        ]}
      />
    </>
  );

  /** 다음에 할 자리를 적어 둔다. 여기서 화면을 닫아도 이 자리부터 이어 한다 */
  const keep = (k: Step, pos?: StepPos, r: CheckResult | null = result) =>
    resume.save({
      seed,
      step: k,
      pos,
      results: r ? { check: r } : {},
      questions: k === "check" ? questions : undefined,
    });
  const goto = (k: Step, r: CheckResult | null = result) => {
    setResult(r);
    setStep(k);
    keep(k, undefined, r);
  };

  const finish = () => {
    resume.complete();
    setStep("done");
  };

  return (
    <Screen
      progress={step === "ready" || step === "done" ? undefined : progress}
      title={`${lessonIndex + 1}일째 · ${lesson.title}`}
      aside={aside}
      asideLabel="점검 점수 흐름"
    >
      {resume.notice}
      {step === "ready" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Glyph className="text-6xl">{lesson.glyphs}</Glyph>
          <h2 className="text-2xl font-bold">{lesson.title}</h2>
          <p className="text-ink-soft">
            오늘은 새 글자 없이, 지금까지 배운 {learned.cards.size}글자에서{" "}
            {questions.length}문제를 시간을 재며 풀어요.
            <br />
            틀린 글자는 그 자리에서 되돌리고 복습 맨 앞으로 보내요.
          </p>
          <PrimaryButton className="mt-4" onClick={() => goto("check")}>
            점검 시작
          </PrimaryButton>
        </div>
      )}

      {step === "check" && (
        <CheckRunner
          questions={questions}
          onProgress={onProgress}
          start={startOf("check")}
          onPos={(pos) => keep("check", pos)}
          onDone={(r) => {
            recordCheck(r, weekKey(Date.now()));
            goto(r.missed.length > 0 ? "fix" : "words", r);
          }}
        />
      )}

      {result && step !== "check" && step !== "done" && (
        <p className="pt-2 text-center text-sm text-ink-soft" data-check-score>
          점검 {result.correct} / {result.total} ·{" "}
          {Math.round(result.ms / 1000)}초
        </p>
      )}

      {step === "fix" && (
        <IntroStep
          lesson={fixLesson}
          cards={missed}
          onProgress={onProgress}
          start={startOf("fix")}
          onPos={(pos) => keep("fix", pos)}
          onDone={() => goto("fixquiz")}
        />
      )}

      {step === "fixquiz" && (
        <QuizRunner
          questions={fixQuiz}
          onAnswer={(id, ok, picked) => answer(id, ok, picked)}
          onProgress={onProgress}
          start={startOf("fixquiz")}
          onPos={(pos) => keep("fixquiz", pos)}
          onDone={() => goto("words")}
        />
      )}

      {step === "words" && (
        <WordsStep
          words={readWords}
          intro={
            <p className="text-center text-sm text-ink-soft">
              {percent === null
                ? "지금까지 배운 글자로 된 낱말을 읽어 봐요."
                : `방금 들은 일무따 ${lesson.lecture}강 낱말 중 ${percent}%를 읽을 수 있어요.`}
            </p>
          }
          onProgress={onProgress}
          start={startOf("words")}
          onPos={(pos) => keep("words", pos)}
          onDone={(n) => {
            setWordsRead(n);
            finish();
          }}
        />
      )}

      {step === "done" && result && (
        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className={cn("text-6xl font-bold text-accent", s.pop)}>
            {result.correct} / {result.total}
          </p>
          <h2 className="text-2xl font-bold">
            {lesson.final ? "가나 과정 끝!" : `${lessonIndex + 1}일째 점검 끝!`}
          </h2>
          <ul className="space-y-1 text-ink-soft">
            <li>
              {Math.round(result.ms / 1000)}초 · 한 문제 평균{" "}
              {(result.ms / result.total / 1000).toFixed(1)}초
            </li>
            {missed.length > 0 && (
              <li>
                되돌린 글자{" "}
                <span lang="ja" className="text-ink">
                  {missed.map(cardChar).join(" ")}
                </span>
              </li>
            )}
            <li>
              낱말 {wordsRead} / {readWords.length}개 읽음
            </li>
          </ul>
          {lesson.final ? (
            <div className="flex w-full flex-col gap-3">
              <p className="text-sm text-ink-soft">
                이제 가나 전체를 읽어요. 2월부터는 날마다 짧은 복습과 주마다
                점검이 이어지고, 일무따 강 화면의 단어 단계에서 가나로 읽기를
                해요.
              </p>
              {BRIDGES.map((b) => (
                <Link key={b.id} href={`/kana/read/${b.id}`} className="block">
                  <SecondaryButton tabIndex={-1}>
                    첫 읽기 · {b.title}
                  </SecondaryButton>
                </Link>
              ))}
            </div>
          ) : null}
          <FlowNext finished="lesson" />
        </div>
      )}
    </Screen>
  );
}
