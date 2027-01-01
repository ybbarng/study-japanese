"use client";

import { cn } from "@/lib/cn";
import { KIND_LABEL } from "@/lib/ilmuta/labels";
import { headNote, sentenceNote } from "@/lib/ilmuta/note-marks";
import { groupByPattern } from "@/lib/ilmuta/patterns";
import type { Glossary } from "@/lib/ilmuta/ruby";
import { examplesOf } from "@/lib/ilmuta/steps";
import { exampleTrack } from "@/lib/ilmuta/tracks";
import type { Example } from "@/lib/textbook/schema";
import type { StepProps } from "./lesson-types";
import { useNote } from "./note-follow";
import { PlayCard } from "./play-card";
import {
  type Display,
  SentenceView,
  useSentenceDisplay,
} from "./sentence-display";
import { useNowPlaying, usePlay } from "./use-player-bridge";

/** 문형 머리 아래에 그 문형의 예문. 일본어·읽는 법·뜻을 따로 켜고 끈다 */
export function StepPatterns({ data, listens }: StepProps) {
  const { lesson, glossary } = data;
  const play = usePlay();
  const now = useNowPlaying();
  const { display, chips, isRevealed, reveal } = useSentenceDisplay();

  return (
    <div className="space-y-6">
      {examplesOf(lesson, "patterns").map((example) => (
        <section key={example.id} className="space-y-5">
          <PlayCard
            title={KIND_LABEL[example.kind]}
            note={`문형 ${example.patterns?.length ?? 0}개 · 예문 ${example.sentences.length}개`}
            durationSec={example.durationSec}
            count={listens[example.id]}
            playing={now.item === example.id && now.playing}
            onPress={() => play([exampleTrack(lesson, example)])}
          />
          {chips}
          <PatternGroups
            example={example}
            glossary={glossary}
            display={display}
            isRevealed={isRevealed}
            reveal={reveal}
          />
        </section>
      ))}
    </div>
  );
}

/** 문형별 예문 묶음. 강의나 예문 오디오가 지금 읽는 예문을, 강의가 문형을 설명하는 동안은 그 머리를 강조한다 */
function PatternGroups({
  example,
  glossary,
  display,
  isRevealed,
  reveal,
}: {
  example: Example;
  glossary: Glossary;
  display: Display;
  isRevealed: (key: string) => boolean;
  reveal: (key: string) => void;
}) {
  const { target } = useNote();
  return (
    <div data-follow={example.id} className="space-y-5">
      {groupByPattern(example).map((g) => (
        <article
          key={g.head?.no ?? `loose`}
          className="rounded-2xl bg-bg-raised p-4 lg:p-6"
        >
          {g.head ? (
            <header
              data-note={headNote(example.id, g.head.no)}
              aria-current={
                target === headNote(example.id, g.head.no) ? "true" : undefined
              }
              className={cn(
                "-mx-2 rounded-xl border-b border-line px-2 pb-3 transition-colors lg:-mx-3 lg:px-3",
                target === headNote(example.id, g.head.no) &&
                  "bg-accent-soft ring-1 ring-accent",
              )}
            >
              <p className="text-xs text-accent">문형 {g.head.no}</p>
              <p lang="ja" className="mt-1 font-ja-serif text-2xl lg:text-4xl">
                {g.head.ja}
              </p>
              <p className="text-sm text-ink-soft lg:text-base">{g.head.ko}</p>
            </header>
          ) : null}
          <ul className="mt-3 space-y-2">
            {g.sentences.map((s, i) => {
              const key = `${example.id}-${g.head?.no ?? 0}-${i}`;
              const note = sentenceNote(
                example.id,
                example.sentences.indexOf(s),
              );
              const isCurrent = target === note;
              return (
                <li
                  key={key}
                  data-note={note}
                  aria-current={isCurrent ? "true" : undefined}
                  className={cn(
                    "-mx-2 rounded-xl px-2 py-1 transition-colors lg:-mx-3 lg:px-3",
                    isCurrent && "bg-accent-soft ring-1 ring-accent",
                  )}
                >
                  <SentenceView
                    sentence={s}
                    glossary={glossary}
                    display={display}
                    revealed={isRevealed(key)}
                    onReveal={() => reveal(key)}
                  />
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </div>
  );
}
