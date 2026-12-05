import type { ActivityEvent } from "@/lib/activity/schema";
import { DAY_MS, kstDate, kstDayKey, kstDayStart } from "@/lib/today/kst";

// 공부한 시간을 갈래별로 나눠 날·시간대·요일에 모은다.
// 듣기 = 들은 기록 줄 [시작, 시작 + 들은 초], 화면 = 공부 화면에 보인 구간 [at, at + ms].
// 강의를 틀어 둔 채 강 화면을 보면 둘이 겹치므로, 겹친 시간은 듣기로 한 번만 센다.
// 화면끼리 겹치면(창 둘) 먼저 시작한 쪽으로 센다.

export const CATEGORIES = [
  "listen",
  "kana",
  "ilmuta",
  "ilmunta",
  "song",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  listen: "듣기",
  kana: "가나",
  ilmuta: "일무따 강 화면",
  ilmunta: "일문따",
  song: "노래",
};

export interface Interval {
  start: number;
  end: number;
  cat: Category;
}

export interface ListenSpan {
  startedAt: number;
  listenedSec: number;
}

/** 겹치는 구간을 합친다(시작 순으로 돌려준다) */
export function mergeSpans(spans: readonly [number, number][]) {
  const sorted = spans.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [s, e] of sorted) {
    const last = out[out.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else out.push([s, e]);
  }
  return out;
}

/** [s, e]에서 합쳐 둔 구간들(시작 순)을 빼고 남은 조각 */
export function subtractSpans(
  s: number,
  e: number,
  merged: readonly [number, number][],
): [number, number][] {
  const out: [number, number][] = [];
  let cur = s;
  // 끝이 cur보다 뒤인 첫 구간부터(이분 탐색)
  let lo = 0;
  let hi = merged.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (merged[mid][1] <= cur) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < merged.length && merged[i][0] < e; i++) {
    const [ms, me] = merged[i];
    if (ms > cur) out.push([cur, Math.min(ms, e)]);
    cur = Math.max(cur, me);
    if (cur >= e) break;
  }
  if (cur < e) out.push([cur, e]);
  return out;
}

/** 들은 기록과 활동 기록(화면에 머문 줄)을 겹침 없는 갈래별 구간으로 */
export function studyIntervals(
  listens: readonly ListenSpan[],
  activity: readonly ActivityEvent[],
): Interval[] {
  const listenSpans = mergeSpans(
    listens.map((l) => [l.startedAt, l.startedAt + l.listenedSec * 1000]),
  );
  const out: Interval[] = listenSpans.map(([start, end]) => ({
    start,
    end,
    cat: "listen",
  }));
  const screens = activity
    .filter((e) => e.kind === "screen" && e.ms !== null && e.ms > 0)
    .sort((a, b) => a.at - b.at);
  let coveredUntil = Number.NEGATIVE_INFINITY;
  for (const e of screens) {
    const end = e.at + (e.ms ?? 0);
    const start = Math.max(e.at, coveredUntil);
    if (end <= start) continue;
    coveredUntil = end;
    for (const [s, t] of subtractSpans(start, end, listenSpans))
      out.push({ start: s, end: t, cat: e.area });
  }
  return out.sort((a, b) => a.start - b.start);
}

export type CategoryMs = Record<Category, number>;

export function emptyCategoryMs(): CategoryMs {
  return { listen: 0, kana: 0, ilmuta: 0, ilmunta: 0, song: 0 };
}

export function totalMs(c: CategoryMs): number {
  return CATEGORIES.reduce((sum, k) => sum + c[k], 0);
}

const HOUR_MS = 60 * 60 * 1000;

/** 구간을 한국 시각 정시마다 자른다(날·시간대 모두 정시 경계 안에 들게) */
function* hourPieces(iv: Interval) {
  let s = iv.start;
  while (s < iv.end) {
    const hourEnd = Math.floor(s / HOUR_MS) * HOUR_MS + HOUR_MS; // 한국은 정시가 UTC 정시와 같다
    const e = Math.min(iv.end, hourEnd);
    yield [s, e] as const;
    s = e;
  }
}

/** 한국 날짜(YYYY-MM-DD)마다 갈래별 ms */
export function msByDay(
  intervals: readonly Interval[],
): Map<string, CategoryMs> {
  const out = new Map<string, CategoryMs>();
  for (const iv of intervals) {
    for (const [s, e] of hourPieces(iv)) {
      const key = kstDayKey(s);
      let c = out.get(key);
      if (!c) {
        c = emptyCategoryMs();
        out.set(key, c);
      }
      c[iv.cat] += e - s;
    }
  }
  return out;
}

/** 한국 시각 0~23시마다 ms */
export function msByHour(intervals: readonly Interval[]): number[] {
  const out = Array.from({ length: 24 }, () => 0);
  for (const iv of intervals)
    for (const [s, e] of hourPieces(iv))
      out[Math.floor((s - kstDayStart(s)) / HOUR_MS)] += e - s;
  return out;
}

/** 요일마다 ms(0: 월요일 ~ 6: 일요일) */
export function msByWeekday(intervals: readonly Interval[]): number[] {
  const out = Array.from({ length: 7 }, () => 0);
  for (const iv of intervals)
    for (const [s, e] of hourPieces(iv))
      out[(kstDate(s).weekday + 6) % 7] += e - s;
  return out;
}

/** 그 날이 든 주의 월요일(한국 날짜 열쇠) */
export function weekOf(dayMs: number): string {
  const start = kstDayStart(dayMs);
  const back = (kstDate(start).weekday + 6) % 7;
  return kstDayKey(start - back * DAY_MS);
}
