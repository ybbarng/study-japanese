import type { ActivityArea, ActivityEvent } from "@/lib/activity/schema";
import { DAY_MS, kstDayKey } from "@/lib/today/kst";
import { weekOf } from "./time";

// 문제 답(활동 기록 answer 줄)을 모아 정답률·응답 속도·약점을 본다.

export interface AnswerWeek {
  week: string;
  answers: number;
  correct: number;
  /** 맞힌 비율(0~100 반올림). 답이 없으면 null */
  percent: number | null;
  /** 걸린 시간 가운뎃값(초, 소수 한 자리). 잰 답이 없으면 null */
  medianSec: number | null;
}

function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function answersOf(
  events: readonly ActivityEvent[],
  area: ActivityArea,
): ActivityEvent[] {
  return events.filter(
    (e) => e.kind === "answer" && e.area === area && e.ok !== null,
  );
}

/** 오늘이 든 주까지 weeks주의 주별 정답률·속도(오래된 주부터, 빈 주도 칸을 둔다) */
export function answerWeeks(
  events: readonly ActivityEvent[],
  area: ActivityArea,
  nowMs: number,
  weeks: number,
): AnswerWeek[] {
  const thisMonday = Date.parse(`${weekOf(nowMs)}T12:00:00+09:00`);
  const keys: string[] = [];
  for (let w = weeks - 1; w >= 0; w--)
    keys.push(kstDayKey(thisMonday - w * 7 * DAY_MS));
  const groups = new Map(keys.map((k) => [k, [] as ActivityEvent[]]));
  for (const e of answersOf(events, area)) groups.get(weekOf(e.at))?.push(e);
  return keys.map((week) => {
    const list = groups.get(week) ?? [];
    const correct = list.filter((e) => e.ok).length;
    const m = median(list.flatMap((e) => (e.ms === null ? [] : [e.ms])));
    return {
      week,
      answers: list.length,
      correct,
      percent: list.length ? Math.round((correct / list.length) * 100) : null,
      medianSec: m === null ? null : Math.round(m / 100) / 10,
    };
  });
}

export interface AnswerTotals {
  answers: number;
  correct: number;
  percent: number | null;
}

export function answerTotals(
  events: readonly ActivityEvent[],
  area: ActivityArea,
): AnswerTotals {
  const list = answersOf(events, area);
  const correct = list.filter((e) => e.ok).length;
  return {
    answers: list.length,
    correct,
    percent: list.length ? Math.round((correct / list.length) * 100) : null,
  };
}

export interface WeakSpot {
  key: string;
  label: string;
  answers: number;
  correct: number;
  percent: number;
}

/**
 * 묶음(groupOf)마다 정답률이 낮은 순. 답이 minAnswers보다 적은 묶음은 우연이 커서 뺀다.
 * groupOf가 null을 주면 그 답은 세지 않는다
 */
export function weakSpots(
  events: readonly ActivityEvent[],
  area: ActivityArea,
  groupOf: (item: string) => { key: string; label: string } | null,
  opts: { minAnswers?: number; limit?: number } = {},
): WeakSpot[] {
  return weakSpotsOf(
    answersOf(events, area).map((e) => ({
      item: e.item,
      answers: 1,
      correct: e.ok ? 1 : 0,
    })),
    groupOf,
    opts,
  );
}

/** 문제(또는 기술) 하나의 답 수·맞힌 수 */
export interface Tally {
  item: string;
  answers: number;
  correct: number;
}

/** 간격 반복 카드(본 횟수·틀린 횟수)를 답 수로. 모든 답이 카드에 쌓이는 기록(일문따 드릴 기술)에 쓴다 */
export function tallyCards(
  cards: Readonly<Record<string, { reps: number; lapses: number }>>,
): Tally[] {
  return Object.entries(cards).map(([item, c]) => ({
    item,
    answers: c.reps,
    correct: Math.max(0, c.reps - c.lapses),
  }));
}

/** 묶음마다 합친 정답률이 낮은 순(답이 minAnswers보다 적은 묶음은 뺀다) */
export function weakSpotsOf(
  tallies: readonly Tally[],
  groupOf: (item: string) => { key: string; label: string } | null,
  opts: { minAnswers?: number; limit?: number } = {},
): WeakSpot[] {
  const { minAnswers = 3, limit = 5 } = opts;
  const groups = new Map<string, WeakSpot>();
  for (const t of tallies) {
    const g = groupOf(t.item);
    if (!g) continue;
    const s = groups.get(g.key) ?? {
      key: g.key,
      label: g.label,
      answers: 0,
      correct: 0,
      percent: 0,
    };
    s.answers += t.answers;
    s.correct += t.correct;
    groups.set(g.key, s);
  }
  return [...groups.values()]
    .filter((s) => s.answers >= minAnswers)
    .map((s) => ({ ...s, percent: Math.round((s.correct / s.answers) * 100) }))
    .sort((a, b) => a.percent - b.percent || b.answers - a.answers)
    .slice(0, limit);
}

const ILMUTA_SECTION: Record<string, string> = {
  w: "단어",
  p: "문형",
  c: "회화",
};
const ILMUTA_KIND: Record<string, string> = {
  listen: "듣고 고르기",
  meaning: "뜻 고르기",
  reading: "읽는 법",
  blank: "빈칸 채우기",
  order: "순서 맞추기",
  say: "말할 문장 고르기",
};

/** 일무따 확인 문제 열쇠(L12:w:meaning:01-1#2) → 구역·문제 종류 묶음. 가나로 읽기는 한 묶음 */
export function ilmutaQuizGroup(
  item: string,
): { key: string; label: string } | null {
  if (item === "kana-read") return { key: "kana-read", label: "가나로 읽기" };
  if (!/^L\d+:/.test(item)) return null;
  const [, section, kind] = item.split(":");
  const s = ILMUTA_SECTION[section ?? ""];
  if (!s) return null;
  const k = kind ? ILMUTA_KIND[kind] : undefined;
  return k
    ? { key: `${section}:${kind}`, label: `${s} · ${k}` }
    : { key: section, label: s };
}
