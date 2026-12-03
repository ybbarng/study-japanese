"use client";

import { useCallback } from "react";
import { lineAt, seekPoint } from "@/lib/appendix/follow";
import type { AppendixLine } from "@/lib/appendix/schema";
import { usePositionOf } from "@/lib/player/clock";
import type { Track } from "@/lib/player/queue";
import { currentTrack, usePlayer } from "@/lib/player/store";

/**
 * 부록 오디오 하나와 사이트 재생기를 잇는다: 지금 줄, 처음부터 틀기·멈추기, 줄 눌러 그 자리부터.
 * 다른 오디오가 올라 있으면 이 오디오를 올리면서 그 자리부터 튼다.
 */
export function useAppendixPlayback(track: Track, lines: AppendixLine[]) {
  const pos = usePositionOf(track.book, track.item);
  const loaded = usePlayer((s) => {
    const t = currentTrack(s);
    return t?.book === track.book && t.item === track.item;
  });
  const wantPlaying = usePlayer((s) => s.wantPlaying);
  const at = pos === null ? -1 : lineAt(lines, pos);

  const toggle = useCallback(() => {
    const st = usePlayer.getState();
    const cur = currentTrack(st);
    if (cur?.book === track.book && cur.item === track.item)
      st.setPlaying(!st.wantPlaying);
    else st.playQueue([track], 0);
  }, [track]);

  const playLine = useCallback(
    (i: number) => {
      const line = lines[i];
      if (!line) return;
      const st = usePlayer.getState();
      const cur = currentTrack(st);
      const sec = seekPoint(line);
      if (cur?.book === track.book && cur.item === track.item) st.seekTo(sec);
      else st.playQueue([track], 0, sec);
    },
    [lines, track],
  );

  return { pos, at, playing: loaded && wantPlaying, toggle, playLine };
}
