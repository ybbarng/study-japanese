"use client";

import { useState } from "react";
import { KeyHelp } from "@/components/keyboard/key-help";
import { cardChar } from "@/lib/kana/data";
import type { Question } from "@/lib/kana/quiz";
import { useKanaStore } from "@/lib/kana/store";
import {
  CHECK_MIN_CARDS,
  makeCheck,
  thisWeekCheck,
  weekKey,
  weeklyTrend,
} from "@/lib/kana/weekly";
import { type CheckResult, CheckRunner } from "./check-runner";
import { FlowNext } from "./flow-next";
import s from "./kana.module.css";
import { TrendChart } from "./trend-chart";
import { cn, Glyph, PrimaryButton, Screen } from "./ui";

/** 주간 점검(/kana/check): 배운 글자 전체에서 20문제, 시간을 재고, 점수 흐름을 주별로 보인다 */
export function CheckSession() {
  const data = useKanaStore();
  const recordCheck = useKanaStore((st) => st.recordCheck);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [progress, setProgress] = useState(0);
  const [now] = useState(() => Date.now());
  const learned = Object.keys(data.cards).length;
  const done = thisWeekCheck(data, now);
  const trend = weeklyTrend(data.checks);

  const aside = (
    <>
      <section className="rounded-2xl bg-bg-raised p-4">
        <h2 className="pb-2 text-sm text-ink-soft">주별 점수 흐름</h2>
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

  if (result) {
    return (
      <Screen title="주간 점검" aside={aside} asideLabel="점검 점수 흐름">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 pt-4 text-center">
          <p className={cn("text-6xl font-bold text-accent", s.pop)}>
            {result.correct} / {result.total}
          </p>
          <p className="text-ink-soft">
            {Math.round(result.ms / 1000)}초 · 한 문제 평균{" "}
            {(result.ms / result.total / 1000).toFixed(1)}초
          </p>
          {result.missed.length > 0 ? (
            <p className="text-sm text-ink-soft">
              틀린 글자{" "}
              <span lang="ja" className="text-lg text-ink">
                {result.missed.map(cardChar).join(" ")}
              </span>
              는 복습 맨 앞으로 돌렸어요
            </p>
          ) : (
            <p className="text-sm text-good">하나도 안 잊었어요!</p>
          )}
          <div className="w-full rounded-2xl bg-bg-raised p-4 text-left lg:hidden">
            <h2 className="pb-2 text-sm text-ink-soft">주별 점수 흐름</h2>
            <TrendChart points={weeklyTrend(data.checks)} />
          </div>
          <FlowNext finished="check" />
        </div>
      </Screen>
    );
  }

  if (questions) {
    return (
      <Screen progress={progress} aside={aside} asideLabel="점검 점수 흐름">
        <p className="pt-3 text-center text-sm text-ink-faint">
          주간 점검 · {questions.length}문제
        </p>
        <CheckRunner
          questions={questions}
          onProgress={setProgress}
          onDone={(r) => {
            recordCheck(r, weekKey(Date.now()));
            setResult(r);
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen title="주간 점검" aside={aside} asideLabel="점검 점수 흐름">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <Glyph className="text-6xl">点検</Glyph>
        <h2 className="text-2xl font-bold">일주일에 한 번, 잊은 글자 찾기</h2>
        <p className="text-ink-soft">
          배운 글자 전체에서 20문제를 시간을 재며 풀어요.
          <br />
          틀린 글자는 복습 맨 앞으로 돌아가요.
        </p>
        {done && (
          <p className="text-sm text-ink-faint">
            이번 주 점검은 했어요({done.correct}/{done.total}). 또 해도 돼요.
          </p>
        )}
        {learned < CHECK_MIN_CARDS ? (
          <p className="text-sm text-ink-faint">
            글자를 {CHECK_MIN_CARDS}자 넘게 배우면 열려요(지금 {learned}자).
          </p>
        ) : (
          <PrimaryButton
            className="mt-4"
            onClick={() => setQuestions(makeCheck(data, Math.random))}
          >
            점검 시작
          </PrimaryButton>
        )}
        <div className="w-full rounded-2xl bg-bg-raised p-4 text-left lg:hidden">
          <h2 className="pb-2 text-sm text-ink-soft">주별 점수 흐름</h2>
          <TrendChart points={trend} />
        </div>
      </div>
    </Screen>
  );
}
