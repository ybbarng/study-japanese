"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AbLoop } from "./ab-loop";
import type { CueLoop } from "./cue-loop";
import type { RepeatMode, Track } from "./queue";
import { resumeStartFor } from "./resume-store";

// 사이트 전체에 재생기는 하나다(GlobalPlayer). 화면은 이 상태만 바꾸고, <audio>는 GlobalPlayer가 쥔다.

interface PlayerState {
  queue: Track[];
  index: number;
  /** 사용자가 원하는 상태(재생/멈춤). 실제 <audio> 상태는 GlobalPlayer가 맞춘다 */
  wantPlaying: boolean;
  /** 트랙을 바꾸거나 처음부터 다시 틀 때 올라간다 */
  loadToken: number;
  rate: number;
  repeat: RepeatMode;
  shadowGap: boolean;
  expanded: boolean;
  /** 이 위치(초)로 옮겨 달라는 요청. token이 바뀔 때마다 GlobalPlayer가 따른다 */
  seekRequest: { sec: number; token: number; at: number } | null;
  /**
   * 트랙을 올릴 때 처음 자리(초). token이 지금 loadToken과 같을 때만 GlobalPlayer가 따른다.
   * 올린 뒤 seekTo로 옮기면 같은 트랙을 다시 올릴 때 옮긴 자리가 새로 불러오기에 지워졌다
   */
  startAt: { sec: number; token: number; resumed?: boolean } | null;
  /** 한 문장 반복 중인 자막 구간(저장하지 않는다) */
  cueLoop: CueLoop | null;
  /** A–B 구간 반복(저장하지 않는다). 한 문장 반복과 함께 걸리지 않는다 */
  abLoop: AbLoop | null;
  setAbLoop: (loop: AbLoop | null) => void;

  setCueLoop: (loop: CueLoop | null) => void;
  /** 대기열을 새로 올려 start번째 트랙부터 튼다. fromSec를 주면 그 트랙의 그 자리부터 */
  playQueue: (tracks: Track[], start?: number, fromSec?: number) => void;
  /** 대기열을 바꿔 두기만 한다(소리 없음). 재생을 누르면 start번째 트랙을 멈췄던 자리부터 튼다 */
  ready: (tracks: Track[], start: number) => void;
  /** 지금 트랙의 그 위치부터 재생(자막 줄을 눌러 다시 듣기) */
  seekTo: (sec: number) => void;
  jump: (index: number) => void;
  restart: () => void;
  setPlaying: (playing: boolean) => void;
  /** 대기열 끝까지 다 들어 저절로 멈췄는지(저장하지 않는다). 사용자가 멈춘 것과 갈라 "듣기 끝"을 알린다 */
  finished: boolean;
  finish: () => void;
  setRate: (rate: number) => void;
  setRepeat: (repeat: RepeatMode) => void;
  setShadowGap: (on: boolean) => void;
  setExpanded: (on: boolean) => void;
  stop: () => void;
}

export const usePlayer = create<PlayerState>()(
  persist(
    (set) => ({
      queue: [],
      index: 0,
      wantPlaying: false,
      loadToken: 0,
      rate: 1,
      repeat: "off",
      shadowGap: false,
      expanded: false,
      seekRequest: null,
      startAt: null,
      cueLoop: null,
      abLoop: null,

      setCueLoop: (cueLoop) =>
        set(cueLoop ? { cueLoop, abLoop: null } : { cueLoop }),
      setAbLoop: (abLoop) =>
        set(abLoop ? { abLoop, cueLoop: null } : { abLoop }),
      seekTo: (sec) =>
        set((s) => ({
          seekRequest: {
            sec,
            token: (s.seekRequest?.token ?? 0) + 1,
            // "이 문장 반복"이 방금 누른 줄을 잡도록 언제 옮겼는지도 둔다
            at: Date.now(),
          },
          wantPlaying: true,
          finished: false,
        })),

      // 자리를 정하지 않고 트랙을 열면(재생 카드·다음 트랙) 멈췄던 자리에서 이어 튼다(이어 듣기)
      playQueue: (tracks, start = 0, fromSec) =>
        set((s) => ({
          queue: tracks,
          index: start,
          wantPlaying: true,
          finished: false,
          loadToken: s.loadToken + 1,
          startAt:
            fromSec !== undefined
              ? fromSec > 0
                ? { sec: fromSec, token: s.loadToken + 1 }
                : null
              : resumeAt(tracks[start], s.loadToken + 1),
        })),
      ready: (tracks, start) =>
        set((s) => ({
          queue: tracks,
          index: start,
          wantPlaying: false,
          finished: false,
          // 재생기가 앞 트랙을 내리게 한다. 처음 자리는 틀 때(jump) 정한다
          loadToken: s.loadToken + 1,
          startAt: null,
          cueLoop: null,
          abLoop: null,
        })),
      jump: (index) =>
        set((s) => ({
          index,
          wantPlaying: true,
          finished: false,
          loadToken: s.loadToken + 1,
          startAt: resumeAt(s.queue[index], s.loadToken + 1),
        })),
      restart: () =>
        set((s) => ({
          wantPlaying: true,
          finished: false,
          loadToken: s.loadToken + 1,
        })),
      finished: false,
      finish: () => set({ wantPlaying: false, finished: true }),
      setPlaying: (wantPlaying) =>
        set(wantPlaying ? { wantPlaying, finished: false } : { wantPlaying }),
      setRate: (rate) => set({ rate }),
      setRepeat: (repeat) => set({ repeat }),
      setShadowGap: (shadowGap) => set({ shadowGap }),
      setExpanded: (expanded) => set({ expanded }),
      stop: () =>
        set({
          queue: [],
          index: 0,
          wantPlaying: false,
          finished: false,
          expanded: false,
        }),
    }),
    {
      name: "sj-player",
      // 다시 열었을 때 대기열과 설정은 남기되 저절로 재생하지는 않는다
      partialize: (s) => ({
        queue: s.queue,
        index: s.index,
        rate: s.rate,
        repeat: s.repeat,
        shadowGap: s.shadowGap,
      }),
    },
  ),
);

function resumeAt(
  track: Track | undefined,
  token: number,
): PlayerState["startAt"] {
  const sec = resumeStartFor(track);
  return sec === null ? null : { sec, token, resumed: true };
}

export function currentTrack(
  s: Pick<PlayerState, "queue" | "index">,
): Track | undefined {
  return s.queue[s.index];
}
