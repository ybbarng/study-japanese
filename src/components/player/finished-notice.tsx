"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Track } from "@/lib/player/queue";
import { currentTrack, usePlayer } from "@/lib/player/store";

/**
 * 틀어 둔 것을 끝까지 다 들어 저절로 멈췄을 때: 고장이 아니라 끝났다는 것과 다음에 할 일을 알린다.
 * 원본 오디오에는 마무리 말이 없어 마지막 답 뒤에 그냥 조용해진다.
 */
export function FinishedNotice({
  lessonTracks,
  className,
}: {
  /** 이 강의 파일 전부(강 화면에서만 안다). 한 코너만 틀었을 때 이어 들을 것을 정한다 */
  lessonTracks?: Track[];
  className?: string;
}) {
  const finished = usePlayer((s) => s.finished);
  const track = usePlayer((s) => currentTrack(s));
  const playQueue = usePlayer((s) => s.playQueue);
  const setExpanded = usePlayer((s) => s.setExpanded);
  const part = track?.part;
  if (!finished || !track || !part) return null;

  const last = part.index === part.secs.length - 1;
  const at = lessonTracks?.findIndex(
    (t) => t.book === track.book && t.item === track.item,
  );
  const following =
    !last && lessonTracks && at !== undefined && at >= 0
      ? lessonTracks[at + 1]
      : undefined;
  const button = "rounded-full px-4 py-2 text-sm active:opacity-80";
  return (
    <div
      role="status"
      data-finished
      className={cn("rounded-2xl bg-bg-sunken p-4", className)}
    >
      <p className="font-medium">
        {last ? `${part.lesson} 듣기 끝` : `${track.title} 끝`}
      </p>
      <p className="mt-0.5 text-sm text-ink-soft">
        {last
          ? `오디오 ${part.secs.length}개를 끝까지 들었어요.`
          : `오디오 ${part.secs.length}개 중 ${part.index + 1}번째까지 들었어요.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {last && part.next ? (
          <Link
            href={part.next.href}
            onClick={() => setExpanded(false)}
            className={cn(button, "bg-accent text-white")}
          >
            다음: {part.next.label} →
          </Link>
        ) : null}
        {following && lessonTracks && at !== undefined ? (
          <button
            type="button"
            onClick={() => playQueue(lessonTracks, at + 1)}
            className={cn(button, "bg-accent text-white")}
          >
            이어서: {following.title}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => playQueue([track], 0, 0)}
          className={cn(button, "border border-line")}
        >
          {last ? "마지막 것 다시 듣기" : "다시 듣기"}
        </button>
      </div>
    </div>
  );
}
