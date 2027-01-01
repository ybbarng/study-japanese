import { type ContextCue, cueText } from "@/lib/context/cues";
import {
  compatible,
  normalizeJa,
  similarity,
  thresholdFor,
} from "@/lib/context/match";

// 예문 음성의 자막 줄을 화면에 늘어놓은 문장에 붙인다. 줄마다 따로 가장 닮은 문장을 고르면, 받아쓰기가
// 한 문장을 "대답 + 낱말"로 쪼갰을 때 뒤 조각이 앞쪽 다른 문장(그 낱말만 있는 문장)에 붙어 지금 자리 표시가
// 앞뒤로 튄다. 그래서 줄 전체를 한 번에 보고, 차례대로 나아가는 길 가운데 가장 잘 맞는 것을 고른다.
// 회화처럼 대본을 처음부터 다시 읽으면 되돌아간 뒤 여러 줄이 이어 맞으므로 그때는 되돌아간다.

export interface AlignSentence {
  ja: string;
  ko?: string;
}

/** 앞 문장으로 되돌아가는 데 드는 값. 줄 서너 개만 닮아서는 되돌아가지 않는다 */
const BACK_COST = 3.5;
/** 문장을 건너뛸 때 하나마다 드는 값과 상한 */
const SKIP_COST = 0.05;
const SKIP_COST_MAX = 0.4;
/** 뜻만 맞은 한국어 줄은 일본어 줄보다 약한 근거다 */
const MEANING_WEIGHT = 0.6;

/** 한쪽이 다른 쪽의 조각일 때: 덮은 만큼 0.4~0.9 */
function partScore(part: string, whole: string): number {
  return 0.4 + (0.5 * [...part].length) / [...whole].length;
}

function textScore(a: string, b: string): number {
  if (a === "" || b === "") return 0;
  if (a === b) return 1;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if ([...short].length >= 2 && long.includes(short))
    return partScore(short, long);
  const alike = similarity(a, b);
  return alike >= thresholdFor([...long].length) ? alike * 0.9 : 0;
}

function jaScore(a: string, b: string): number {
  const score = textScore(a, b);
  return score > 0 && score < 1 && !compatible(a, b) ? 0 : score;
}

/** 견주기 좋게 다듬은 글. 뜻 뒤의 `[물건]` 같은 설명은 소리로 읽지 않으므로 뺀다 */
export function comparable(
  sentences: AlignSentence[],
): { ja: string; ko: string }[] {
  return sentences.map((s) => ({
    ja: normalizeJa(s.ja),
    ko: normalizeJa((s.ko ?? "").replace(/\[[^\]]*\]/g, "")),
  }));
}

/** 줄 하나가 문장마다 얼마나 맞는지. 문장은 comparable을 거친 글 */
export function scoresOf(
  cue: ContextCue,
  sentences: { ja: string; ko: string }[],
): number[] {
  if (cue.lang === "ko" && !cue.card?.sentences.length) {
    const heard = normalizeJa(cueText(cue));
    return sentences.map((s) => {
      const score = textScore(heard, s.ko);
      // 한국어 풀이에는 문장 속 낱말이 흔히 나오므로 거의 그대로 읽은 줄만 근거로 삼는다
      return score >= 0.8 ? score * MEANING_WEIGHT : 0;
    });
  }
  const heard = (
    cue.card?.sentences.length
      ? cue.card.sentences.map((s) => s.ja)
      : [cueText(cue)]
  ).map(normalizeJa);
  return sentences.map((s) => Math.max(...heard.map((h) => jaScore(h, s.ja))));
}

/** 줄마다 붙은 문장의 차례. 어느 문장과도 맞지 않는 줄은 -1 */
export function alignSentences(
  cues: ContextCue[],
  sentences: AlignSentence[],
): number[] {
  const n = sentences.length;
  if (n === 0 || cues.length === 0) return cues.map(() => -1);
  const texts = comparable(sentences);
  const scores = cues.map((c) => scoresOf(c, texts));
  // best[i]: 지금 줄까지 보았을 때 문장 i에 머무는 가장 좋은 길의 점수. 첫 문장부터 시작하는 쪽을 조금 더 친다
  let best = texts.map((_, i) => scores[0][i] - skipCost(i));
  const from: number[][] = [];
  for (let c = 1; c < cues.length; c++) {
    const next: number[] = [];
    const back: number[] = [];
    for (let i = 0; i < n; i++) {
      let pick = i;
      let value = best[i];
      for (let j = 0; j < n; j++) {
        const v = best[j] - (j > i ? BACK_COST : skipCost(i - j - 1));
        if (v > value) {
          value = v;
          pick = j;
        }
      }
      next.push(value + scores[c][i]);
      back.push(pick);
    }
    best = next;
    from.push(back);
  }
  let at = best.indexOf(Math.max(...best));
  const path = new Array<number>(cues.length);
  for (let c = cues.length - 1; c >= 0; c--) {
    path[c] = scores[c][at] > 0 ? at : -1;
    if (c > 0) at = from[c - 1][at];
  }
  return path;
}

function skipCost(skipped: number): number {
  return Math.min(SKIP_COST_MAX, Math.max(0, skipped) * SKIP_COST);
}
