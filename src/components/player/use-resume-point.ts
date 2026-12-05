"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  type ResumeEntry,
  type ResumeTrack,
  resumePoint,
  startSecOf,
} from "@/lib/player/resume";
import { useResume } from "@/lib/player/resume-store";
import { clock } from "@/lib/player/time";

// 화면(강 화면 재생 카드·첫 화면)이 이어 들을 자리를 보이는 데 쓰는 것들.

const noop = () => () => {};

/** 서버 렌더·첫 수화 때는 false. 기기 저장 값을 읽는 화면이 서버 값과 어긋나지 않게 */
function useMounted(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/** 이 트랙에 남은 이어 들을 자리. 없거나 아직 기기 값을 읽기 전이면 null */
export function useResumePoint(track: ResumeTrack | null): ResumeEntry | null {
  const mounted = useMounted();
  const entry = useResume((s) => (track ? resumePoint(s.doc, track) : null));
  return mounted ? entry : null;
}

/** "3:09부터 이어 듣기"(이어서 틀 때 실제로 시작하는 자리로 적는다) */
export function resumeLabel(entry: ResumeEntry): string {
  return `${clock(startSecOf(entry))}부터 이어 듣기`;
}

/**
 * 최근에 멈춘 트랙들(늦게 멈춘 것부터). 첫 화면 "이어 듣기"에 쓴다.
 * 트랙 정보(제목·src)는 화면이 book·item으로 찾아 붙인다.
 */
export function useRecentResumes(limit = 3): ResumeEntry[] {
  const mounted = useMounted();
  const doc = useResume((s) => s.doc);
  return useMemo(() => {
    if (!mounted) return [];
    return Object.values(doc.entries)
      .filter((e) => !e.cleared)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit);
  }, [doc, limit, mounted]);
}
