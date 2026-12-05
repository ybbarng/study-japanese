import Link from "next/link";
import { notFound } from "next/navigation";
import { MonthLine } from "@/components/buzz/month-line";
import { MonthPicker } from "@/components/buzz/month-picker";
import { ProgressChart } from "@/components/buzz/progress-chart";
import { QuarterSummary } from "@/components/buzz/quarter-summary";
import { SquareLegend, UnitSquares } from "@/components/buzz/unit-squares";
import { UnitTable } from "@/components/buzz/unit-table";
import { PageFrame } from "@/components/shell/page-frame";
import { buzzHref } from "@/lib/buzz/format";
import { BUZZ_TONE_CLASS, goalLine, quarterTail } from "@/lib/buzz/goal-text";
import {
  buzzQuarter,
  pickMonth,
  QUARTERS,
  quarterById,
} from "@/lib/buzz/quarter";
import { doneTimes } from "@/lib/buzz/records";
import { loadBuzzData } from "@/lib/buzz/server-data";
import { cn } from "@/lib/cn";
import { nowParamAllowed, resolveNow } from "@/lib/today/now";

export const metadata = { title: "버즈챌린지 — にほんご" };

interface Props {
  params: Promise<{ quarter: string }>;
  searchParams: Promise<{ m?: string | string[]; now?: string | string[] }>;
}

// 버즈챌린지(회사의 분기 도전) 인증 화면. 위 칸(분기 탭·달 고르기·사각형·마감 목표)은 폰 첫 화면에 다 들어오게 하고,
// 내리면 분기 진행 그림·고른 달의 목록·분기 전체 요약. PC는 위 칸을 왼쪽에 두고 상세를 오른쪽에 넓게.
// 달 목표는 누적 마감("1/31까지 1~18강")이라 미리 끝낸 강도 들고, 마감 전에는 실패로 보이지 않는다.
// 끝낸 것 = 강의를 끝까지 들은 것. 쓰기 동작은 없고 방문자에게도 같은 기록이 보인다.
export default async function BuzzQuarterPage({ params, searchParams }: Props) {
  const def = quarterById((await params).quarter);
  if (!def) notFound();
  const sp = await searchParams;
  const allowed = nowParamAllowed(process.env);
  const nowMs = resolveNow(sp.now, Date.now(), allowed);
  const nowParam = allowed && typeof sp.now === "string" ? sp.now : undefined;
  const month = pickMonth(def.plan, nowMs, sp.m);

  const data = await loadBuzzData(def);
  const quarter = buzzQuarter(def, doneTimes(data.records), nowMs);
  const picked =
    quarter.months.find((m) => m.month === month) ?? quarter.months[0];
  const hrefOf = (no: number) => `/${def.book}/${no}`;
  const monthHref = (m: number) =>
    buzzHref(def.id, { month: m, now: nowParam });
  const tail = quarterTail(quarter, def.unit);

  return (
    <PageFrame className="px-4 pb-28 lg:px-10">
      <div className="lg:grid lg:grid-cols-[26rem_minmax(0,1fr)] lg:items-start lg:gap-10">
        {/* 위 칸: 폰 첫 화면에 다 들어온다 */}
        <section
          aria-label="버즈챌린지 요약"
          data-buzz-top
          className="lg:sticky lg:top-10"
        >
          <div className="flex items-center justify-between px-1 lg:hidden">
            <Link href="/" className="text-sm text-ink-faint">
              ← にほんご
            </Link>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 px-1 lg:mt-0">
            <h1 className="text-xl font-bold">버즈챌린지</h1>
            <nav aria-label="분기" className="flex rounded-xl bg-bg-raised p-1">
              {QUARTERS.map((q) => (
                <Link
                  key={q.id}
                  href={buzzHref(q.id, { now: nowParam })}
                  aria-current={q.id === def.id ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-1 text-sm",
                    q.id === def.id
                      ? "bg-accent font-medium text-white"
                      : "text-ink-soft",
                  )}
                >
                  {q.id.endsWith("q1") ? "1분기" : "2분기"}
                </Link>
              ))}
            </nav>
          </div>
          <p data-quarter-line className="mt-1 px-1 text-sm text-ink-soft">
            {def.name} {def.bookName} ·{" "}
            <span data-quarter-goal className="font-medium text-ink">
              {goalLine(quarter.goal, def.unit)}
            </span>
            {" · "}
            <span
              data-quarter-status={quarter.goal.status.kind}
              className={cn("whitespace-nowrap", BUZZ_TONE_CLASS[tail.tone])}
            >
              {tail.text}
            </span>
          </p>

          <div className="mt-3">
            <MonthPicker
              months={quarter.months}
              selected={picked.month}
              unit={def.unit}
              monthHref={monthHref}
            />
          </div>

          <div className="mt-3">
            <UnitSquares
              units={picked.units}
              unit={def.unit}
              hrefOf={hrefOf}
              titles={data.titles}
            />
          </div>

          <div className="mt-3 px-1">
            <MonthLine month={picked} unit={def.unit} monthHref={monthHref} />
          </div>
          <div className="mt-2 px-1">
            <SquareLegend />
          </div>
          {/* PC에서는 위 칸 아래 빈자리에 분기 요약을 두어 오른쪽 목록이 넓이를 다 쓰게 한다 */}
          <div className="mt-6 hidden lg:block">
            <QuarterSummary
              quarter={quarter}
              selected={picked.month}
              monthHref={monthHref}
            />
          </div>
        </section>

        {/* 상세: 내려서 본다 */}
        <div className="mt-8 flex flex-col gap-4 lg:mt-0">
          <ProgressChart chart={quarter.chart} unit={def.unit} />
          <UnitTable
            month={picked}
            unit={def.unit}
            records={data.records}
            titles={data.titles}
            hrefOf={hrefOf}
            nowMs={nowMs}
          />
          <div className="lg:hidden">
            <QuarterSummary
              quarter={quarter}
              selected={picked.month}
              monthHref={monthHref}
            />
          </div>
          <p className="px-1 text-xs text-ink-faint">
            끝낸 것 = 강의를 끝까지 들음(사이트 들은 기록). 달 목표는 그 달
            마지막 날까지 첫 {def.unit}부터 누적 범위를 다 끝내는 것이고, 언제
            어떤 차례로 끝내도 마감 전이면 들어요. 기대 날짜는 속도를 보려고 그
            달 범위를 그달에 고르게 나눈 날이에요.
          </p>
        </div>
      </div>
    </PageFrame>
  );
}
