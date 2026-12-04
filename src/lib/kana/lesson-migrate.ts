import { unit } from "./course";
import { type CardId, cardId } from "./data";
import { LESSONS } from "./lessons";

/**
 * 옛 레슨 기록 옮기기. 2026-12-04까지 가나 레슨은 h1~h9·k1~k9(두 행씩 18개)였고,
 * 지금은 하루 하나 25일 과정(d01~d25)이다. 옛 완료 기록(`KanaData.lessons`)을 새 id로 옮긴다.
 *
 * - 새 글자 날: 그날 글자·표시를 옛 완료 레슨이 모두 가르쳤으면 끝낸 것으로 본다.
 *   끝낸 시각은 그 글자를 가르친 옛 레슨 가운데 가장 늦게 끝낸 시각.
 * - 점검일: 바로 뒤 새 글자 날을 끝냈으면(지나간 날) 끝낸 것으로 본다. 마지막 최종 점검은 옮기지 않는다
 *   (직접 해 보게).
 * - 다리 읽기(read-h 등) 같은 레슨 밖 id는 그대로 둔다. 카드 상태는 id가 글자라 바꿀 것이 없다.
 */

/** 옛 레슨이 가르친 단위(course.ts 단위로 적었다) */
const OLD_UNITS: Record<string, string[]> = {
  h1: ["h-a", "h-k"],
  h2: ["h-s", "h-t"],
  h3: ["h-n", "h-h"],
  h4: ["h-m", "h-y"],
  h5: ["h-r", "h-w"],
  h6: ["h-g", "h-z"],
  h7: ["h-d", "h-b", "h-p"],
  // 옛 h8은 히라가나 장음 표시도 들였지만 지금은 장음 ー를 가타카나 표시로만 센다
  h8: ["h-yoon"],
  h9: ["h-yoonv", "h-sokuon"],
  k1: ["k-a", "k-k", "k-chouon"],
  k2: ["k-s", "k-t"],
  k3: ["k-n", "k-h"],
  k4: ["k-m", "k-y"],
  k5: ["k-r", "k-w"],
  k6: ["k-g", "k-z"],
  k7: ["k-d", "k-b", "k-p"],
  k8: ["k-yoon", "k-yoonv", "k-sokuon"],
  k9: ["k-ext"],
};

export const OLD_LESSON_IDS: readonly string[] = Object.keys(OLD_UNITS);

/** 레슨 기록에 옛 id가 있는지 */
export function hasOldLessons(lessons: Record<string, number>): boolean {
  return OLD_LESSON_IDS.some((id) => id in lessons);
}

/** 옛 레슨 기록을 새 id로 옮긴다. 옛 id가 없으면 그대로 돌려준다(여러 번 불러도 같다) */
export function migrateLessons(
  lessons: Record<string, number>,
): Record<string, number> {
  if (!hasOldLessons(lessons)) return lessons;
  // 단위 → 그 단위를 가르친 옛 레슨을 끝낸 시각
  const taughtAt = new Map<string, number>();
  for (const [old, units] of Object.entries(OLD_UNITS)) {
    const t = lessons[old];
    if (t === undefined) continue;
    for (const u of units) taughtAt.set(u, t);
  }
  const out: Record<string, number> = {};
  for (const [id, t] of Object.entries(lessons))
    if (!(id in OLD_UNITS)) out[id] = t;

  const doneAt: (number | undefined)[] = LESSONS.map((l) => {
    if (l.kind !== "new") return undefined;
    const times = l.units.map((u) => taughtAt.get(u));
    if (times.some((x) => x === undefined)) return undefined;
    return Math.max(...(times as number[]));
  });
  LESSONS.forEach((l, i) => {
    if (l.kind === "check" && !l.final) {
      const next = doneAt
        .slice(i + 1)
        .find((_, k) => LESSONS[i + 1 + k].kind === "new");
      if (next !== undefined) doneAt[i] = next;
    }
  });
  LESSONS.forEach((l, i) => {
    const t = doneAt[i];
    if (t !== undefined && out[l.id] === undefined) out[l.id] = t;
  });
  return out;
}

/** 시험용: 옛 레슨이 가르친 카드 */
export function oldLessonCards(id: string): CardId[] {
  return (OLD_UNITS[id] ?? []).flatMap((u) => {
    const x = unit(u);
    return x.sounds.map((s) => cardId(x.script, s));
  });
}
