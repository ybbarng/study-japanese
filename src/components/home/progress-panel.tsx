import Link from "next/link";
import { BUZZ_TONE_CLASS, type BuzzTone } from "@/lib/buzz/goal-text";
import { cn } from "@/lib/cn";
import type { HomePaceItem } from "@/lib/today/home-pace";
import type { MonthQuota } from "@/lib/today/schedule";
import { PaceLines } from "./pace-lines";

interface Props {
  /** 기대 일정 줄(가나·일무따). 끝낸 것이 없는 시작 전에는 비어 있다 */
  pace: HomePaceItem[];
  /** 가나 25일 과정 레슨 */
  kanaLessons: { done: number; total: number };
  ilmuta: number | null;
  /** 2분기부터 보인다 */
  ilmunta: number | null;
  /** 버즈챌린지 가까운 마감 한마디(없으면 입구만) */
  buzz: { text: string; tone: BuzzTone } | null;
  quota: MonthQuota | null;
  month: number;
}

const CHIP =
  "flex items-baseline gap-1.5 rounded-full bg-bg-raised px-3 py-1.5 text-sm active:bg-bg-sunken lg:hover:bg-bg-sunken";

function goalText(q: MonthQuota, month: number): string {
  const book = q.goal.book === "ilmuta" ? "일무따" : "일문따";
  const unit = q.goal.book === "ilmuta" ? "강" : "과";
  const range = `${q.goal.from}~${q.goal.to}${unit}`;
  if (q.remaining === 0)
    return `${month}월 목표 ${book} ${range}을 다 마쳤어요`;
  return `${month}월 목표 ${book} ${range} · 남은 ${q.daysLeft}일, 하루 ${q.perDay}${unit}씩이면 돼요`;
}

/** 지금 어디까지: 책마다 짧은 숫자 한 줄과 버즈 판정, 그 아래 기대 일정과 이번 달 목표 */
export function ProgressPanel({
  kanaLessons,
  ilmuta,
  ilmunta,
  buzz,
  quota,
  month,
  pace,
}: Props) {
  return (
    <section aria-label="지금 어디까지">
      <h2 className="pb-2 text-sm text-ink-faint">지금 어디까지</h2>
      <ul className="flex flex-wrap gap-2">
        <li>
          <Link href="/kana" className={CHIP}>
            <span className="text-ink-soft">가나 레슨</span>
            <span className="font-bold">
              {kanaLessons.done}/{kanaLessons.total}
            </span>
          </Link>
        </li>
        {ilmuta !== null ? (
          <li>
            <Link href="/ilmuta" className={CHIP}>
              <span className="text-ink-soft">일무따</span>
              <span className="font-bold">{ilmuta}/60강</span>
            </Link>
          </li>
        ) : null}
        {ilmunta !== null ? (
          <li>
            <Link href="/ilmunta" className={CHIP}>
              <span className="text-ink-soft">일문따</span>
              <span className="font-bold">{ilmunta}/56과</span>
            </Link>
          </li>
        ) : null}
        <li>
          <Link href="/buzz" className={CHIP}>
            <span className="text-ink-soft">버즈</span>
            {buzz ? (
              <span className={cn("font-medium", BUZZ_TONE_CLASS[buzz.tone])}>
                {buzz.text}
              </span>
            ) : (
              <span className="font-medium">분기 목표 보기</span>
            )}
          </Link>
        </li>
      </ul>
      {quota ? (
        <div className="mt-2 rounded-2xl bg-bg-raised px-4 py-3">
          <p className="text-sm">{goalText(quota, month)}</p>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg-sunken"
            role="progressbar"
            aria-label="이번 달 목표"
            aria-valuemin={0}
            aria-valuemax={quota.total}
            aria-valuenow={quota.done}
          >
            <div
              className="h-full rounded-full bg-accent"
              style={{
                width: `${Math.round((quota.done / quota.total) * 100)}%`,
              }}
            />
          </div>
        </div>
      ) : null}
      <PaceLines items={pace} />
    </section>
  );
}
