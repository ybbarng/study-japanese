"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  clearPosition,
  EMPTY_RESUME,
  parseResumeDoc,
  type ResumeDoc,
  type ResumeTrack,
  recordPosition,
  resumeStart,
} from "./resume";

// 이어 들을 자리를 이 기기에 둔다. 관리자면 ResumeSync가 서버 상태 문서와 맞춘다(다른 기기에서 이어짐).

interface ResumeState {
  doc: ResumeDoc;
  record: (track: ResumeTrack, sec: number, durationSec: number) => void;
  clear: (track: ResumeTrack) => void;
  replace: (doc: ResumeDoc) => void;
}

export const useResume = create<ResumeState>()(
  persist(
    (set) => ({
      doc: EMPTY_RESUME,
      record: (track, sec, durationSec) =>
        set((s) => {
          const doc = recordPosition(
            s.doc,
            track,
            sec,
            durationSec,
            Date.now(),
          );
          return doc === s.doc ? s : { doc };
        }),
      clear: (track) =>
        set((s) => {
          const doc = clearPosition(s.doc, track, Date.now());
          return doc === s.doc ? s : { doc };
        }),
      replace: (doc) => set({ doc }),
    }),
    {
      name: "sj-resume",
      partialize: (s) => ({ doc: s.doc }),
      // 기기에 남은 값의 모양이 틀렸으면 버린다(옛 판·손으로 고친 값)
      merge: (persisted, current) => ({
        ...current,
        doc: parseResumeDoc((persisted as { doc?: unknown } | null)?.doc),
      }),
    },
  ),
);

/** 이 트랙을 처음부터 틀 때 시작할 자리(초). 남은 자리가 없으면 null */
export function resumeStartFor(track: ResumeTrack | undefined): number | null {
  if (!track) return null;
  return resumeStart(useResume.getState().doc, track);
}
