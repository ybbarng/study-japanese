import { DAY_MS, kstDayKey, kstDayStart } from "@/lib/today/kst";
import {
  CATEGORIES,
  type CategoryMs,
  emptyCategoryMs,
  totalMs,
  weekOf,
} from "./time";

// 공부한 날 달력·이어서 공부한 날·주별 시간.

/** 이보다 적게 한 날은 "공부한 날"로 세지 않는다(잠깐 연 날) */
export const STUDY_DAY_MIN_MS = 60_000;

/** 달력 칸 색 단계: 0 안 함, 1 ~10분, 2 ~30분, 3 ~60분, 4 한 시간 넘게 */
export function heatLevel(ms: number): 0 | 1 | 2 | 3 | 4 {
  if (ms < STUDY_DAY_MIN_MS) return 0;
  const min = ms / 60_000;
  if (min < 10) return 1;
  if (min < 30) return 2;
  if (min < 60) return 3;
  return 4;
}

export interface HeatCell {
  day: string;
  ms: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** 오늘 뒤 날(칸만 그리고 비운다) */
  future: boolean;
}

/** 오늘이 든 주까지 weeks주. 주마다 월~일 일곱 칸 */
export function heatmapWeeks(
  byDay: ReadonlyMap<string, CategoryMs>,
  nowMs: number,
  weeks: number,
): HeatCell[][] {
  const today = kstDayStart(nowMs);
  const monday = Date.parse(`${weekOf(nowMs)}T00:00:00+09:00`);
  const first = monday - (weeks - 1) * 7 * DAY_MS;
  const out: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      // 한국은 서머타임이 없어 0시에서 하루씩 더해도 날짜가 어긋나지 않는다
      const t = first + (w * 7 + d) * DAY_MS;
      const day = kstDayKey(t);
      const c = byDay.get(day);
      const ms = c ? totalMs(c) : 0;
      col.push({ day, ms, level: heatLevel(ms), future: t > today });
    }
    out.push(col);
  }
  return out;
}

export interface Streaks {
  /** 오늘(오늘 아직 안 했으면 어제)까지 이어서 공부한 날 */
  current: number;
  longest: number;
  /** 공부한 날 수 */
  days: number;
}

export function streaks(
  byDay: ReadonlyMap<string, CategoryMs>,
  nowMs: number,
): Streaks {
  const studied = new Set(
    [...byDay]
      .filter(([, c]) => totalMs(c) >= STUDY_DAY_MIN_MS)
      .map(([d]) => d),
  );
  const dayAt = (offset: number) =>
    kstDayKey(kstDayStart(nowMs) - offset * DAY_MS + DAY_MS / 2);
  let current = 0;
  let offset = studied.has(dayAt(0)) ? 0 : 1;
  while (studied.has(dayAt(offset))) {
    current++;
    offset++;
  }
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of [...studied].sort()) {
    const t = Date.parse(`${d}T12:00:00+09:00`);
    run = prev !== null && Math.round((t - prev) / DAY_MS) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = t;
  }
  return { current, longest, days: studied.size };
}

export interface WeekStack {
  /** 그 주 월요일 */
  week: string;
  byCat: CategoryMs;
  total: number;
}

/** 오늘이 든 주까지 weeks주의 갈래별 합(오래된 주부터, 빈 주도 칸을 둔다) */
export function weeklyStacks(
  byDay: ReadonlyMap<string, CategoryMs>,
  nowMs: number,
  weeks: number,
): WeekStack[] {
  const thisMonday = Date.parse(`${weekOf(nowMs)}T12:00:00+09:00`);
  const out: WeekStack[] = [];
  const index = new Map<string, WeekStack>();
  for (let w = weeks - 1; w >= 0; w--) {
    const week = kstDayKey(thisMonday - w * 7 * DAY_MS);
    const s = { week, byCat: emptyCategoryMs(), total: 0 };
    out.push(s);
    index.set(week, s);
  }
  for (const [day, c] of byDay) {
    const s = index.get(weekOf(Date.parse(`${day}T12:00:00+09:00`)));
    if (!s) continue;
    for (const k of CATEGORIES) s.byCat[k] += c[k];
    s.total += totalMs(c);
  }
  return out;
}
