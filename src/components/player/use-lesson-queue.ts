"use client";

import { useEffect, useRef } from "react";
import { hasTrack, type Track } from "@/lib/player/queue";
import { currentTrack, usePlayer } from "@/lib/player/store";

/**
 * 강 화면을 열었는데 재생기에 다른 강이 멈춘 채 남아 있으면 이 강 파일로 바꿔 둔다(소리는 내지 않는다).
 * 그대로 두면 3강 화면에서 재생을 눌렀을 때 앞서 듣던 2강 마지막 파일이 나온다.
 * 다른 강이 소리 나고 있으면 끊지 않고, 끝까지 가서 저절로 멈춘 뒤에 바꾼다. 그것이 바로 앞 강이면 이 강으로 이어 튼다.
 */
export function useLessonQueue(tracks: Track[], startIndex: () => number) {
  const finished = usePlayer((s) => s.finished);
  const latest = useRef({ tracks, startIndex });
  latest.current = { tracks, startIndex };
  const lesson = tracks[0] ? `${tracks[0].book}/${tracks[0].item}` : null;
  // 이 화면에서 다른 강을 듣다 멈춘 것은 이어 들으려는 것일 수 있어, 멈춘 것은 들어올 때만 본다
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const entering = opened.current !== lesson;
    opened.current = lesson;
    if (!lesson || (!entering && !finished)) return;
    const { tracks, startIndex } = latest.current;
    const st = usePlayer.getState();
    const track = currentTrack(st);
    if (!track || st.wantPlaying || hasTrack(tracks, track)) return;
    // 바로 앞 강을 이 화면에서 끝까지 들었으면 이 강으로 이어 튼다
    const follows =
      !entering &&
      track.part?.next !== undefined &&
      track.book === tracks[0].book &&
      track.part.next.label === tracks[0].part?.lesson;
    if (follows) st.playQueue(tracks, startIndex());
    else st.ready(tracks, startIndex());
  }, [lesson, finished]);
}
