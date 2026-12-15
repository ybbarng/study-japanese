"use client";

import { useEffect, useRef, useState } from "react";
import type { CardId } from "@/lib/kana/data";
import type { StepPos } from "@/lib/kana/lesson-draft";
import type { Question } from "@/lib/kana/quiz";
import { useKanaStore } from "@/lib/kana/store";
import { type QuizResult, QuizRunner } from "./quiz-runner";

export interface CheckResult {
  total: number;
  correct: number;
  ms: number;
  missed: CardId[];
}

/**
 * 시간 재는 점검. 틀린 문제를 다시 내지 않고(점검이므로) 첫 문제부터 마지막 답까지 시간을 잰다.
 * 문제마다 간격 반복에 적는다: 틀린 글자는 상자 0(10분 뒤 다시)으로 돌아간다.
 */
export function CheckRunner({
  questions,
  onDone,
  onProgress,
  start,
  onPos,
}: {
  questions: Question[];
  onDone: (r: CheckResult) => void;
  onProgress?: (f: number) => void;
  /** 멈췄던 문제(lesson-draft.ts). 시간은 멈춘 동안을 빼고 거기까지 걸린 시간에 이어 잰다 */
  start?: StepPos;
  onPos?: (pos: StepPos) => void;
}) {
  const answer = useKanaStore((st) => st.answer);
  const [before] = useState(start?.ms ?? 0);
  const [mountedAt] = useState(() => Date.now());
  const started = useRef(mountedAt - before);
  const [sec, setSec] = useState(Math.floor(before / 1000));

  useEffect(() => {
    const t = setInterval(
      () => setSec(Math.floor((Date.now() - started.current) / 1000)),
      500,
    );
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-1 flex-col">
      <p className="pt-1 text-center font-mono text-sm text-ink-soft">
        <span className="sr-only">걸린 시간 </span>⏱ {Math.floor(sec / 60)}:
        {String(sec % 60).padStart(2, "0")}
      </p>
      <QuizRunner
        questions={questions}
        retry={false}
        onAnswer={(id, ok, picked) => answer(id, ok, picked)}
        onProgress={onProgress}
        start={start}
        onPos={(pos) => onPos?.({ ...pos, ms: Date.now() - started.current })}
        onDone={(r: QuizResult) =>
          onDone({
            total: r.total,
            correct: r.correct,
            ms: Date.now() - started.current,
            missed: r.missed,
          })
        }
      />
    </div>
  );
}
