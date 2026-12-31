// 실제 자막에서 "지금 하는 말" 칸에 가장 길게 뜨는 순간을 고르는 순수 함수(longest-cues.test.ts).
// 칸에는 붙든 일본어 줄(과 뜻)과 지금 한국어 말이 함께 뜨므로, 줄 하나가 아니라 그 시각의 칸을 본다.

import { type ContextCue, cueText } from "@/lib/context/cues";
import { stageView } from "@/lib/player/follow";

export interface LongMoment {
  item: string;
  /** 옮겨 갈 재생 위치(초) */
  at: number;
  /** 그때 칸에 다 보여야 하는 글: 붙든 일본어 줄(문장마다 글·뜻)과 지금 말(있는 것만) */
  texts: string[];
  /** 무엇이 가장 길어서 골랐는지 */
  why: string;
}

/** 글 폭 어림: 한글·일본어 1, 로마자·숫자·빈칸 0.5 */
export function textWidth(s: string): number {
  return [...s].reduce(
    (n, c) => n + ((c.codePointAt(0) ?? 0) < 0x250 ? 0.5 : 1),
    0,
  );
}

/** 줄 하나가 칸에 보이는 글. 소책자 문장과 맞춘 줄은 문장마다 글과 뜻이 번갈아 뜨므로 조각으로 나눈다 */
function shownTexts(cue: ContextCue): string[] {
  if (!cue.card?.whole || cue.card.sentences.length === 0)
    return [cueText(cue)];
  return cue.card.sentences.flatMap((s) => (s.ko ? [s.ja, s.ko] : [s.ja]));
}

const WHY = {
  now: "지금 말이 가장 긺",
  held: "일본어 줄이 가장 긺",
  both: "칸 전체가 가장 긺",
} as const;

/**
 * 지금 말·일본어 줄·칸 전체가 가장 긴 순간을 하나씩(같은 순간이면 한 번만).
 * 줄이 시작하고 0.3초 뒤를 본다: 막 옮겼을 때 앞 줄이 걸리지 않게.
 */
export function longestMoments(
  items: { item: string; cues: ContextCue[] }[],
): LongMoment[] {
  const best: Partial<
    Record<keyof typeof WHY, { width: number; moment: LongMoment }>
  > = {};
  for (const { item, cues } of items)
    for (const cue of cues) {
      const at = cue.start + 0.3;
      const v = stageView(cues, at);
      const held = v.held >= 0 ? cues[v.held] : null;
      const now = v.at >= 0 && v.at !== v.held ? cues[v.at] : null;
      const nowWidth = now ? textWidth(cueText(now)) : 0;
      const heldWidth = held ? textWidth(cueText(held)) : 0;
      const meaning = held?.card?.whole
        ? textWidth(held.card.sentences.map((s) => s.ko).join(" "))
        : 0;
      const widths = {
        now: nowWidth,
        held: heldWidth,
        both: nowWidth + heldWidth + meaning,
      };
      for (const key of ["now", "held", "both"] as const) {
        if (widths[key] <= (best[key]?.width ?? 0)) continue;
        const texts = [
          ...(held ? shownTexts(held) : []),
          ...(now ? [cueText(now)] : []),
        ];
        best[key] = {
          width: widths[key],
          moment: { item, at, texts, why: WHY[key] },
        };
      }
    }
  const out: LongMoment[] = [];
  for (const key of ["now", "held", "both"] as const) {
    const m = best[key]?.moment;
    if (m && !out.some((o) => o.item === m.item && o.at === m.at)) out.push(m);
  }
  return out;
}
