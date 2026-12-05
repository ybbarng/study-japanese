import { ALL_CARD_IDS, type CardId, cardChar } from "@/lib/kana/data";
import { type Mastery, masteryOf } from "@/lib/kana/srs";
import type { KanaData } from "@/lib/kana/state";

// 가나 통계: 상태 문서(카드 상자·헷갈린 짝)에서 바로 읽는 것. 활동 기록이 쌓이기 전 기록도 보인다.

export const KANA_TOTAL = ALL_CARD_IDS.length;

export type MasteryCounts = Record<Mastery, number>;

/** 상자 단계별 글자 수(전체 KANA_TOTAL자) */
export function masteryCounts(cards: KanaData["cards"]): MasteryCounts {
  const out: MasteryCounts = { none: 0, learning: 0, familiar: 0, solid: 0 };
  for (const id of ALL_CARD_IDS) out[masteryOf(cards[id])] += 1;
  return out;
}

export interface MissedChar {
  id: CardId;
  char: string;
  lapses: number;
  reps: number;
  /** 맞힌 비율(0~100) */
  percent: number;
}

/** 틀린 횟수가 많은 글자(같으면 정답률 낮은 순) */
export function mostMissed(cards: KanaData["cards"], limit = 8): MissedChar[] {
  const out: MissedChar[] = [];
  for (const id of ALL_CARD_IDS) {
    const c = cards[id];
    if (!c || c.lapses <= 0) continue;
    out.push({
      id,
      char: cardChar(id),
      lapses: c.lapses,
      reps: c.reps,
      percent: c.reps
        ? Math.round((Math.max(0, c.reps - c.lapses) / c.reps) * 100)
        : 0,
    });
  }
  return out
    .sort((a, b) => b.lapses - a.lapses || a.percent - b.percent)
    .slice(0, limit);
}

export interface ConfusedPair {
  a: string;
  b: string;
  miss: number;
}

/** 서로 헷갈린 횟수가 많은 짝 */
export function topConfusions(
  confusions: KanaData["confusions"],
  limit = 5,
): ConfusedPair[] {
  const known = new Set<string>(ALL_CARD_IDS);
  return Object.entries(confusions)
    .flatMap(([key, r]) => {
      const [p, q] = key.split("|");
      if (!known.has(p) || !known.has(q)) return [];
      return [
        { a: cardChar(p as CardId), b: cardChar(q as CardId), miss: r.miss },
      ];
    })
    .sort((x, y) => y.miss - x.miss)
    .slice(0, limit);
}

/** 상태 문서 전체 정답률(본 횟수·틀린 횟수 합). 본 적이 없으면 null */
export function overallAccuracy(cards: KanaData["cards"]): number | null {
  let reps = 0;
  let lapses = 0;
  for (const c of Object.values(cards)) {
    if (!c) continue;
    reps += c.reps;
    lapses += c.lapses;
  }
  return reps ? Math.round((Math.max(0, reps - lapses) / reps) * 100) : null;
}
