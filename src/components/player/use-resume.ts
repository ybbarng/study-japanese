"use client";

import { type RefObject, useEffect } from "react";
import type { Track } from "@/lib/player/queue";
import {
  followTarget,
  mergeResume,
  resumeKey,
  sameResume,
} from "@/lib/player/resume";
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

/** 서버와 맞춘다. 이 기기 기록이 바뀌었으면 true */
async function syncOnce(): Promise<boolean> {
  const synced = await syncResume(useResume.getState().doc);
  // 맞추는 사이 이 기기에서 새로 남긴 자리는 지킨다(합친 문서보다 늦은 기록이 있으면 다음에 다시 맞춘다)
  const latest = useResume.getState();
  const next = mergeResume(latest.doc, synced, Date.now());
  // 같은 내용으로 바꾸면 다시 맞추기를 불러 끝없이 돈다
  if (sameResume(next, latest.doc)) return false;
  latest.replace(next);
  return true;
}

/**
 * 멈춰 있는 지금 트랙을 다른 기기가 남긴 자리로 옮긴다. PC에 트랙을 올려 둔 채 폰으로 더 듣고 돌아와
 * 재생을 누르면 폰에서 멈춘 자리부터 이어지게. 이 기기가 남긴 자리(지금 위치와 같다)면 그대로 둔다.
 */
function followOtherDevice(a: HTMLAudioElement) {
  const st = usePlayer.getState();
  const t = currentTrack(st);
  if (!playsTrack(a, t) || !a.paused || a.seeking) return;
  const raw = useResume.getState().doc.entries[resumeKey(t)];
  const pending = st.startAt?.token === st.loadToken ? st.startAt.sec : 0;
  const loaded = a.readyState >= 1;
  const target = followTarget(
    raw,
    loaded ? a.currentTime : pending,
    loaded ? a.duration : (raw?.durationSec ?? Number.NaN),
  );
  if (target === null) return;
  usePlayer.setState({
    startAt:
      target > 0 ? { sec: target, token: st.loadToken, resumed: true } : null,
  });
  const go = () => {
    a.currentTime = target;
  };
  if (a.readyState >= 1) go();
  else a.addEventListener("loadedmetadata", go, { once: true });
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

    const sync = async () => {
      if (await syncOnce()) followOtherDevice(a);
    };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubResume = useResume.subscribe((st, prev) => {
      if (st.doc === prev.doc) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void sync(), SYNC_DEBOUNCE_MS);
    });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") save();
      void sync();
    };

    a.addEventListener("pause", save);
    a.addEventListener("ended", save);
    a.addEventListener("timeupdate", onTime);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    void sync();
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
