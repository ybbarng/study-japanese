import { cn } from "@/lib/cn";
import {
  historyHeadline,
  historyTotals,
  listenedText,
  sessionResult,
  sessionWhen,
} from "@/lib/listening/format";
import type { ListenHistory, ListenSession } from "@/lib/listening/history";

/** 폰에서 처음부터 펼쳐 보일 회차 수(나머지는 "더 보기") */
const SHOWN = 4;

function SessionRow({ s }: { s: ListenSession }) {
  return (
    <li className="flex items-baseline gap-x-3 py-2 text-sm">
      <span className="shrink-0 tabular-nums text-ink-soft">
        {sessionWhen(s.startedAt)}
      </span>
      <span className="min-w-0 flex-1 text-ink-faint">
        {s.label ? `${s.label} · ` : ""}
        {listenedText(s.listenedSec)}
        {s.parts > 1 ? ` · ${s.parts}번 나눠 들음` : ""}
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2 py-0.5 text-xs",
          s.full > 0 ? "bg-accent-soft text-good" : "text-ink-faint",
        )}
      >
        {sessionResult(s)}
      </span>
    </li>
  );
}

/**
 * 재생 기록 칸: 끝까지 들은 횟수(주 숫자), 누적 시간·길이로 환산한 회분, 최근 회차(한국 시각), 잠깐 재생 수.
 * 횟수는 줄을 회차로 묶어 센다(src/lib/listening/history.ts). 방문자도 관리자 기록을 본다.
 * 칸이 넓으면(컨테이너 42rem 넘음, 넓은 PC의 일문따 과 화면 등) 요약을 왼쪽, 회차 목록을 오른쪽에 나란히 둔다.
 * 화면 폭이 아니라 칸 폭으로 정한다: 일무따 강 화면 PC는 가운데 칸이 좁아 나란히 두면 회차 글이 눌린다.
 */
export function ListenHistoryCard({
  history,
  what = "강의",
  className,
}: {
  history: ListenHistory | null;
  /** 안내 글에 들어갈 대상("강의", "이 과 강의") */
  what?: string;
  className?: string;
}) {
  const h = history;
  const empty = !h || (h.sessions === 0 && h.brief === 0);
  const totals = h ? historyTotals(h) : null;
  const shown = h?.recent.slice(0, SHOWN) ?? [];
  const more = h?.recent.slice(SHOWN) ?? [];
  return (
    <section
      aria-label="재생 기록"
      data-listen-history
      className={cn(
        "@container rounded-2xl border border-line px-4 py-4 lg:px-5",
        className,
      )}
    >
      <div className="@2xl:grid @2xl:grid-cols-[13rem_minmax(0,1fr)] @2xl:gap-6">
        <div>
          <h3 className="text-sm text-ink-faint">재생 기록</h3>
          {empty ? (
            <p className="mt-1 text-sm text-ink-soft">
              아직 기록이 없습니다. {what}를 끝까지 들으면 여기에 횟수와 들은
              날이 쌓입니다.
            </p>
          ) : (
            <>
              <p
                className={cn(
                  "mt-1 text-2xl font-bold",
                  h.full > 0 ? "text-accent" : "text-ink-soft text-lg",
                )}
                data-listen-full={h.full}
              >
                {historyHeadline(h)}
              </p>
              {totals ? (
                <p className="mt-1 text-sm text-ink-soft">{totals}</p>
              ) : null}
              {h.brief > 0 ? (
                <p className="mt-1 text-xs text-ink-faint">
                  잠깐 재생 {h.brief}번(30초 안쪽, 횟수에서 뺌)
                </p>
              ) : null}
            </>
          )}
        </div>
        {shown.length > 0 ? (
          <div className="mt-3 @2xl:mt-0">
            <ol aria-label="최근 회차" className="divide-y divide-line">
              {shown.map((s) => (
                <SessionRow key={`${s.label ?? ""}-${s.startedAt}`} s={s} />
              ))}
            </ol>
            {more.length > 0 ? (
              <details className="group">
                <summary className="cursor-pointer py-2 text-sm text-accent">
                  이전 회차 {more.length}개 더 보기
                </summary>
                <ol className="divide-y divide-line">
                  {more.map((s) => (
                    <SessionRow key={`${s.label ?? ""}-${s.startedAt}`} s={s} />
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
