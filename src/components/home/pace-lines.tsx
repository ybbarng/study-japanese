import Link from "next/link";
import { cn } from "@/lib/cn";
import type { HomePaceItem } from "@/lib/today/home-pace";
import { standingTone, TONE_CLASS } from "@/lib/today/pace-text";

/** 첫 화면의 기대 일정 요약: 책마다 한 줄(앞섬·늦음과 오늘 할 것), 누르면 그 책 지도로 */
export function PaceLines({ items }: { items: HomePaceItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="기대 일정" className="mt-2 grid gap-2 lg:grid-cols-2">
      {items.map((it) => {
        const tone = standingTone(it.standing);
        return (
          <li key={it.label}>
            <Link
              href={it.href}
              className="flex flex-wrap items-baseline gap-x-2 rounded-2xl bg-bg-raised px-4 py-3 text-sm active:bg-bg-sunken lg:hover:bg-bg-sunken"
            >
              <span className="text-ink-faint">{it.label}</span>
              <span
                className={cn(
                  "font-medium",
                  tone === "faint" ? "text-ink" : TONE_CLASS[tone],
                )}
              >
                {it.headline}
              </span>
              {it.detail ? (
                <span className="text-ink-soft">· {it.detail}</span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
