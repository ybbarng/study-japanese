"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import { useFollowScroll } from "@/components/context/use-follow-scroll";
import { cn } from "@/lib/cn";
import { transcriptCues } from "@/lib/context/cues";
import type { TextRange } from "@/lib/context/spoken-part";
import { type NotePart, noteTrack, partLabels } from "@/lib/ilmuta/note-marks";
import type { LessonData } from "@/lib/ilmuta/server-data";
import type { StepId } from "@/lib/ilmuta/steps";
import { lectureItem } from "@/lib/ilmuta/tracks";
import { usePlaybackClock } from "@/lib/player/clock";
import { indexAt } from "@/lib/player/follow";
import { usePlayer } from "@/lib/player/store";
import type { Example } from "@/lib/textbook/schema";
import { useLectureStage } from "./lecture-stage";
import { useLessonNow } from "./use-lesson-now";

interface NoteNow {
  /** 재생기에 올라 있는 이 강 음성 */
  item: string | null;
  /** 지금 짚을 글(data-note) */
  target: string | null;
  /** 음성이 비워 둔, 학습자가 말할 대사인지 */
  mine: boolean;
  /** 짚은 대사에 문장이 여럿일 때 지금 말하는 문장의 자리 */
  spoken: TextRange | null;
  /** 소리에서 찾은 바퀴. 받아쓰기가 통째로 어긋난 바퀴는 빠질 수 있다 */
  parts: NotePart[];
  /** 이 음성이 도는 바퀴 이름 전부 */
  labels: string[];
  /** parts에서 지금 몇째 바퀴인지(없으면 -1) */
  part: number;
}

const NoteContext = createContext<NoteNow>({
  item: null,
  target: null,
  mine: false,
  spoken: null,
  parts: [],
  labels: [],
  part: -1,
});

export const useNote = () => useContext(NoteContext);

/** 이 강 음성을 듣는 동안 아래 교재 글의 어디를 짚을지 정하고, 화면이 그 글을 따라가게 한다 */
export function NoteFollow({
  data,
  current,
  children,
}: {
  data: LessonData;
  /** 지금 읽는 구역 */
  current: StepId;
  children: ReactNode;
}) {
  const shown = useLessonNow(data);
  const item = usePlaybackClock((s) =>
    s.book === "ilmuta" && s.item === shown.item ? s.item : null,
  );
  const { marks, parts } = useMemo(
    () =>
      // 틀기 전에는 셈하지 않는다(서버가 그릴 때도)
      noteTrack(
        data.lesson,
        shown.item,
        item && shown.transcript ? transcriptCues(shown.transcript) : [],
      ),
    [data.lesson, item, shown.item, shown.transcript],
  );
  const at = usePlaybackClock((s) => (item ? indexAt(marks, s.pos) : -1));
  const part = usePlaybackClock((s) => (item ? indexAt(parts, s.pos) : -1));
  const target = marks[at]?.target ?? null;
  const mine = marks[at]?.mine ?? false;
  const spoken = marks[at]?.spoken ?? null;
  const staged =
    useLectureStage((s) => s.visible) && item === lectureItem(data.lesson.no);
  const { away, rejoin } = useFollowScroll(target, {
    rest: staged,
    atStart: current === "lecture",
  });
  const labels = useMemo(() => {
    const example = data.lesson.examples.find((e) => e.id === item);
    return example ? partLabels(example) : [];
  }, [data.lesson, item]);
  const value = useMemo(
    () => ({ item, target, mine, spoken, parts, labels, part }),
    [item, target, mine, spoken, parts, labels, part],
  );
  return (
    <NoteContext.Provider value={value}>
      {children}
      {away && target ? (
        <button
          type="button"
          onClick={rejoin}
          className="fixed bottom-[max(env(safe-area-inset-bottom),1.25rem)] left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-4 py-2.5 text-sm text-white shadow-lg active:opacity-80"
        >
          {away === "up" ? "↑" : "↓"} 지금 나오는 곳으로
        </button>
      ) : null}
    </NoteContext.Provider>
  );
}

/** "4/5 따라 말하기". 바퀴가 없는 음성이면 null */
export function usePartText(): string | null {
  const { parts, part, labels } = useNote();
  if (part < 0) return null;
  const { label } = parts[part];
  return `${labels.indexOf(label) + 1}/${labels.length} ${label}`;
}

/** 짚은 대사에 붙이는 표: 같은 글로 되돌아와도 몇째 바퀴인지, 내가 말할 차례인지 안다 */
export function NoteTag() {
  const { mine } = useNote();
  const text = usePartText();
  if (!text) return null;
  return (
    <span
      data-note-tag
      className="mb-1 flex items-center gap-1.5 whitespace-nowrap px-1 text-xs text-accent"
    >
      {mine ? (
        <span className="rounded-full bg-accent px-2 py-0.5 text-white">
          내 차례
        </span>
      ) : null}
      {text}
    </span>
  );
}

/** 회화 음성이 같은 대본을 어떤 차례로 되풀이하는지. 듣는 중이면 지금 바퀴를 짚고, 누르면 그 바퀴로 간다 */
export function PartSteps({ example }: { example: Example }) {
  const { item, parts, part } = useNote();
  const seekTo = usePlayer((s) => s.seekTo);
  const labels = partLabels(example);
  const loaded = item === example.id;
  if (labels.length === 0) return null;
  return (
    <ol
      data-part-steps={example.id}
      className="flex flex-wrap gap-1.5 text-xs"
      aria-label="음성이 나오는 차례"
    >
      {labels.map((label, i) => {
        const found = loaded ? parts.find((p) => p.label === label) : undefined;
        const now = !!found && found === parts[part];
        return (
          <li key={label} aria-current={now ? "step" : undefined}>
            <button
              type="button"
              disabled={!found}
              onClick={() => found && seekTo(found.start)}
              className={cn(
                "rounded-full px-2.5 py-1",
                now ? "bg-accent text-white" : "bg-bg-sunken text-ink-soft",
              )}
            >
              {i + 1}. {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
