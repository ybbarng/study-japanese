import type { ContextCue } from "./cues";
import { normalizeJa } from "./match";

// 회화 음성은 긴 대사를 조각내어 읽고(따라 말하기), 자막은 조각마다 그 대사 전체를 보인다. 그대로 두면 같은
// 줄이 두세 번 되풀이되는 것처럼 보여, 지금 읽는 조각이 대사의 어디인지 찾아 나머지를 흐리게 한다.

/** 글 속 자리: start부터 end 앞까지 */
export interface TextRange {
  start: number;
  end: number;
}

/**
 * 이 줄이 카드 문장의 한 조각만 읽었으면 그 자리. 문장을 다 읽었거나, 어디인지 하나로 정할 수 없으면
 * (받아쓰기 표기가 다르거나 같은 말이 두 번 나오면) null.
 */
export function spokenPart(
  cue: Pick<ContextCue, "text" | "card">,
): TextRange | null {
  const sentences = cue.card?.sentences ?? [];
  if (!cue.card?.whole || sentences.length !== 1) return null;
  const ja = sentences[0].ja;
  const heard = normalizeJa(cue.text);
  // 견줄 글의 글자마다 원래 글의 몇째 글자인지
  const from: number[] = [];
  let plain = "";
  for (let i = 0; i < ja.length; i++)
    for (const c of normalizeJa(ja[i])) {
      plain += c;
      from.push(i);
    }
  if (heard === "" || heard.length >= plain.length) return null;
  const at = plain.indexOf(heard);
  if (at < 0 || plain.indexOf(heard, at + 1) >= 0) return null;
  const next = from[at + heard.length] ?? ja.length;
  return { start: from[at], end: next };
}

/** [a, b) 글 조각이 읽는 자리 밖인지 */
export function outside(part: TextRange | null, a: number, b: number): boolean {
  return part !== null && (b <= part.start || a >= part.end);
}
