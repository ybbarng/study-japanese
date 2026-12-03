"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { asidesAt } from "@/lib/ilmuta/lecture-asides";

/**
 * 강사가 "책 몇 쪽을 보라"고 하는 즈음, 지금 하는 말 칸에 그 내용으로 가는 길을 띄운다.
 * 종이책 없이 사이트만으로 공부해도 강사가 가리키는 것을 바로 볼 수 있게.
 */
export function LectureAsideLink({
  book,
  item,
  pos,
  className,
}: {
  book: string;
  item: string;
  pos: number | null;
  className?: string;
}) {
  const asides = asidesAt(book, item, pos);
  if (asides.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {asides.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          data-lecture-aside
          className="block rounded-xl border border-accent bg-accent-soft px-3 py-2 text-sm active:opacity-70"
        >
          <span className="font-medium text-accent">📖 {a.label} →</span>
          <span className="block text-xs text-ink-soft">{a.note}</span>
        </Link>
      ))}
    </div>
  );
}
