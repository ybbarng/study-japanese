"use client";

import type { ReactNode } from "react";
import { ScenePicture } from "@/components/pictures/scene-picture";
import { WordPicture } from "@/components/pictures/word-picture";
import { useWordTap } from "@/components/word-tap/word-tap-provider";
import { cn } from "@/lib/cn";
import {
  conversationScripts,
  type Script,
  speakerSides,
} from "@/lib/ilmuta/conversation";
import { sentenceNote, wordNote } from "@/lib/ilmuta/note-marks";
import { exampleTrack } from "@/lib/ilmuta/tracks";
import type { Example, Sentence } from "@/lib/textbook/schema";
import { speakerRuby } from "@/lib/word-tap/speaker";
import type { StepProps } from "./lesson-types";
import { NoteTag, PartSteps, useNote } from "./note-follow";
import { PlayCard } from "./play-card";
import { RubyText } from "./ruby-text";
import { SentenceView, useSentenceDisplay } from "./sentence-display";
import { useNowPlaying, usePlay } from "./use-player-bridge";

const AUDIO_NOTE: Partial<Record<Example["kind"], string>> = {
  conversationBasic: "천천히, 풀이와 함께",
  conversationAdvanced: "자연스러운 속도",
};

/** 회화: 말하는 사람별 말풍선. 틀면 재생 화면에도 대본이 크게 뜬다 */
export function StepConversation({ data, listens }: StepProps) {
  const { lesson, glossary } = data;
  const play = usePlay();
  const now = useNowPlaying();
  const { spoken } = useNote();
  const { display, chips, isRevealed, reveal } = useSentenceDisplay();

  return (
    <div className="space-y-6">
      <ScenePicture
        book="ilmuta"
        lessonNo={lesson.no}
        className="mx-auto max-w-md lg:max-w-lg"
      />
      {conversationScripts(lesson).map((script, si) => {
        const sides = speakerSides(script.sentences);
        return (
          <section key={script.examples[0].id} className="space-y-4">
            <div className="space-y-2 lg:grid lg:grid-cols-2 lg:gap-3 lg:space-y-0">
              {script.examples.map((e) => (
                <div key={e.id} className="space-y-2">
                  <PlayCard
                    title={
                      e.kind === "conversationBasic"
                        ? "회화 Basic"
                        : "회화 Advanced"
                    }
                    note={AUDIO_NOTE[e.kind]}
                    durationSec={e.durationSec}
                    count={listens[e.id]}
                    playing={now.item === e.id && now.playing}
                    onPress={() => play([exampleTrack(lesson, e)])}
                  />
                  <PartSteps example={e} />
                </div>
              ))}
            </div>
            {si === 0 && lesson.conversationWords?.length ? (
              <ConversationWords
                id={script.examples[0].id}
                words={lesson.conversationWords}
              />
            ) : null}
            {si === 0 ? chips : null}
            <ScriptBubbles
              script={script}
              render={(s, i, turn) => {
                const key = sentenceNote(script.examples[0].id, i);
                const side = s.speaker ? sides.get(s.speaker) : "left";
                return (
                  <li
                    key={key}
                    data-note={key}
                    aria-current={turn ? "true" : undefined}
                    className={cn(
                      "flex flex-col",
                      side === "right" ? "items-end" : "items-start",
                    )}
                  >
                    {/* 표는 이름 줄 안에 넣는다. 줄을 따로 두면 대사가 바뀔 때마다 아래 글이 들썩인다 */}
                    <div
                      className={cn(
                        "flex items-center",
                        side === "right" && "flex-row-reverse",
                      )}
                    >
                      {s.speaker ? (
                        <SpeakerTag
                          speaker={s.speaker}
                          sentences={script.sentences}
                          showReading={display.reading}
                        />
                      ) : null}
                      {turn ? <NoteTag /> : null}
                    </div>
                    <div
                      className={cn(
                        "max-w-[85%] rounded-2xl px-4 py-3 transition-shadow lg:max-w-[75%] lg:px-6 lg:py-4",
                        side === "right"
                          ? "rounded-tr-sm bg-accent-soft"
                          : "rounded-tl-sm bg-bg-raised",
                        turn === "heard" && "ring-2 ring-accent",
                        turn === "mine" &&
                          "outline-2 outline-accent outline-dashed",
                      )}
                    >
                      <SentenceView
                        sentence={s}
                        glossary={glossary}
                        display={display}
                        revealed={isRevealed(key)}
                        onReveal={() => reveal(key)}
                        size="md"
                        splitParts
                        spoken={turn ? spoken : null}
                      />
                    </div>
                  </li>
                );
              }}
            />
          </section>
        );
      })}
    </div>
  );
}

/** 말하는 사람 이름표. 대사 안에서 그 이름을 부른 낱말 분석이 있으면 읽는 법을 단다 */
function SpeakerTag({
  speaker,
  sentences,
  showReading,
}: {
  speaker: string;
  sentences: Sentence[];
  showReading: boolean;
}) {
  const tap = useWordTap();
  const segments = tap
    ? speakerRuby(
        speaker,
        sentences.map((s) => tap.tokensOf(s.ja)),
      )
    : [{ text: speaker }];
  return (
    <span lang="ja" className="mb-1 px-2 text-xs leading-loose text-ink-faint">
      {segments.map((seg, i) => (
        <RubyText
          // biome-ignore lint/suspicious/noArrayIndexKey: 이름표 마디 차례가 곧 열쇠다
          key={i}
          text={seg.text}
          reading={seg.reading}
          showReading={showReading}
          className="[&_rt]:text-[0.7em]"
        />
      ))}
    </span>
  );
}

/** 대본 말풍선 목록. 이 대본을 읽는 오디오(Basic·Advanced)를 틀면 지금 대사가 강조된다 */
function ScriptBubbles({
  script,
  render,
}: {
  script: Script;
  render: (
    s: Sentence,
    i: number,
    /** 지금 대사인지, 학습자가 말할 차례인지 */
    now: "heard" | "mine" | null,
  ) => ReactNode;
}) {
  const { target, mine } = useNote();
  const id = script.examples[0].id;
  return (
    <ol data-follow={id} className="space-y-3">
      {script.sentences.map((s, i) =>
        render(
          s,
          i,
          target === sentenceNote(id, i) ? (mine ? "mine" : "heard") : null,
        ),
      )}
    </ol>
  );
}

/** 회화 오디오가 맨 먼저 읽어 주는 새 낱말. 읽는 동안 그 낱말을 강조한다 */
function ConversationWords({ id, words }: { id: string; words: Sentence[] }) {
  const { target } = useNote();
  return (
    <section>
      <h3 className="text-sm text-ink-faint">회화에 나온 낱말</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {words.map((w, i) => {
          const isCurrent = target === wordNote(id, i);
          return (
            <li
              key={w.ja}
              data-word={w.ja}
              data-note={wordNote(id, i)}
              aria-current={isCurrent ? "true" : undefined}
              className={cn(
                "rounded-xl px-3 py-2 text-center transition-colors",
                isCurrent
                  ? "bg-accent-soft ring-2 ring-accent"
                  : "bg-bg-raised",
              )}
            >
              <WordPicture ja={w.ja} size={40} className="mx-auto block" />
              <RubyText
                text={w.ja}
                reading={w.reading}
                className="block text-lg leading-loose"
              />
              <span className="block text-xs text-ink-soft">{w.ko}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
