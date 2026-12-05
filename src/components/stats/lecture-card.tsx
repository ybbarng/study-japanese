import Link from "next/link";
import { formatDuration, lectureLabel } from "@/lib/stats/format";
import type { LectureStats } from "@/lib/stats/lectures";
import { EmptyNote, StatCard } from "./card";

/** 책 하나의 강의 재생: 누적 시간·회분·끝까지 들은 강 수와 많이 들은 강 순위 */
export function LectureCard({
  book,
  title,
  stats,
  unitTotal,
  finishedLabel = "끝까지 들은 강의",
}: {
  book: "ilmuta" | "ilmunta";
  title: string;
  stats: LectureStats;
  /**
   * 끝까지 들은 수 옆에 적을 전체(일무따 `60강`). 일문따는 과마다 강의 트랙이 여럿이라
   * 트랙 수를 과 수와 견주지 않게 비운다
   */
  unitTotal?: string;
  /** 끝까지 들은 수의 이름(일문따는 `끝까지 들은 강의 트랙`) */
  finishedLabel?: string;
}) {
  return (
    <StatCard
      id={`lectures-${book}`}
      title={title}
      sub="강 화면 재생 기록과 같은 규칙으로 세어요(멈췄다 이어 들은 것은 한 번, 잠깐 재생은 빼고)"
    >
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-bg-sunken/60 p-2">
          <dt className="text-xs text-ink-faint">누적 들은 시간</dt>
          <dd
            className="mt-1 font-bold tabular-nums"
            data-stat={`${book}-listened`}
          >
            {formatDuration(stats.listenedSec * 1000)}
          </dd>
        </div>
        <div className="rounded-xl bg-bg-sunken/60 p-2">
          <dt className="text-xs text-ink-faint">강의 길이로 환산</dt>
          <dd className="mt-1 font-bold tabular-nums">
            {stats.equivalent.toFixed(1)}회분
          </dd>
        </div>
        <div className="rounded-xl bg-bg-sunken/60 p-2">
          <dt className="text-xs text-ink-faint">{finishedLabel}</dt>
          <dd
            className="mt-1 font-bold tabular-nums"
            data-stat={`${book}-finished`}
          >
            {stats.finished}
            {unitTotal ? (
              <span className="text-xs font-normal text-ink-faint">
                {" "}
                / {unitTotal}
              </span>
            ) : (
              <span className="text-xs font-normal text-ink-faint">개</span>
            )}
          </dd>
        </div>
      </dl>
      <h3 className="mt-4 text-sm font-medium text-ink-soft">
        끝까지 많이 들은 강의
      </h3>
      {stats.top.length === 0 ? (
        <div className="mt-2">
          <EmptyNote>
            아직 끝까지 들은 강의가 없어요. 강의를 끝까지 들으면 여기에 순위가
            쌓여요.
          </EmptyNote>
        </div>
      ) : (
        <ol className="mt-2 space-y-1.5" data-lecture-rank={book}>
          {stats.top.map((r, i) => {
            const { label, href } = lectureLabel(book, r.item);
            const name = href ? (
              <Link
                href={href}
                className="font-medium underline-offset-2 hover:underline"
              >
                {label}
              </Link>
            ) : (
              <span className="font-medium">{label}</span>
            );
            return (
              <li
                key={r.item}
                className="flex items-baseline gap-2 rounded-xl bg-bg-sunken/60 px-3 py-2 text-sm"
              >
                <span className="w-4 shrink-0 text-ink-faint tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span
                  className="shrink-0 font-bold tabular-nums"
                  data-rank-full
                >
                  {r.full}번
                </span>
                <span className="w-20 shrink-0 text-right text-xs text-ink-faint tabular-nums">
                  {formatDuration(r.listenedSec * 1000)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </StatCard>
  );
}
