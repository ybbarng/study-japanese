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

/** 대사 속 문장 하나: 일본어 글 속 자리와 그 뜻 */
export interface SentencePart {
  range: TextRange;
  ko: string;
}

const JA_ENDS = /[^。．？！?!]+[。．？！?!]*/gu;
/** 말끝을 흐린 곳(……)도 문장 끝으로 */
const JA_TRAILS = /[^。．？！?!…]+[。．？！?!…]*/gu;
const JA_COMMAS = /[^。．？！?!、，]+[。．？！?!、，]*/gu;
const KO_ENDS = /(?<=[.?!？！…])\s+/u;
const KO_COMMAS = /(?<=[.?!？！…,])\s+/u;

/** 글을 자른 조각들의 자리. 앞 빈칸은 뺀다(「？ 」처럼 부호와 한 덩어리로 그려져 앞 문장 부호가 딸려 온다) */
function cutPieces(text: string, cut: RegExp): TextRange[] {
  return [...text.matchAll(cut)].map((m) => ({
    start: m.index + m[0].length - m[0].trimStart().length,
    end: m.index + m[0].length,
    only: true,
  }));
}

/** 일본어와 뜻을 같은 수로 나눌 수 있으면 짝지은 조각들 */
function pairParts(
  s: { ja: string; ko: string },
  jaCut: RegExp,
  koCut: RegExp,
): SentencePart[] | null {
  const ja = cutPieces(s.ja, jaCut);
  const ko: string[] = [];
  for (const piece of s.ko.split(koCut)) {
    // 괄호뿐인 조각은 앞 문장에 붙은 상황 설명이다
    if (ko.length > 0 && /^\([^)]*\)$/u.test(piece))
      ko[ko.length - 1] += ` ${piece}`;
    else ko.push(piece);
  }
  if (ja.length < 2 || ja.length !== ko.length) return null;
  return ja.map((range, i) => ({ range, ko: ko[i] }));
}

/** 대사 하나에 든 문장들. 문장이 하나이거나 뜻을 같은 수로 나눌 수 없으면 null */
export function sentenceParts(s: {
  ja: string;
  ko: string;
}): SentencePart[] | null {
  return (
    pairParts(s, JA_ENDS, KO_ENDS) ??
    pairParts(s, JA_TRAILS, KO_ENDS) ??
    pairParts(s, JA_ENDS, KO_COMMAS)
  );
}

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

/** 대사에서 들은 글과 가장 가까운 조각. 대사 전체가 가장 가까우면 part가 null */
function closestPart(
  heard: string,
  s: CueSentence,
): { distance: number; part: SentencePart | null } {
  const distance = (start: number, end: number) =>
    Math.min(...formsOf(s, start, end).map((f) => editDistance(heard, f)));
  let best = distance(0, s.ja.length);
  let found: SentencePart | null = null;
  // 문장으로 나눠 보고, 한 문장을 쉼표에서 끊어 읽은 줄이면 쉼표까지 나눠 본다
  for (const parts of [sentenceParts(s), pairParts(s, JA_COMMAS, KO_COMMAS)]) {
    if (!parts) continue;
    for (let a = 0; a < parts.length; a++)
      for (let b = a; b < parts.length; b++) {
        const { start } = parts[a].range;
        const { end } = parts[b].range;
        const d = distance(start, end);
        if (d >= best) continue;
        best = d;
        found = {
          range: { start, end, only: true },
          ko: parts
            .slice(a, b + 1)
            .map((p) => p.ko)
            .join(" "),
        };
      }
  }
  return { distance: best, part: found };
}

/** 대사 가운데 지금 말한 문장들의 자리와 뜻. 다 말했거나 정할 수 없으면 null */
function spokenSentence(cue: SpokenCue): SentencePart | null {
  const sentences = cue.card?.sentences ?? [];
  if (!cue.card?.whole || sentences.length !== 1) return null;
  const [s] = sentences;
  const heard = normalizeJa(cue.text);
  if (heard === "") return null;
  const { distance: best, part: found } = closestPart(heard, s);
  if (!found) return null;
  const { start, end } = found.range;
  const length = Math.max(
    heard.length,
    normalizeJa(s.ja.slice(start, end)).length,
  );
  if (1 - best / length >= MIN_ALIKE) return found;
  // 문장의 한 토막만 말해 글자 수가 많이 다르면, 그 말이 든 문장이 하나뿐일 때만 그 문장으로 정한다
  const holders = (sentenceParts(s) ?? []).filter(({ range }) =>
    formsOf(s, range.start, range.end).some((f) => f.includes(heard)),
  );
  return holders.length === 1 ? holders[0] : null;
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

interface SpokenPiece {
  /** 몇째 대사의 조각인지 */
  of: number;
  start: number;
  end: number;
  forms: string[];
}

/** 대사들을 쉼표와 문장 끝에서 잘라 늘어놓고, 이어진 조각 가운데 들은 글과 가장 가까운 것을 고른다 */
function closestRun(
  heard: string,
  sentences: CueSentence[],
): { pieces: SpokenPiece[]; kept: SpokenPiece[]; best: number } {
  const pieces = sentences.flatMap((s, of) =>
    cutPieces(s.ja, JA_COMMAS).map(({ start, end }) => ({
      of,
      start,
      end,
      forms: formsOf(s, start, end),
    })),
  );
  let best = Number.POSITIVE_INFINITY;
  let kept = pieces;
  for (let size = pieces.length; size >= 1; size--)
    for (let from = 0; from + size <= pieces.length; from++) {
      const run = pieces.slice(from, from + size);
      const d = Math.min(
        ...[0, 1].map((form) =>
          editDistance(heard, run.map((p) => p.forms[form]).join("")),
        ),
      );
      if (d >= best) continue;
      best = d;
      kept = run;
    }
  return { pieces, kept, best };
}

/** 고른 조각들이 들은 글과 어느 대사인지 정할 만큼 닮았는가 */
function alikeEnough(heard: string, kept: SpokenPiece[], best: number) {
  const length = Math.max(
    heard.length,
    kept.map((p) => p.forms[0]).join("").length,
  );
  return 1 - best / length >= MIN_ALIKE;
}

/** 앞뒤로 더 붙여 볼 대사 수. 두 사람이 빠르게 주고받으면 네댓 마디가 한 줄이 된다 */
const MAX_JOINED = 3;
/** 대사를 더 붙였을 때 들은 글과 이만큼은 가까워져야 한다(「ええ」 같은 두 글자 대답부터) */
const JOIN_GAIN = 2;

/**
 * 이어 읽은 줄의 카드에 앞뒤 대사가 빠졌으면 채운 대사들. 두 사람 말을 한 줄로 받아 적으면 문장을 온전히
 * 말한 대사만 맞춰져, 그 앞뒤로 한 마디만 말한 대사(「…ですか ええ」의 「ええ」)가 화면에서 사라진다.
 * 채울 것이 없으면 null. 덜 말한 쪽은 onlySpokenSentences가 뺀다
 */
export function joinedLines(
  text: string,
  card: { sentences: CueSentence[]; whole: boolean },
  script: CueSentence[],
): CueSentence[] | null {
  const heard = normalizeJa(text);
  const size = card.sentences.length;
  if (!card.whole || size === 0 || heard === "") return null;
  const limit = closestRun(heard, card.sentences).best - JOIN_GAIN;
  let found: { lines: CueSentence[]; best: number } | null = null;
  script.forEach((_, at) => {
    if (!card.sentences.every((s, i) => script[at + i]?.ja === s.ja)) return;
    for (let before = 0; before <= Math.min(MAX_JOINED, at); before++)
      for (let after = 0; after <= MAX_JOINED; after++) {
        const end = at + size + after;
        if (before + after === 0 || end > script.length) continue;
        const lines = script.slice(at - before, end);
        const { best, kept } = closestRun(heard, lines);
        // 「ええと」 한 마디처럼 어느 대사와도 멀거나 원래 대사가 빠지는 쪽이 더 가까우면 이어 읽은 줄이 아니다
        const own = kept.some((p) => p.of >= before && p.of < before + size);
        if (!own || !alikeEnough(heard, kept, best)) continue;
        const better =
          best < (found?.best ?? Number.POSITIVE_INFINITY) ||
          (best === found?.best && lines.length < found.lines.length);
        if (best <= limit && better) found = { lines, best };
      }
  });
  return (found as { lines: CueSentence[] } | null)?.lines ?? null;
}

/**
 * 카드에 대사가 여럿 붙은 줄(두 사람 말을 이어 읽은 줄)에서 말하지 않은 문장을 뺀다.
 * 한 대사 전체와 그 대사 속 낱말이 함께 붙으면 들은 말보다 훨씬 긴 글이 보인다.
 */
export function onlySpokenSentences<
  C extends { sentences: CueSentence[]; whole: boolean },
>(text: string, card: C, joined = false): C {
  const heard = normalizeJa(text);
  if (!card.whole || card.sentences.length < 2 || heard === "") return card;
  // 대본에서 이어 붙인 대사(joined)는 저마다 말한 것이라 글이 겹쳐도 빼지 않는다
  const sentences = joined
    ? card.sentences
    : withoutRepeats(heard, card.sentences);
  const { pieces, best, ...run } = closestRun(heard, sentences);
  let { kept } = run;
  if (pieces.length === 0) return card;
  if (!alikeEnough(heard, kept, best)) return card;
  // 받아쓰기는 「あのう」 같은 머뭇거림을 빼고 적는다. 바로 앞에 있으면 말한 것으로 본다
  const first = pieces.indexOf(kept[0]);
  const before = pieces[first - 1];
  if (before?.of === kept[0].of && FILLERS.has(before.forms[0]))
    kept = [before, ...kept];
  if (kept.length === pieces.length)
    return sentences.length === card.sentences.length
      ? card
      : { ...card, sentences };
  const touched = sentences.filter((_, i) => kept.some((p) => p.of === i));
  // 한 대사만 남으면 그대로 둔다. 그 대사의 어느 문장인지는 화면이 spokenPart로 고른다
  if (touched.length === 1) return { ...card, sentences: touched };
  return {
    ...card,
    sentences: touched.map((s) => {
      const mine = kept.filter((p) => sentences[p.of] === s);
      const { start } = mine[0];
      const { end } = mine[mine.length - 1];
      if (start === 0 && end === s.ja.length) return s;
      return {
        ...s,
        ja: s.ja.slice(start, end).trim(),
        ko: meaningOf(s, start, end),
        ruby: sliceRuby(s.ruby, start, end),
      };
    }),
  };
}

const FILLERS = new Set(["あのう", "あの", "ええと", "えっと"]);

/** 다른 문장 속에 그대로 들어 있고 한 번만 들린 문장을 뺀다(대사 속 낱말이 따로 또 붙은 것) */
function withoutRepeats(
  heard: string,
  sentences: CueSentence[],
): CueSentence[] {
  return sentences.filter((s, i) => {
    const plain = normalizeJa(s.ja);
    return !(
      heard.split(plain).length <= 2 &&
      sentences.some((other, k) => {
        const whole = normalizeJa(other.ja);
        return k !== i && whole.length > plain.length && whole.includes(plain);
      })
    );
  });
}

/** 대사의 [start, end)에 해당하는 뜻. 쉼표까지 짝지을 수 없으면 그 자리가 걸친 문장의 뜻 전체 */
function meaningOf(s: CueSentence, start: number, end: number): string {
  for (const parts of [sentenceParts(s), pairParts(s, JA_COMMAS, KO_COMMAS)]) {
    const inside = parts?.filter(
      (p) => p.range.start >= start && p.range.end <= end,
    );
    if (
      inside?.length &&
      inside[0].range.start === start &&
      inside[inside.length - 1].range.end === end
    )
      return inside.map((p) => p.ko).join(" ");
  }
  return (
    sentenceParts(s)
      ?.filter((p) => p.range.end > start && p.range.start < end)
      .map((p) => p.ko)
      .join(" ") ?? s.ko
  );
}

/** 문장의 [start, end)에 든 글 조각. 읽는 법이 달린 조각은 나누지 않는다(문장 사이에서만 자른다) */
function sliceRuby(
  ruby: CueSentence["ruby"],
  start: number,
  end: number,
): CueSentence["ruby"] {
  let at = 0;
  return ruby.flatMap((seg) => {
    const from = at;
    at += seg.text.length;
    const text = seg.text.slice(
      Math.max(0, start - from),
      Math.max(0, end - from),
    );
    return text === "" ? [] : [{ ...seg, text }];
  });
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
