"use client";

import { useEffect } from "react";
import type { Track } from "@/lib/player/queue";
import { usePlayer } from "@/lib/player/store";

/**
 * 이 기기에 남아 있던 대기열(다시 열어 이어 듣기)에는 몇 번째 파일인지가 없을 수 있다.
 * 그 강 화면을 열면 채워 넣는다. 재생은 건드리지 않는다.
 */
export function useRefreshParts(tracks: () => Track[]) {
  const missing = usePlayer((s) => s.queue.some((t) => !t.part));
  // biome-ignore lint/correctness/useExhaustiveDependencies: 빠진 것이 있을 때 한 번만 채운다
  useEffect(() => {
    if (!missing) return;
    const known = new Map(tracks().map((t) => [`${t.book}/${t.item}`, t.part]));
    const { queue } = usePlayer.getState();
    if (!queue.some((t) => !t.part && known.get(`${t.book}/${t.item}`))) return;
    usePlayer.setState({
      queue: queue.map((t) =>
        t.part ? t : { ...t, part: known.get(`${t.book}/${t.item}`) },
      ),
    });
  }, [missing]);
}
