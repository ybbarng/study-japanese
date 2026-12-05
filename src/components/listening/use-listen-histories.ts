"use client";

import { useEffect, useState } from "react";
import type { ListenHistory } from "@/lib/listening/history";
import { usePlayer } from "@/lib/player/store";

/**
 * 재생 기록. 서버 렌더 값으로 시작해, 트랙이 바뀌거나 재생·멈춤이 바뀔 때(재생기가 기록을 보낸 뒤)와
 * 화면으로 돌아올 때 `/api/listen?history=`를 다시 받는다(useListenIndex와 같은 때).
 */
export function useListenHistories(
  book: "ilmuta" | "ilmunta",
  items: readonly string[],
  initial: Record<string, ListenHistory>,
): Record<string, ListenHistory> {
  const [histories, setHistories] = useState(initial);
  const loadToken = usePlayer((s) => s.loadToken);
  const playing = usePlayer((s) => s.wantPlaying);
  const key = items.join(",");

  // biome-ignore lint/correctness/useExhaustiveDependencies: 트랙이 바뀌거나 재생·멈춤이 바뀔 때 다시 받으려고 일부러 둔다
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const res = await fetch(
          `/api/listen?book=${book}&history=${encodeURIComponent(key)}`,
        );
        if (!res.ok) return;
        const body = (await res.json()) as {
          histories: Record<string, ListenHistory>;
        };
        if (!cancelled) setHistories(body.histories);
      } catch {
        // 오프라인이면 있던 값을 둔다
      }
    };
    // 재생기가 기록을 대기열에 넣고 보내는 데 걸리는 시간만큼 기다린다
    const timer = setTimeout(refresh, 1500);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [book, key, loadToken, playing]);

  return histories;
}
