import Link from "next/link";
import { ContinueCard } from "@/components/ilmuta/continue-card";
import { LessonRow } from "@/components/ilmuta/lesson-row";
import { NoTextbook } from "@/components/ilmuta/no-textbook";
import { QuizReviewLinks } from "@/components/quiz/review-links";
import { MonthBars, PaceSummaryCard } from "@/components/schedule/pace-summary";
import { PageFrame } from "@/components/shell/page-frame";
import { BOOK_NAME, lessonLabel } from "@/lib/ilmuta/labels";
import { lectureTally } from "@/lib/ilmuta/progress";
import { ilmutaPace, ilmutaUnitPace } from "@/lib/ilmuta/schedule";
import { loadMapData } from "@/lib/ilmuta/server-data";
import { kstDate } from "@/lib/today/kst";
import { nowParamAllowed, resolveNow } from "@/lib/today/now";
import { PLANS } from "@/lib/today/schedule";

export const metadata = { title: "일무따 — にほんご" };

interface Props {
  searchParams: Promise<{ now?: string | string[] }>;
}

// 60강 지도: 이어서 할 강을 크게, 그 아래 강마다 들은 정도와 쓰기, 기대 날짜와 빠름·지연.
// 개발 서버·E2E에서는 `?now=`로 날짜를 넣어 일정 판정을 미리 본다(첫 화면과 같은 방식).
export default async function IlmutaMapPage({ searchParams }: Props) {
  const nowMs = resolveNow(
    (await searchParams).now,
    Date.now(),
    nowParamAllowed(process.env),
  );
  const data = await loadMapData();
  if (!data) return <NoTextbook />;
  const current = data.pick.kind === "done" ? null : data.pick.no;
  const lectures = lectureTally(data.rows.map((r) => r.progress));
  const pace = ilmutaPace(
    data.rows.map((r) => ({
      no: r.no,
      lectureDoneAt: r.progress.lectureDoneAt,
    })),
    nowMs,
  );
  const today = kstDate(nowMs);
  const thisMonth =
    today.year === PLANS.ilmuta.year &&
    PLANS.ilmuta.months.some((m) => m.month === today.month)
      ? today.month
      : null;

  return (
    <PageFrame className="px-4 pb-8 lg:px-10">
      <header className="px-2 lg:px-0">
        {/* 폰에는 왼쪽 탐색이 없으니 사전으로 가는 길도 머리에 둔다 */}
        <div className="flex items-center justify-between lg:hidden">
          <Link href="/" className="text-sm text-ink-faint">
            ← にほんご
          </Link>
          <Link href="/words" className="text-sm text-accent">
            낱말 사전
          </Link>
        </div>
        <h1 className="mt-3 text-2xl font-bold">{BOOK_NAME}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          강의 {lectures.done}/{lectures.total} 들음
          {data.pendingWriting.length > 0
            ? ` · 문장 쓰기 남은 강 ${data.pendingWriting.length}개`
            : ""}
        </p>
      </header>

      <div className="mt-5">
        <ContinueCard pick={data.pick} rows={data.rows} />
      </div>

      <PaceSummaryCard
        className="mt-3"
        label="기대 일정"
        standing={pace.summary.standing}
        headline={pace.headline}
        lines={pace.lines}
        side={<MonthBars months={pace.months} unit="강" current={thisMonth} />}
      />

      <QuizReviewLinks />

      <Link
        href="/ilmuta/appendix"
        className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3 text-sm active:bg-bg-sunken lg:max-w-xl lg:hover:border-accent"
      >
        <span>
          <span className="font-medium">특별 부록</span>
          <span className="ml-2 text-ink-soft">
            가나표 · 숫자 · 날짜·시간 · 세는 말 · 인사말
          </span>
        </span>
        <span aria-hidden className="text-ink-faint">
          →
        </span>
      </Link>

      {data.pendingWriting.length > 0 ? (
        <p className="mt-3 px-2 text-sm text-ink-soft">
          쓰기 남은 강:{" "}
          {data.pendingWriting.slice(0, 6).map((no, i) => (
            <span key={no}>
              {i > 0 ? ", " : ""}
              <Link
                href={`/ilmuta/${no}?step=writing`}
                className="text-accent underline-offset-2 active:underline"
              >
                {lessonLabel(no)}
              </Link>
            </span>
          ))}
          {data.pendingWriting.length > 6 ? " …" : ""}
        </p>
      ) : null}

      {/* PC에서는 60강을 여러 칸으로 펼쳐 한눈에(책 차례보다 진도가 바로 보이게) */}
      <ol className="mt-6 space-y-1 lg:grid lg:grid-cols-2 lg:gap-2 lg:space-y-0 2xl:grid-cols-3">
        {data.rows.map((row) => (
          <li key={row.no}>
            <LessonRow
              row={row}
              current={row.no === current}
              pace={ilmutaUnitPace(row.no, row.progress.lectureDoneAt, nowMs)}
            />
          </li>
        ))}
      </ol>
    </PageFrame>
  );
}
