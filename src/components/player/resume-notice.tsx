"use client";

import { useEffect, useState } from "react";
import { useResume } from "@/lib/player/resume-store";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { clock } from "@/lib/player/time";

/** "처음부터" 단추를 보이는 시간 */
const SHOW_MS = 8000;

/**
 * 트랙을 멈췄던 자리에서 이어 틀었을 때 잠깐 "3:09부터 이어 들어요 · 처음부터"를 띄운다.
 * 사용자가 자막 줄 등으로 다른 자리로 옮기거나 트랙이 바뀌면 바로 감춘다.
 */
export function ResumeNotice() {
  const loadToken = usePlayer((s) => s.loadToken);
  const startAt = usePlayer((s) => s.startAt);
  const seekToken = usePlayer((s) => s.seekRequest?.token ?? 0);
  const [shown, setShown] = useState<{
    load: number;
    seek: number;
    sec: number;
  } | null>(null);

  const resumed =
    startAt?.resumed && startAt.token === loadToken ? startAt.sec : null;

  // 자리를 옮긴 것(seekToken)은 그리기에서 따로 본다. 옮길 때마다 다시 띄우지 않게 의존에 넣지 않는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 이어 튼 트랙이 바뀔 때만 다시 띄운다
  useEffect(() => {
    if (resumed === null) {
      setShown(null);
      return;
    }
    setShown({ load: loadToken, seek: seekToken, sec: resumed });
    const timer = window.setTimeout(() => setShown(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [resumed, loadToken]);

  if (!shown || shown.load !== loadToken || shown.seek !== seekToken)
    return null;

  const fromStart = () => {
    const st = usePlayer.getState();
    const t = currentTrack(st);
    if (t) useResume.getState().clear(t);
    st.seekTo(0);
    setShown(null);
  };

  return (
    <div
      role="status"
      data-resume-notice
      className="fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),0.75rem)+5.5rem)] z-50 mx-auto flex w-fit max-w-[calc(100%-2rem)] items-center gap-3 rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg lg:bottom-24 lg:left-56"
    >
      <span className="tabular-nums">{clock(shown.sec)}부터 이어 들어요</span>
      <button
        type="button"
        onClick={fromStart}
        className="rounded-full bg-bg/20 px-3 py-1 font-medium active:opacity-80"
      >
        처음부터
      </button>
    </div>
  );
}
