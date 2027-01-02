"use client";

import { Fragment } from "react";
import { KIND_LABEL } from "@/lib/ilmuta/labels";
import { listenOnlyExamples } from "@/lib/ilmuta/steps";
import { exampleTrack } from "@/lib/ilmuta/tracks";
import { usePlayer } from "@/lib/player/store";
import { ExerciseSheet } from "./exercise-sheet";
import type { StepProps } from "./lesson-types";
import { PlayCard } from "./play-card";
import { useNowPlaying, usePlay } from "./use-player-bridge";

const NOTE: Record<string, string> = {
  dialogue: "이 강의 회화를 글 없이 먼저 들어 보기",
  exercise: "책의 연습 문제를 귀로 풀기",
  longReading: "긴 글에 도전하기",
};

/** 글이 없는 코너(-1·-5·-6)는 듣기만. 한 번에 이어 듣기도 */
export function StepListen({ data, listens }: StepProps) {
  const { lesson } = data;
  const play = usePlay();
  const now = useNowPlaying();
  const seekTo = usePlayer((s) => s.seekTo);
  const playQueue = usePlayer((s) => s.playQueue);
  const examples = listenOnlyExamples(lesson);
  const tracks = examples.map((e) => exampleTrack(lesson, e));

  return (
    <div className="space-y-3">
      {examples.map((e, i) => (
        <Fragment key={e.id}>
          <PlayCard
            title={KIND_LABEL[e.kind]}
            note={NOTE[e.kind]}
            durationSec={e.durationSec}
            count={listens[e.id]}
            playing={now.item === e.id && now.playing}
            onPress={() => play(tracks, i)}
          />
          {e.kind === "exercise" ? (
            <ExerciseSheet
              lessonNo={lesson.no}
              item={e.id}
              onListen={(sec) =>
                now.item === e.id ? seekTo(sec) : playQueue(tracks, i, sec)
              }
            />
          ) : null}
        </Fragment>
      ))}
      <p className="px-1 pt-2 text-sm text-ink-faint">
        하나를 틀면 아래 것까지 이어서 나와요.
      </p>
    </div>
  );
}
