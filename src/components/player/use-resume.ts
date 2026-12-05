"use client";

import { type RefObject, useEffect } from "react";
import type { Track } from "@/lib/player/queue";
import { mergeResume, sameResume } from "@/lib/player/resume";
import { useResume } from "@/lib/player/resume-store";
import { syncResume } from "@/lib/player/resume-sync";
import { currentTrack, usePlayer } from "@/lib/player/store";

/** 재생 중 자리를 남기는 간격 */
const SAVE_EVERY_MS = 10_000;
/** 자리가 바뀌고 서버와 맞추기까지 기다리는 시간 */
const SYNC_DEBOUNCE_MS = 4000;

/** <audio>에 지금 이 트랙이 올라 있는지(따라 말하기 무음·트랙을 바꾸는 중이면 아니다) */
function playsTrack(a: HTMLAudioElement, t: Track | undefined): t is Track {
  if (!t || !a.src) return false;
  try {
    return a.src === new URL(t.src, window.location.href).href;
  } catch {
    return false;
  }
}

function recordNow(a: HTMLAudioElement, t: Track | undefined) {
  if (!playsTrack(a, t) || a.readyState < 1 || a.seeking) return;
  const sec = a.ended ? a.duration : a.currentTime;
  useResume.getState().record(t, sec, a.duration);
}

async function syncOnce() {
  const synced = await syncResume(useResume.getState().doc);
  // 맞추는 사이 이 기기에서 새로 남긴 자리는 지킨다(합친 문서보다 늦은 기록이 있으면 다음에 다시 맞춘다)
  const latest = useResume.getState();
  const next = mergeResume(latest.doc, synced, Date.now());
  // 같은 내용으로 바꾸면 다시 맞추기를 불러 끝없이 돈다
  if (!sameResume(next, latest.doc)) latest.replace(next);
}

/**
 * 이어 들을 자리를 남긴다: 멈출 때, 끝날 때, 다른 트랙으로 넘어갈 때, 화면을 숨길 때, 재생 중 10초마다.
 * 관리자면 서버와 맞춘다: 열 때, 자리가 바뀌고 잠시 뒤, 화면을 숨기거나 돌아올 때.
 */
export function useResumeRecorder(
  audioRef: RefObject<HTMLAudioElement | null>,
) {
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const track = () => currentTrack(usePlayer.getState());
    let lastSave = Date.now();
    const save = () => {
      lastSave = Date.now();
      recordNow(a, track());
    };
    const onTime = () => {
      if (Date.now() - lastSave >= SAVE_EVERY_MS) save();
    };
    // 트랙을 바꾸는 그 순간(새 파일을 올리기 전)에 앞 트랙의 자리를 남긴다
    const unsubPlayer = usePlayer.subscribe((st, prev) => {
      if (st.loadToken === prev.loadToken) return;
      recordNow(a, currentTrack(prev));
      lastSave = Date.now();
    });

    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubResume = useResume.subscribe((st, prev) => {
      if (st.doc === prev.doc) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void syncOnce(), SYNC_DEBOUNCE_MS);
    });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
      void syncOnce();
    };

    a.addEventListener("pause", save);
    a.addEventListener("ended", save);
    a.addEventListener("timeupdate", onTime);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    void syncOnce();
    return () => {
      unsubPlayer();
      unsubResume();
      if (timer) clearTimeout(timer);
      a.removeEventListener("pause", save);
      a.removeEventListener("ended", save);
      a.removeEventListener("timeupdate", onTime);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, [audioRef]);
}
