"use client";

import type { ResumeTrack } from "@/lib/player/resume";
import { resumeLabel, useResumePoint } from "./use-resume-point";

/** 트랙 목록 줄에 붙이는 "· 3:09부터 이어 듣기". 남은 자리가 없으면 그리지 않는다 */
export function ResumeHint({
  track,
  className,
}: {
  track: ResumeTrack;
  className?: string;
}) {
  const point = useResumePoint(track);
  if (!point) return null;
  return (
    <span data-resume-hint className={className}>
      {resumeLabel(point)}
    </span>
  );
}
