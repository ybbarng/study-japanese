// 강의 자막(whisper가 받아 적은 글)의 일본어 구간을 소책자 문장과 맞춘다. 화면을 모르는 순수 함수다.
// whisper 글은 문장부호·가나/한자 표기가 소책자와 조금씩 다르고, 한 구간에 두 문장이 붙기도 한다.
// 그래서 ① 문장부호·공백을 빼고 가타카나를 히라가나로 맞춘 뒤 ② 구간을 문장 끝마다 나눠
// ③ 조각마다 가장 닮은 소책자 문장을 글자 편집 거리로 고른다. 닮은 정도가 기준보다 낮으면 맞추지 않는다.

import { KANJI_RANGE } from "@/lib/text/scripts";

/** 문장부호·기호·공백(장음 ー는 글자로 남긴다) */
const NOISE = /[\s\p{P}\p{S}]/gu;

function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0x60),
  );
}

/** 비교용 글: 반각·전각을 맞추고(NFKC) 가타카나는 히라가나로, 문장부호·공백은 뺀다 */
export function normalizeJa(text: string): string {
  return toHiragana(text.normalize("NFKC")).replace(NOISE, "").toLowerCase();
}

/** 문장 끝(。？！?!)마다 나눈다. 빈 조각은 버린다 */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[。．？！?!])/u)
    .map((s) => s.trim())
    .filter((s) => normalizeJa(s) !== "");
}

/** 글자 편집 거리(Levenshtein) */
export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  if (x.length === 0) return y.length;
  if (y.length === 0) return x.length;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[y.length];
}

/** 두 비교용 글이 닮은 정도(0~1). 1이면 같다. 편집 거리를 긴 쪽 길이로 나눠 뺀다 */
export function similarity(a: string, b: string): number {
  if (a === "" || b === "") return 0;
  if (a === b) return 1;
  return 1 - editDistance(a, b) / Math.max([...a].length, [...b].length);
}

/**
 * 맞춘 것으로 볼 기준. 짧은 글은 몇 글자만 같아도 닮아 보이므로 더 엄격하게 본다.
 * 두 글자 이하는 똑같아야 하고, 여덟 글자까지는 0.78, 그보다 길면 0.7.
 * 강의는 소책자 문장의 낱말만 바꿔 말하기도 해서(山/川), 너무 너그러우면 다른 문장을 띄운다.
 */
export function thresholdFor(length: number): number {
  if (length <= 2) return 1;
  if (length <= 8) return 0.78;
  return 0.7;
}

const NEGATIVE = /な(?:い|かった|くて|く)|ません|ず(?:に|$)/g;
const KANJI = new RegExp(`[${KANJI_RANGE}々]`, "gu");

function negatives(s: string): number {
  return s.match(NEGATIVE)?.length ?? 0;
}

/**
 * 글자는 닮아도 뜻이 다른 짝을 거른다.
 * ① 부정 표현(ない·なかった·ません…) 수가 다르면 긍정·부정이 뒤집힌 문장이다.
 * ② 둘 다 한자가 있는데 같은 한자가 하나도 없으면 다른 낱말을 넣은 문장이다(山/川).
 * ③ 한쪽은 はい로, 다른 쪽은 いいえ로 시작한다(대답이 뒤집혔다).
 * 대답 머리 うん/ううん은 받아쓰기가 자주 뒤바꿔 적으므로 가르지 않는다.
 */
export function compatible(a: string, b: string): boolean {
  if (negatives(a) !== negatives(b)) return false;
  const yesNo = (s: string) =>
    s.startsWith("はい") ? 1 : s.startsWith("いいえ") ? -1 : 0;
  if (yesNo(a) * yesNo(b) < 0) return false;
  return kanjiAgree(a, b);
}

/** 둘 다 한자가 있으면 같은 한자가 하나라도 있어야 한다(한쪽이라도 한자가 없으면 가를 수 없어 맞다고 본다) */
export function kanjiAgree(a: string, b: string): boolean {
  const ka = new Set(a.match(KANJI) ?? []);
  const kb = b.match(KANJI) ?? [];
  return ka.size === 0 || kb.length === 0 || kb.some((k) => ka.has(k));
}

/** 맞출 후보 하나. forms는 같은 문장의 여러 비교용 글(한자 표기, 읽는 법으로 푼 가나 표기) */
export interface MatchCandidate {
  forms: string[];
}

export interface PieceMatch {
  /** 자막 구간 속 조각(원래 글) */
  piece: string;
  /** 맞춘 후보의 차례. 못 맞췄으면 -1 */
  index: number;
  score: number;
  /** 한자가 어긋나 글만으로는 믿기 어려운 짝(옆 한국어 줄로 확인해야 쓴다, bestCandidate) */
  doubtful?: boolean;
  /** doubtful일 때 기준을 넘은 믿기 어려운 후보 전부(닮은 차례). 옆 한국어 줄로 이 가운데서 고른다 */
  alternatives?: number[];
}

/**
 * 자막 조각 하나에 가장 닮은 후보. pieceForms도 여러 비교용 글(원래 글, 가나로 푼 글)을 받는다.
 * 첫 글은 원래 글(한자 표기)이고, 후보 forms의 첫 글도 원래 글이다. 가나로 푼 글끼리는 한자가 사라져
 * 소리만 같은 다른 낱말(暑い/熱い)이나 받아쓰기가 틀린 다른 낱말(電気/テスト)도 닮아 보인다.
 * 그래서 원래 글끼리 한자가 하나도 같지 않으면(kanjiAgree) 다른 글자가 MISHEARD_EDITS개 이하일 때만
 * (소리 하나를 잘못 들은 한자 息/駅, 같은 소리의 다른 한자 雨/飴) 맞추고, 같은 점수면 한자가 맞는 후보를 고른다.
 * 같은 소리 낱말 가운데 어느 것인지는 앞뒤 한국어 줄을 아는 쪽(cards.ts의 homophoneChoice)이 마저 가른다.
 * 그보다 많이 다르면 맞추지 않되, 맞출 것이 하나도 없을 때는 가장 닮은 것을 doubtful로 내준다
 * (받아쓰기가 낱말을 크게 틀린 줄 「アガに褒めて」: 옆 한국어 줄이 그 문장 뜻이면 쓴다, cards.ts).
 * 기준에 못 미치면 index -1.
 */
export function bestCandidate(
  pieceForms: string[],
  candidates: MatchCandidate[],
): {
  index: number;
  score: number;
  doubtful?: boolean;
  alternatives?: number[];
} {
  let best = { index: -1, score: 0 };
  let bestAgrees = false;
  let doubt = { index: -1, score: 0 };
  const doubts = new Map<number, number>();
  const written = pieceForms[0] ?? "";
  for (let i = 0; i < candidates.length; i++) {
    const agrees = kanjiAgree(written, candidates[i].forms[0] ?? "");
    for (const p of pieceForms) {
      if (p === "") continue;
      for (const f of candidates[i].forms) {
        const score = similarity(p, f);
        const need = thresholdFor(Math.min([...p].length, [...f].length));
        if (score < need || !compatible(p, f)) continue;
        if (!agrees && editDistance(p, f) > MISHEARD_EDITS) {
          if (score > doubt.score) doubt = { index: i, score };
          doubts.set(i, Math.max(score, doubts.get(i) ?? 0));
          continue;
        }
        if (
          score > best.score ||
          (score === best.score && agrees && !bestAgrees)
        ) {
          best = { index: i, score };
          bestAgrees = agrees;
        }
      }
    }
  }
  if (best.index < 0 && doubt.index >= 0)
    return {
      ...doubt,
      doubtful: true,
      alternatives: [...doubts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([k]) => k),
    };
  return best;
}

/** 원래 글끼리 한자가 어긋나는 후보를 받아쓰기 오타로 보고 맞출 때 다른 글자 수의 상한 */
const MISHEARD_EDITS = 2;

/**
 * 자막 구간 하나를 문장 끝마다 나눠 조각마다 후보를 맞춘다.
 * toKana는 한자 낱말을 읽는 법으로 푸는 함수(없으면 원래 글만 비교한다).
 */
export function matchSegment(
  text: string,
  candidates: MatchCandidate[],
  toKana: (text: string) => string = (t) => t,
): PieceMatch[] {
  if (candidates.length === 0) return [];
  return splitSentences(text).map((piece) => {
    const forms = [
      ...new Set([normalizeJa(piece), normalizeJa(toKana(piece))]),
    ];
    return { piece, ...bestCandidate(forms, candidates) };
  });
}
