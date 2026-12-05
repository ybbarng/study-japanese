"use client";

import type { Track } from "@/lib/player/queue";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { resumeLabel, useRecentResumes } from "./use-resume-point";

/**
 * 첫 화면 "이어 듣기": 멈춘 자리가 남은 가장 최근 트랙 하나. 누르면 그 자리 조금 앞부터 튼다.
 * 지금 그 트랙이 소리 나고 있으면 감춘다(재생기가 이미 보인다).
 */
export function ResumeHomeCard() {
  const entry = useRecentResumes(5).find((e) => e.src && e.title) ?? null;
  const playing = usePlayer((s) => {
    const t = currentTrack(s);
    return (
      !!entry &&
      s.wantPlaying &&
      t?.book === entry.book &&
      t.item === entry.item
    );
  });
  if (!entry?.src || !entry.title || playing) return null;
  const track: Track = {
    book: entry.book,
    item: entry.item,
    kind: entry.kind,
    src: entry.src,
    title: entry.title,
    ...(entry.subtitle ? { subtitle: entry.subtitle } : {}),
  };

  const play = () => {
    const st = usePlayer.getState();
    const cur = currentTrack(st);
    // 재생기에 이미 올라 있으면 그대로 이어서(대기열을 지우지 않게)
    if (cur?.book === track.book && cur.item === track.item)
      st.setPlaying(true);
    else st.playQueue([track]);
  };

  return (
    <section aria-label="이어 듣기">
      <button
        type="button"
        onClick={play}
        data-resume-home
        className="flex w-full items-center gap-4 rounded-2xl bg-bg-raised p-4 text-left active:opacity-80 lg:hover:bg-bg-sunken"
      >
        <span
          aria-hidden
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent-soft text-lg text-accent"
        >
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-accent">이어 듣기</span>
          <span className="block truncate font-medium">{track.title}</span>
          <span className="block text-sm text-ink-soft">
            {resumeLabel(entry)}
          </span>
        </span>
      </button>
    </section>
  );
}
