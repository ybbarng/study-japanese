"use client";

import { useEffect, useRef, useState } from "react";
import { useChoiceKeys } from "@/components/keyboard/key-input";
import { type CardId, cardChar, getSound, parseCardId } from "@/lib/kana/data";
import { type StepPos, withRetries } from "@/lib/kana/lesson-draft";
import type { Question } from "@/lib/kana/quiz";
import { playSound } from "./audio";
import s from "./kana.module.css";
import { ChoiceKey, cn, Glyph, PrimaryButton, SoundButton } from "./ui";

export interface QuizResult {
  correct: number;
  total: number;
  bestCombo: number;
  missed: CardId[];
}

/**
 * 4지선다 문제를 차례로 낸다. 틀린 문제는 끝에 한 번 더 낸다.
 * 답할 때마다 `onAnswer`(간격 반복 기록용)를 부른다.
 */
export function QuizRunner({
  questions,
  onAnswer,
  onDone,
  onProgress,
  retry = true,
  start,
  onPos,
}: {
  questions: Question[];
  /** `picked`는 학습자가 고른 보기(헷갈린 짝 기록용) */
  onAnswer: (id: CardId, correct: boolean, picked: CardId) => void;
  /** 거짓이면 틀린 문제를 끝에 다시 내지 않는다(주간 점검) */
  retry?: boolean;
  onDone: (r: QuizResult) => void;
  onProgress?: (fraction: number) => void;
  /** 멈췄던 자리(lesson-draft.ts). 있으면 그 문제부터 */
  start?: StepPos;
  /** 답할 때마다 다음에 할 자리. 답한 문제를 다시 풀지 않게 넘어가기 전에 부른다 */
  onPos?: (pos: StepPos) => void;
}) {
  const [queue, setQueue] = useState(() =>
    withRetries(questions, start?.retry ?? []),
  );
  const [index, setIndex] = useState(start?.i ?? 0);
  const [picked, setPicked] = useState<CardId | null>(null);
  const [combo, setCombo] = useState(start?.combo ?? 0);
  const [showText, setShowText] = useState(false);
  const stats = useRef({
    correct: start?.correct ?? 0,
    bestCombo: start?.bestCombo ?? 0,
    missed: new Set<CardId>(start?.missed),
  });
  /** 끝에 다시 내는 문제의 원래 차례. 줄의 questions.length번째부터 차례로 붙는다 */
  const retries = useRef<number[]>([...(start?.retry ?? [])]);
  const isRetry = index >= questions.length;

  const q = queue[index];
  const answered = picked !== null;
  const isRight = picked === q?.answer;

  useEffect(() => {
    onProgress?.(index / queue.length);
  }, [index, queue.length, onProgress]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 문제가 바뀔 때마다 처음 상태로
  useEffect(() => {
    setShowText(false);
  }, [index]);

  // PC: 1~4 키로 고른다. 틀린 뒤에는 "다음" 단추에 초점을 두어 Enter로 넘긴다
  const nextRef = useRef<HTMLButtonElement>(null);
  useChoiceKeys(
    q?.choices.length ?? 0,
    (i) => {
      const c = q?.choices[i];
      if (c) pick(c);
    },
    !!q && !answered,
  );
  useEffect(() => {
    if (answered && !isRight) nextRef.current?.focus({ preventScroll: true });
  }, [answered, isRight]);

  const finish = () =>
    onDone({
      correct: stats.current.correct,
      total: questions.length,
      bestCombo: stats.current.bestCombo,
      missed: [...stats.current.missed],
    });

  // 마지막 문제를 답하고 넘어가기 전에 닫았다가 이어 하면 더 낼 문제가 없다. 바로 다음 단계로
  const nothingLeft = useRef(!q);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 처음 그릴 때 한 번만
  useEffect(() => {
    if (!nothingLeft.current) return;
    nothingLeft.current = false;
    finish();
  }, []);

  if (!q) return null;
  const { soundId } = parseCardId(q.answer);

  const next = () => {
    if (index + 1 >= queue.length) {
      finish();
      return;
    }
    setPicked(null);
    setIndex(index + 1);
  };

  const pick = (c: CardId) => {
    if (answered) return;
    setPicked(c);
    const ok = c === q.answer;
    onAnswer(q.answer, ok, c);
    const nextCombo = ok ? combo + 1 : 0;
    setCombo(nextCombo);
    if (ok) {
      // 다시 낸 문제를 맞힌 것은 첫 시도 정답 수에 넣지 않는다
      if (!isRetry) stats.current.correct += 1;
      stats.current.bestCombo = Math.max(stats.current.bestCombo, nextCombo);
      if (q.kind === "char-to-sound") void playSound(soundId);
      setTimeout(next, 650);
    } else {
      stats.current.missed.add(q.answer);
      // 틀린 문제는 끝에 한 번 더(다시 낸 문제를 또 틀려도 더 붙이지 않는다. 그 글자는 복습에 먼저 나온다)
      if (retry && !isRetry) {
        retries.current.push(index);
        setQueue(withRetries(questions, retries.current));
      }
      void playSound(soundId);
    }
    onPos?.({
      i: index + 1,
      correct: stats.current.correct,
      combo: nextCombo,
      bestCombo: stats.current.bestCombo,
      missed: [...stats.current.missed],
      retry: [...retries.current],
    });
  };

  const choiceLabel = (c: CardId) => {
    if (q.kind === "sound-to-char")
      return <Glyph className="text-5xl">{cardChar(c)}</Glyph>;
    const sd = getSound(parseCardId(c).soundId);
    return (
      <span className="flex flex-col items-center">
        <span className="text-2xl font-bold">{sd.ko}</span>
        <span className="text-sm text-ink-soft">{sd.romaji}</span>
      </span>
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex h-8 items-center justify-end">
        {combo >= 2 && (
          <span
            key={combo}
            className={cn("text-sm font-bold text-accent", s.pop)}
          >
            {combo} 연속!
          </span>
        )}
      </div>
      <div
        key={index}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-4",
          s.enter,
        )}
      >
        {q.kind === "sound-to-char" ? (
          <>
            <p className="text-sm text-ink-soft">소리를 듣고 글자를 고르세요</p>
            <SoundButton
              soundId={soundId}
              autoPlay
              size="lg"
              onUnavailable={() => setShowText(true)}
            />
            {showText || answered ? (
              <p className="text-2xl font-bold">
                {getSound(soundId).ko}{" "}
                <span className="text-base text-ink-soft">
                  {getSound(soundId).romaji}
                </span>
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setShowText(true)}
                className="text-sm text-ink-faint underline"
              >
                글로 보기
              </button>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-ink-soft">이 글자의 소리는?</p>
            <Glyph
              className={cn(
                cardChar(q.answer).length > 1 ? "text-[6.5rem]" : "text-[9rem]",
                answered && isRight && s.pop,
                answered && !isRight && s.shake,
              )}
            >
              {cardChar(q.answer)}
            </Glyph>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 pt-4 lg:grid-cols-4">
        {q.choices.map((c, i) => {
          const isAnswer = c === q.answer;
          return (
            <button
              key={c}
              type="button"
              onClick={() => pick(c)}
              className={cn(
                "relative flex h-24 items-center justify-center rounded-2xl border-2 border-transparent bg-bg-raised transition active:scale-95 lg:h-28 lg:hover:border-line",
                answered && isAnswer && cn("border-good bg-good/15", s.pop),
                answered &&
                  c === picked &&
                  !isAnswer &&
                  cn("border-accent bg-accent-soft", s.shake),
                answered && c !== picked && !isAnswer && "opacity-40",
              )}
            >
              <ChoiceKey n={i + 1} />
              {choiceLabel(c)}
            </button>
          );
        })}
      </div>
      <div className="h-20 pt-4">
        {answered && !isRight && (
          <PrimaryButton ref={nextRef} onClick={next}>
            {!retry || isRetry
              ? "다음 (복습에 먼저 나와요)"
              : "다음 (끝에 한 번 더 나와요)"}
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}
