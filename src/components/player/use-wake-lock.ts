"use client";

import { useEffect } from "react";

/**
 * 소리가 나는 동안 화면이 저절로 꺼지지 않게 한다. 자막을 보며 듣는 동안에는 화면을 만지지 않아
 * 폰이 화면을 끄기 때문이다. 전원 단추로 끄면 그대로 꺼진다. 화면을 숨기면 브라우저가 스스로 풀므로
 * 돌아왔을 때 다시 건다. 지원하지 않거나 배터리 절약으로 거절되면 아무 일도 하지 않는다.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      if (lock && !lock.released) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        // 기다리는 사이 멈췄으면 바로 푼다
        if (done) void got.release();
        else lock = got;
      } catch {
        // 거절(배터리 절약 등): 화면이 꺼져도 재생은 이어진다
      }
    };
    const onVisible = () => void hold();
    void hold();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [active]);
}
