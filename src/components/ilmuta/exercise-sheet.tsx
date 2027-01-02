"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranscript } from "@/components/context/use-transcript";
import { Ruby } from "@/components/songs/line-words";
import { cn } from "@/lib/cn";
import { transcriptCues } from "@/lib/context/cues";
import {
  answerNote,
  type ExerciseLine,
  type ExerciseQuestion,
  exerciseSections,
  hasExerciseSheet,
  questionNote,
  sectionNote,
} from "@/lib/ilmuta/exercise";
import { useNote } from "./note-follow";

interface Props {
  lessonNo: number;
  /** 연습 문제 음성(03-5) */
  item: string;
  /** 음성을 그 자리부터 튼다 */
  onListen: (sec: number) => void;
}

/**
 * 연습 문제지. 정답은 가려 두고, 음성이 읽거나 누르면 보인다(먼저 스스로 만들어 본다).
 * 음성을 트는 동안에는 지금 문제를 짚는다.
 */
export function ExerciseSheet({ lessonNo, item, onListen }: Props) {
  const shown = hasExerciseSheet(lessonNo);
  const transcript = useTranscript(shown ? "ilmuta" : undefined, item);
  const sections = useMemo(
    () =>
      shown && transcript ? exerciseSections(transcriptCues(transcript)) : null,
    [shown, transcript],
  );
  const { target } = useNote();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const open = (key: string) =>
    setOpened((s) => (s.has(key) ? s : new Set([...s, key])));

  // 음성이 정답을 읽기 시작한 문제는 열어 둔다. 앞으로 되돌려도 다시 가리지 않는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 짚는 자리가 바뀔 때만 연다
  useEffect(() => {
    if (target) open(target);
  }, [target]);

  if (!sections) return null;
  return (
    <div data-exercise-sheet={item} className="space-y-8 py-4">
      {sections.map((s, i) => {
        const head = sectionNote(item, i);
        return (
          <section key={head} aria-labelledby={head}>
            <h3
              id={head}
              data-note={head}
              aria-current={target === head ? "true" : undefined}
              className={cn(
                "flex gap-2 rounded-xl px-2 py-1 font-medium leading-relaxed transition-colors lg:text-lg",
                target === head && "bg-accent-soft",
              )}
            >
              <span className="text-accent">{i + 1}.</span>
              <span>{s.instruction}</span>
            </h3>
            <ol className="mt-2 space-y-2">
              {s.sample ? (
                <Question
                  label="보기"
                  question={s.sample}
                  note={questionNote(item, i, "sample")}
                  target={target}
                  open
                  onListen={onListen}
                />
              ) : null}
              {s.questions.map((q, k) => {
                const note = questionNote(item, i, k);
                const answer = answerNote(note);
                return (
                  <Question
                    key={note}
                    label={String(k + 1)}
                    question={q}
                    note={note}
                    target={target}
                    open={opened.has(answer)}
                    onOpen={() => open(answer)}
                    onListen={onListen}
                  />
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function Question({
  label,
  question: q,
  note,
  target,
  open,
  onOpen,
  onListen,
}: {
  label: string;
  question: ExerciseQuestion;
  note: string;
  /** 음성이 지금 읽는 자리 */
  target: string | null;
  open: boolean;
  onOpen?: () => void;
  onListen: (sec: number) => void;
}) {
  const answer = answerNote(note);
  return (
    <li
      className={cn(
        "rounded-2xl border bg-bg-raised p-4 transition-colors",
        target === note || target === answer
          ? "border-accent"
          : "border-transparent",
      )}
    >
      <div
        data-note={note}
        aria-current={target === note ? "true" : undefined}
        className="flex items-start gap-3"
      >
        <span className="min-w-6 shrink-0 pt-2 text-sm text-accent">
          {label}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap gap-x-5 gap-y-1">
          {q.given.map((g) => (
            <Line key={`${g.start}-${g.ja?.ja}`} line={g} />
          ))}
        </div>
        <button
          type="button"
          data-play-card
          onClick={() => onListen(q.start)}
          aria-label={`${label} 듣기`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent active:opacity-80"
        >
          ▶
        </button>
      </div>
      <div
        data-note={answer}
        aria-current={target === answer ? "true" : undefined}
        className="mt-3 border-t border-line pt-2 pl-9"
      >
        {open ? (
          <div data-exercise-answer className="space-y-1">
            {q.answers.map((a) => (
              <Line key={`${a.start}-${a.ja?.ja}`} line={a} />
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpen}
            className="w-full rounded-lg py-2 text-left text-sm text-ink-soft active:opacity-80"
          >
            소리 내어 말해 본 뒤 눌러서 정답 보기
          </button>
        )}
      </div>
    </li>
  );
}

/** 일본어와 뜻 한 줄. 뜻만 주는 문제면 뜻만 */
function Line({ line }: { line: ExerciseLine }) {
  return (
    <p>
      {line.ja ? (
        <span
          lang="ja"
          className="block font-ja-serif text-xl leading-loose lg:text-2xl"
        >
          <Ruby segments={line.ja.ruby} showReading />
        </span>
      ) : null}
      <span
        className={cn(
          line.ja ? "block text-sm text-ink-soft" : "text-lg leading-loose",
        )}
      >
        {line.ko}
      </span>
    </p>
  );
}
