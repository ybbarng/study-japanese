import Link from "next/link";
import { doneAtLabel } from "@/lib/buzz/format";
import { BUZZ_TONE_CLASS, unitBadge } from "@/lib/buzz/goal-text";
import type { BuzzMonth } from "@/lib/buzz/quarter";
import type { UnitRecord } from "@/lib/buzz/records";
import { cn } from "@/lib/cn";
import { shortDate } from "@/lib/today/pace-text";

/**
 * 고른 달의 강·과 목록: 번호·제목, 끝낸 때(한국 시각), 기대 날짜와 속도(빠름·기대 지남·마감 지남), 들은 횟수.
 * 마감 전 기대 지남은 실패가 아니라 옅은 글자로만 보인다
 */
export function UnitTable({
  month,
  unit,
  records,
  titles,
  hrefOf,
  nowMs,
}: {
  month: BuzzMonth;
  unit: string;
  records: ReadonlyMap<number, UnitRecord>;
  titles: ReadonlyMap<number, string>;
  hrefOf: (no: number) => string;
  nowMs: number;
}) {
  return (
    <section
      aria-label={`${month.month}월 ${unit} 목록`}
      className="rounded-2xl bg-bg-raised p-4 lg:p-5"
    >
      <h2 className="text-sm font-medium">
        {month.month}월 {month.from}~{month.to}
        {unit}
        <span className="ml-2 text-ink-faint">
          끝낸 {month.done}/{month.total}
        </span>
      </h2>
      <table className="mt-2 w-full table-fixed text-sm">
        <thead className="text-left text-xs text-ink-faint">
          <tr>
            <th className="w-[38%] py-1 font-normal">{unit}</th>
            <th className="py-1 font-normal">끝낸 때</th>
            <th className="py-1 font-normal">기대</th>
            <th className="w-10 py-1 text-right font-normal">들음</th>
          </tr>
        </thead>
        <tbody>
          {month.units.map((u) => {
            const badge = unitBadge(u.pace, u.doneAt, u.deadlineMs, nowMs);
            const title = titles.get(u.no);
            return (
              <tr
                key={u.no}
                data-row={u.no}
                className="border-t border-line align-top"
              >
                <td className="py-1.5 pr-2">
                  <Link
                    href={hrefOf(u.no)}
                    className="block min-w-0 active:text-accent lg:hover:text-accent"
                  >
                    <span className="font-medium tabular-nums">
                      {u.no}
                      {unit}
                    </span>
                    {title ? (
                      <span className="block truncate text-xs text-ink-faint">
                        {title}
                      </span>
                    ) : null}
                  </Link>
                </td>
                <td className="py-1.5 pr-2 text-xs tabular-nums">
                  {u.doneAt !== null ? (
                    <span className="text-ink">{doneAtLabel(u.doneAt)}</span>
                  ) : (
                    <span className="text-ink-faint">—</span>
                  )}
                </td>
                <td className="py-1.5 pr-2 text-xs">
                  <span className="block text-ink-soft">
                    {shortDate(u.plannedMs)}
                  </span>
                  {badge ? (
                    <span
                      data-pace={u.pace.kind}
                      className={cn("block", BUZZ_TONE_CLASS[badge.tone])}
                    >
                      {badge.text}
                    </span>
                  ) : null}
                </td>
                <td className="py-1.5 text-right text-xs tabular-nums text-ink-soft">
                  {records.get(u.no)?.listens ?? 0}회
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
