"use client";

import { useEffect, useRef } from "react";
import {
  flushActivity,
  markAnswerClocks,
  recordActivity,
} from "@/lib/activity/record";
import type { ActivityArea, ActivityKind } from "@/lib/activity/schema";
import { createDwell, type DwellSegment } from "@/lib/activity/timing";

/**
 * 대상(item)이 보이는 동안 머문 시간을 남긴다. 대상이 바뀌거나, 앱을 숨기거나, 화면을 떠나면
 * 이어 보인 구간 하나를 한 줄로. item이 null이면 재지 않는다(관리자가 아니면 recordActivity가 버린다)
 */
export function useDwell(
  area: ActivityArea | null,
  kind: Extract<ActivityKind, "screen" | "step">,
  item: string | null,
): void {
  const target = useRef<{ area: ActivityArea; item: string } | null>(null);
  const dwell = useRef<ReturnType<typeof createDwell> | null>(null);

  const emit = (seg: DwellSegment | null) => {
    const t = target.current;
    if (seg && t)
      recordActivity({
        kind,
        area: t.area,
        item: t.item,
        at: seg.at,
        ms: seg.ms,
      });
  };

  // 대상이 바뀌면 앞 대상의 구간을 남기고 새로 잰다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 대상이 바뀔 때만
  useEffect(() => {
    const now = Date.now();
    if (!dwell.current)
      dwell.current = createDwell(now, document.visibilityState === "visible");
    emit(dwell.current.restart(now));
    target.current = area && item ? { area, item } : null;
    markAnswerClocks(now);
  }, [area, item]);

  // 숨김·다시 보임·떠남
  // biome-ignore lint/correctness/useExhaustiveDependencies: 처음 한 번만 붙인다
  useEffect(() => {
    const onVisibility = () => {
      const d = dwell.current;
      if (!d) return;
      const now = Date.now();
      if (document.visibilityState === "hidden") {
        emit(d.hide(now));
        void flushActivity();
      } else {
        d.show(now);
        markAnswerClocks(now);
      }
    };
    const onPageHide = () => {
      emit(dwell.current?.hide(Date.now()) ?? null);
      void flushActivity();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      // 화면을 떠난다(부품이 사라짐)
      emit(dwell.current?.hide(Date.now()) ?? null);
      dwell.current = null;
    };
  }, []);
}
