import { cn } from "@/lib/cn";
import type { UnitPace } from "@/lib/today/pace";
import { paceBadge, shortDate, TONE_CLASS } from "@/lib/today/pace-text";

/** 강·레슨 하나의 기대 날짜와 상태(빠름·지연 등). 색과 함께 글자로 적는다 */
export function PaceMark({
  plannedMs,
  pace,
  className,
  layout = "stack",
}: {
  plannedMs: number;
  pace: UnitPace;
  className?: string;
  /** stack: 날짜 아래 상태(지도 줄 오른쪽), inline: 한 줄(강 화면 머리) */
  layout?: "stack" | "inline";
}) {
  const badge = paceBadge(pace);
  return (
    <span
      data-pace={pace.kind}
      className={cn(
        "text-xs",
        layout === "stack"
          ? "flex shrink-0 flex-col items-end gap-0.5 text-right"
          : "inline-flex items-center gap-2",
        className,
      )}
    >
      <span className="text-ink-faint">
        {layout === "inline" ? "기대 날짜 " : ""}
        {shortDate(plannedMs)}
      </span>
      {badge ? (
        <span className={cn("font-medium", TONE_CLASS[badge.tone])}>
          {badge.text}
        </span>
      ) : null}
    </span>
  );
}
