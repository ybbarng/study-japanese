import type { CueSentence } from "./cards";
import { type ContextCue, cueText } from "./cues";
import { editDistance, normalizeJa } from "./match";

// 회화 음성은 긴 대사를 조각내어 읽고(따라 말하기), 자막 카드에는 조각마다 그 대사 전체가 붙는다.
// 대사에 문장이 여럿이면 지금 말한 문장과 그 뜻만 보인다(강의의 첫 회화처럼 뒤 문장을 아예 말하지 않기도 한다).
// 한 문장을 나눠 읽은 조각은 뜻을 나눌 수 없어 문장을 다 보이되, 읽지 않는 쪽을 흐리게 한다.

/** 글 속 자리: start부터 end 앞까지 */
export interface TextRange {
  start: number;
  end: number;
  /** 이 자리만 보이고 나머지는 흐리게가 아니라 아예 그리지 않는다 */
  only?: true;
}

type SpokenCue = Pick<ContextCue, "text" | "card">;

/** 문장 끝마다, 그리고 쉼표까지 나누는 두 가지. 일본어와 한국어 조각 수가 같은 쪽만 쓴다 */
const LEVELS = [
  {
    ja: /[^。．？！?!]+[。．？！?!]*/gu,
    ko: /(?<=[.?!…])\s+/u,
  },
  {
    ja: /[^。．？！?!、，]+[。．？！?!、，]*/gu,
    ko: /(?<=[.?!…,])\s+/u,
  },
];

/** 들은 글과 이만큼도 닮지 않았으면 어느 조각인지 정하지 않는다 */
const MIN_ALIKE = 0.5;

/** 문장의 [start, end)를 한자 그대로와 읽는 법으로 */
function formsOf(s: CueSentence, start: number, end: number): string[] {
  let at = 0;
  let kana = "";
  for (const seg of s.ruby) {
    const from = at;
    at += seg.text.length;
    if (at <= start || from >= end) continue;
    kana +=
      seg.reading ?? seg.text.slice(Math.max(0, start - from), end - from);
  }
  return [normalizeJa(s.ja.slice(start, end)), normalizeJa(kana)];
}

/** 대사 가운데 지금 말한 문장들의 자리와 뜻. 다 말했거나 정할 수 없으면 null */
function spokenSentence(
  cue: SpokenCue,
): { range: TextRange; ko: string } | null {
  const sentences = cue.card?.sentences ?? [];
  if (!cue.card?.whole || sentences.length !== 1) return null;
  const [s] = sentences;
  const heard = normalizeJa(cue.text);
  if (heard === "") return null;
  const distance = (start: number, end: number) =>
    Math.min(...formsOf(s, start, end).map((f) => editDistance(heard, f)));
  let best = distance(0, s.ja.length);
  let found: { range: TextRange; ko: string } | null = null;
  for (const level of LEVELS) {
    const ja = [...s.ja.matchAll(level.ja)];
    const ko = s.ko.split(level.ko);
    if (ja.length < 2 || ja.length !== ko.length) continue;
    for (let a = 0; a < ja.length; a++)
      for (let b = a; b < ja.length; b++) {
        const start = ja[a].index;
        const end = ja[b].index + ja[b][0].length;
        const d = distance(start, end);
        if (d >= best) continue;
        best = d;
        found = {
          range: { start, end, only: true },
          ko: ko.slice(a, b + 1).join(" "),
        };
      }
  }
  if (!found) return null;
  const { start, end } = found.range;
  const length = Math.max(
    heard.length,
    normalizeJa(s.ja.slice(start, end)).length,
  );
  return 1 - best / length >= MIN_ALIKE ? found : null;
}

/**
 * 이 줄이 카드 문장의 한 조각만 읽었으면 그 자리. 문장을 다 읽었거나, 어디인지 하나로 정할 수 없으면
 * (받아쓰기 표기가 다르거나 같은 말이 두 번 나오면) null.
 */
export function spokenPart(cue: SpokenCue): TextRange | null {
  const sentence = spokenSentence(cue);
  if (sentence) return sentence.range;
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
  // 한 글자만 모자라면 덜 읽은 것이 아니라 덜 받아 적은 것이다(「ううん」을 「うん」으로)
  if (heard === "" || plain.length - heard.length < 2) return null;
  const at = plain.indexOf(heard);
  if (at < 0 || plain.indexOf(heard, at + 1) >= 0) return null;
  const next = from[at + heard.length] ?? ja.length;
  return { start: from[at], end: next };
}

/** 화면에 보일 카드 문장의 뜻(문장마다). 말한 문장만 보이는 줄이면 그 뜻만 */
export function spokenMeanings(cue: SpokenCue): string[] {
  const sentence = spokenSentence(cue);
  if (sentence) return [sentence.ko];
  return (cue.card?.sentences ?? []).map((s) => s.ko);
}

/** 화면에 실제로 그려지는 글(cueText에서 말하지 않은 문장을 뺀 것) */
export function shownText(cue: ContextCue): string {
  const text = cueText(cue);
  const part = spokenPart(cue);
  return part?.only ? text.slice(part.start, part.end) : text;
}

/** 칩·그림 낱말 가운데 보이지 않는 문장에만 나오는 것을 뺀다. 활용해 글자가 달라진 낱말은 어느 문장인지 몰라 둔다 */
export function spokenWords<T extends { ja: string }>(
  cue: SpokenCue,
  words: T[],
): T[] {
  const part = spokenPart(cue);
  const ja = cue.card?.sentences[0]?.ja;
  if (!part?.only || !ja) return words;
  const shown = ja.slice(part.start, part.end);
  return words.filter((w) => shown.includes(w.ja) || !ja.includes(w.ja));
}

/** [a, b) 글 조각이 읽는 자리 밖인지 */
export function outside(part: TextRange | null, a: number, b: number): boolean {
  return part !== null && (b <= part.start || a >= part.end);
}
