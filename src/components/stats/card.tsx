import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Category } from "@/lib/stats/time";

/** 갈래 색(쌓은 막대·범례). 듣기는 사이트 주홍, 나머지는 어두운 바탕에서 서로 구별되는 색 */
export const CATEGORY_COLOR: Record<Category, string> = {
  listen: "#e8553e",
  kana: "#7fc8a9",
  ilmuta: "#e9b44c",
  ilmunta: "#7aa2f7",
  song: "#c49bf2",
};

/** 통계 한 칸 */
export function StatCard({
  title,
  sub,
  className,
  children,
  id,
  fill = false,
}: {
  title: string;
  sub?: ReactNode;
  className?: string;
  children: ReactNode;
  id?: string;
  /** 내용이 칸 높이를 채운다(옆 칸이 더 길 때 빈 안내가 위에만 붙어 큰 빈 상자로 보이지 않게) */
  fill?: boolean;
}) {
  return (
    <section
      aria-label={title}
      id={id}
      data-stats-card={id}
      className={cn(
        "min-w-0 rounded-2xl bg-bg-raised p-4 lg:p-5",
        fill && "flex flex-col",
        className,
      )}
    >
      <h2 className="text-base font-bold">{title}</h2>
      {sub ? <p className="mt-0.5 text-xs text-ink-faint">{sub}</p> : null}
      <div className={cn("mt-3", fill && "flex flex-1 flex-col")}>
        {children}
      </div>
    </section>
  );
}

/** 기록이 아직 없을 때 한두 줄 안내. fill이면 남은 높이를 점선 상자로 채우고 글을 가운데에 둔다 */
export function EmptyNote({
  children,
  fill = false,
}: {
  children: ReactNode;
  fill?: boolean;
}) {
  return (
    <p
      className={cn(
        "rounded-xl border border-dashed border-line px-3 py-4 text-sm text-ink-faint",
        fill && "flex flex-1 items-center justify-center text-center",
      )}
      data-empty-note
    >
      {children}
    </p>
  );
}

/** 큰 숫자 하나와 이름 */
export function BigNumber({
  label,
  value,
  sub,
  name,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** 시험이 숫자를 찾는 열쇠 */
  name?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-bg-raised p-3 lg:p-4">
      <p className="text-xs text-ink-faint">{label}</p>
      <p
        className="mt-1 text-xl font-bold tabular-nums lg:text-2xl"
        data-stat={name}
      >
        {value}
      </p>
      {sub ? <p className="mt-0.5 text-xs text-ink-soft">{sub}</p> : null}
    </div>
  );
}

export function Legend({
  items,
}: {
  items: { label: string; color: string }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={{ background: i.color }}
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
