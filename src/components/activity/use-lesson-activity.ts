"use client";

import { useEffect, useRef } from "react";
import { recordActivity } from "@/lib/activity/record";
import { useDwell } from "./use-dwell";

/**
 * 가나 레슨 하나의 활동 기록: 시작, 단계마다 보이는 동안 머문 시간("d03:quiz"), 끝(ms = 시작부터 끝까지).
 * step이 "done"이 되면 끝으로 본다
 */
export function useLessonActivity(lessonId: string, step: string): void {
  const startedAt = useRef(0);
  const finished = useRef(false);
  useDwell("kana", "step", step === "done" ? null : `${lessonId}:${step}`);

  useEffect(() => {
    startedAt.current = Date.now();
    finished.current = false;
    recordActivity({
      kind: "lesson",
      area: "kana",
      item: lessonId,
      at: startedAt.current,
      data: { phase: "start" },
    });
  }, [lessonId]);

  useEffect(() => {
    if (step !== "done" || finished.current) return;
    finished.current = true;
    const now = Date.now();
    recordActivity({
      kind: "lesson",
      area: "kana",
      item: lessonId,
      at: now,
      ms: now - startedAt.current,
      ok: true,
      data: { phase: "done" },
    });
  }, [step, lessonId]);
}
