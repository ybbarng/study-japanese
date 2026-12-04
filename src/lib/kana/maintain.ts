import { type CardId, hasAudio, parseCardId } from "./data";
import { type CardState, dueQueue } from "./srs";
import type { KanaData } from "./state";

/**
 * 날마다 이어지는 짧은 복습. 간격 반복은 상자가 올라갈수록 32일까지 벌어져, 레슨을 다 끝내면
 * 복습할 글자가 없는 날이 이어진다. 그런 날에도 글자를 잊지 않게, 때가 된 글자가 모자라면
 * 오래 안 본 글자로 채운다. 때가 안 된 글자는 맞혀도 상자가 올라가지 않고(srs.ts `review`),
 * 틀리면 상자 0으로 내려가므로 "유지 복습"이 기록을 부풀리지 않는다.
 */

/** 하루 복습 최소 글자 수(때가 된 글자가 이보다 적으면 채운다) */
export const DAILY_MIN = 10;
/** 하루 복습 최대 글자 수 */
export const DAILY_MAX = 20;

export function dailyReviewQueue(
  cards: KanaData["cards"],
  now: number,
  min = DAILY_MIN,
  max = DAILY_MAX,
): { due: CardId[]; extra: CardId[] } {
  const all = cards as Record<CardId, CardState>;
  const due = dueQueue(all, now, max);
  if (due.length >= min) return { due, extra: [] };
  const taken = new Set(due);
  // 오래 안 본 글자부터, 같으면 낮은 상자부터
  const extra = (Object.entries(all) as [CardId, CardState][])
    .filter(([id]) => !taken.has(id))
    .sort(
      ([ka, a], [kb, b]) =>
        a.lastSeen - b.lastSeen || a.box - b.box || (ka < kb ? -1 : 1),
    )
    .slice(0, min - due.length)
    .map(([id]) => id);
  return { due, extra };
}

/**
 * 소리 듣고 쓰기에 낼 글자. 소리 파일이 있는 글자만(듣고 써야 하므로).
 * 마지막에 틀린 글자 → 혼자 써 본 적 없는 글자 → 오래전에 쓴 글자 차례.
 */
export function pickDictation(data: KanaData, count = 5): CardId[] {
  const ids = (Object.keys(data.cards) as CardId[]).filter((id) =>
    hasAudio(parseCardId(id).soundId),
  );
  const score = (id: CardId) => {
    const c = data.cards[id];
    const w = data.writes[id];
    return [
      c && !c.lastCorrect ? 0 : 1,
      w && w.solo > 0 ? 1 : 0,
      w?.last ?? 0,
      c?.lastSeen ?? 0,
    ];
  };
  return ids
    .map((id) => ({ id, s: score(id) }))
    .sort((a, b) => {
      for (let i = 0; i < a.s.length; i++)
        if (a.s[i] !== b.s[i]) return a.s[i] - b.s[i];
      return a.id < b.id ? -1 : 1;
    })
    .slice(0, count)
    .map((x) => x.id);
}
