"use client";

import { useEffect, useRef, useState } from "react";
import { useChoiceKeys } from "@/components/keyboard/key-input";
import { type CardId, cardChar } from "@/lib/kana/data";
import type { StepPos } from "@/lib/kana/lesson-draft";
import { blankedUnits, type WordQuestion } from "@/lib/kana/words";
import { playWord } from "./audio";
import s from "./kana.module.css";
import { ChoiceKey, cn, Glyph, SoundButton, wordTextSize } from "./ui";

export interface WordRoundResult {
  correct: number;
  total: number;
}

/**
 * 낱말 놀이 한 판: 빈칸 채우기(뜻·소리를 보고 빠진 글자)와 읽는 법 고르기(가나 낱말 → 한글 소리).
 * 빈칸 채우기는 그 글자 카드에 맞음·틀림을 적는다(고른 글자는 헷갈린 짝으로).
 */
export function WordRound({
  questions,
  onAnswer,
  onDone,
  onProgress,
  start,
  onPos,
}: {
  questions: WordQuestion[];
  onAnswer?: (id: CardId, ok: boolean, picked: CardId) => void;
  onDone: (r: WordRoundResult) => void;
  onProgress?: (f: number) => void;
  /** 멈췄던 자리(lesson-draft.ts) */
  start?: StepPos;
  /** 답할 때마다 다음에 할 자리 */
  onPos?: (pos: StepPos) => void;
}) {
  const [i, setI] = useState(start?.i ?? 0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(start?.correct ?? 0);
  const q = questions[i];

  // 마지막 문제를 답하고 넘어가기 전에 닫았다가 이어 하면 더 낼 문제가 없다. 바로 다음 단계로
  const nothingLeft = useRef(!q);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 처음 그릴 때 한 번만
  useEffect(() => {
    if (!nothingLeft.current) return;
    nothingLeft.current = false;
    onDone({ correct, total: questions.length });
  }, []);

  useEffect(
    () => onProgress?.(i / questions.length),
    [i, questions.length, onProgress],
  );

  const next = (ok: boolean) => {
    const c = correct + (ok ? 1 : 0);
    setCorrect(c);
    if (i + 1 >= questions.length)
      onDone({ correct: c, total: questions.length });
    else {
      setI(i + 1);
      setPicked(null);
    }
  };

  const pick = (choice: string) => {
    if (!q || picked) return;
    setPicked(choice);
    const ok = choice === q.answer;
    if (q.kind === "fill") onAnswer?.(q.answer, ok, choice as CardId);
    onPos?.({ i: i + 1, correct: correct + (ok ? 1 : 0) });
    void playWord(q.word.kana);
    setTimeout(() => next(ok), ok ? 900 : 1800);
  };

  useChoiceKeys(
    q?.choices.length ?? 0,
    (k) => {
      const c = q?.choices[k];
      if (c) pick(c);
    },
    !!q && !picked,
  );

  if (!q) return null;
  const answered = picked !== null;

  return (
    <div className="flex flex-1 flex-col" data-word-question={q.kind}>
      <div
        key={i}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-4",
          s.enter,
        )}
      >
        {q.kind === "fill" ? (
          <>
            <p className="text-sm text-ink-soft">빈칸에 들어갈 글자는?</p>
            <p className="text-lg font-bold">{q.word.meaning}</p>
            <SoundButton word={q.word.kana} />
            <p lang="ja" className="flex items-end gap-1">
              {blankedUnits(q.word, q.blank).map((u, k) => (
                <Glyph
                  // biome-ignore lint/suspicious/noArrayIndexKey: 글자 차례가 곧 자리
                  key={k}
                  className={cn(
                    wordTextSize(q.word.kana),
                    u.blank && "rounded-lg bg-accent-soft px-1 text-accent",
                  )}
                >
                  {u.blank && answered ? cardChar(q.answer) : u.text}
                </Glyph>
              ))}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-soft">이 낱말은 어떻게 읽을까요?</p>
            <Glyph className={wordTextSize(q.word.kana)}>{q.word.kana}</Glyph>
            <p
              className={cn(
                "text-ink-soft transition-opacity",
                answered ? "opacity-100" : "opacity-0",
              )}
            >
              {q.word.meaning}
            </p>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 pt-4 lg:grid-cols-4">
        {q.choices.map((c, k) => {
          const isAnswer = c === q.answer;
          return (
            <button
              key={c}
              type="button"
              onClick={() => pick(c)}
              className={cn(
                "relative flex h-20 items-center justify-center rounded-2xl border-2 border-transparent bg-bg-raised transition active:scale-95 lg:h-24",
                answered && isAnswer && "border-good bg-good/15",
                answered &&
                  c === picked &&
                  !isAnswer &&
                  cn("border-accent bg-accent-soft", s.shake),
                answered && c !== picked && !isAnswer && "opacity-40",
              )}
            >
              <ChoiceKey n={k + 1} />
              {q.kind === "fill" ? (
                <Glyph className="text-4xl">{cardChar(c as CardId)}</Glyph>
              ) : (
                <span className="text-xl font-bold">{c}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
