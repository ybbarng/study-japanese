"use client";

import Link from "next/link";
import { useState } from "react";
import { KeyHelp } from "@/components/keyboard/key-help";
import type { CardId } from "@/lib/kana/data";
import { useKanaStore } from "@/lib/kana/store";
import { makeWordRound, wordsOfLessons } from "@/lib/kana/words";
import { FlowNext } from "./flow-next";
import s from "./kana.module.css";
import { cn, PrimaryButton, Screen } from "./ui";
import { WordRound, type WordRoundResult } from "./word-round";

/** 낱말 놀이(/kana/game/words): 끝낸 레슨 낱말로 빈칸 채우기·읽는 법 고르기 10문제 */
export function WordGame() {
  const answer = useKanaStore((st) => st.answer);
  const markDone = useKanaStore((st) => st.markDone);
  const recordBest = useKanaStore((st) => st.recordBest);
  const [round, setRound] = useState(0);
  const [questions] = useState(() => {
    const st = useKanaStore.getState();
    return makeWordRound(
      wordsOfLessons(new Set(Object.keys(st.lessons))),
      Object.keys(st.cards) as CardId[],
      Math.random,
    );
  });
  const [result, setResult] = useState<
    (WordRoundResult & { best: boolean }) | null
  >(null);
  const [progress, setProgress] = useState(0);

  if (questions.length === 0)
    return (
      <Screen title="낱말 놀이">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-ink-soft">
            레슨을 하나 끝내면 그 낱말로 놀 수 있어요.
          </p>
          <Link href="/kana" className="w-full">
            <PrimaryButton tabIndex={-1}>가나 홈</PrimaryButton>
          </Link>
        </div>
      </Screen>
    );

  if (result)
    return (
      <Screen title="낱말 놀이">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className={cn("text-6xl font-bold text-accent", s.pop)}>
            {result.correct} / {result.total}
          </p>
          <h2 className="text-2xl font-bold">
            {result.best ? "새 최고 기록!" : "낱말 놀이 끝!"}
          </h2>
          <FlowNext finished="words" />
        </div>
      </Screen>
    );

  return (
    <Screen
      progress={progress}
      aside={<KeyHelp items={[{ key: "1~4", label: "보기 고르기" }]} />}
      asideLabel="키보드"
    >
      <p className="pt-3 text-center text-sm text-ink-faint">
        낱말 놀이 · {questions.length}문제
      </p>
      <WordRound
        key={round}
        questions={questions}
        onProgress={setProgress}
        onAnswer={(id, ok, picked) => answer(id, ok, picked)}
        onDone={(r) => {
          markDone("words");
          const best = recordBest("word-round", r.correct);
          setResult({ ...r, best });
          setRound((x) => x + 1);
        }}
      />
    </Screen>
  );
}
