import { ilmutaPace } from "@/lib/ilmuta/schedule";
import { kanaPace } from "@/lib/kana/schedule";
import type { PaceSummary, Standing } from "./pace";

// 첫 화면에 둘 기대 일정 줄: 가나·일무따마다 앞섬·늦음 한마디와 오늘 할 것(없으면 다음 것) 한 줄.

export interface HomePaceItem {
  label: string;
  href: string;
  standing: Standing;
  headline: string;
  detail?: string;
}

/** 끝낸 것이 없는 시작 전이거나, 다 끝냈고 계획 기간도 지났으면 줄을 두지 않는다 */
function worthShowing(s: PaceSummary<unknown>): boolean {
  if (s.standing.kind === "notStarted") return false;
  if (s.standing.kind === "complete" && s.dueByToday === s.total) return false;
  return true;
}

const detailOf = (lines: string[]) =>
  lines.find((l) => l.startsWith("오늘")) ??
  lines.find((l) => l.startsWith("다음"));

export function homePaceItems(opts: {
  /** 일무따 강 번호 → 강의를 처음 끝까지 들은 시각. 교재가 없으면 null */
  ilmutaDoneAt: readonly [number, number][] | null;
  kanaLessons: Readonly<Record<string, number>>;
  nowMs: number;
}): HomePaceItem[] {
  const out: HomePaceItem[] = [];
  const kana = kanaPace(opts.kanaLessons, opts.nowMs);
  if (worthShowing(kana.summary))
    out.push({
      label: "가나 레슨",
      href: "/kana",
      standing: kana.summary.standing,
      headline: kana.headline,
      detail: detailOf(kana.lines),
    });
  if (opts.ilmutaDoneAt) {
    const ilmuta = ilmutaPace(
      opts.ilmutaDoneAt.map(([no, at]) => ({ no, lectureDoneAt: at })),
      opts.nowMs,
    );
    if (worthShowing(ilmuta.summary))
      out.push({
        label: "일무따",
        href: "/ilmuta",
        standing: ilmuta.summary.standing,
        headline: ilmuta.headline,
        detail: detailOf(ilmuta.lines),
      });
  }
  return out;
}
