"use client";

import { useEffect } from "react";
import { flushActivity } from "@/lib/activity/record";
import { areaOfPath } from "@/lib/activity/timing";
import { useDwell } from "./use-dwell";

/**
 * 사이트 틀에 하나: 공부 화면(가나·일무따·일문따·노래)에 보이는 동안 머문 시간을 주소별로 남기고,
 * 모아 둔 활동 기록을 다시 연결될 때·처음 열 때 보낸다
 */
export function ActivityTracker({ pathname }: { pathname: string }) {
  const area = areaOfPath(pathname);
  useDwell(area, "screen", area ? pathname : null);

  useEffect(() => {
    const onOnline = () => void flushActivity();
    window.addEventListener("online", onOnline);
    void flushActivity();
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return null;
}
