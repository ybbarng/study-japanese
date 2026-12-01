import { KANJI_RANGE } from "@/lib/text/scripts";
import type { Sentence } from "@/lib/textbook/schema";
import type { CueCard } from "./cards";
import { answerForm } from "./fixed-cards";
import { compatible, normalizeJa, similarity, thresholdFor } from "./match";
import { kanaPhones } from "./phonetic";

// 예문 mp3는 소책자 문장을 정해진 차례로 읽는다(단어·문형·회화). 차례를 알면 받아쓰기가 많이 틀려도
// 어느 문장인지 좁힐 수 있다. 바로 맞춘 앞뒤 구간(닻) 사이에서 아직 읽지 않은 문장 조각만 견주므로,
// 닮은 정도 기준을 강의보다 낮춰도 엉뚱한 문장이 붙기 어렵다. 화면을 모르는 순수 함수다.
// 회화로 다지기는 같은 회화를 여러 번 되풀이하므로, 뒤 닻이 앞 닻보다 앞 문장이면 끝에서 처음으로 돈다고 본다.

export interface AlignSegment {
  text: string;
  lang: "ko" | "ja";
}

/** 문장 조각 하나: 소책자 문장 차례(k)와 비교용 글 */
interface Unit {
  k: number;
  plain: string;
  kana: string;
}

/** 조각을 이만큼까지 이어 붙여 한 구간과 견준다(받아쓰기가 두 문장을 한 줄로 붙이기도 한다) */
const MAX_RUN = 4;
/** 닻이 한쪽에만 있을 때 그 너머로 볼 조각 수 */
const OPEN_WINDOW = 4;
/** 좁은 창(조각 수)에서는 기준을 더 낮춘다 */
const NARROW_WINDOW = 8;
/** 대답말 줄 뒤로 나머지를 읽은 줄을 찾을 구간 수(사이의 한국어 뜻 줄·되풀이한 대답을 건너뛴다) */
const NEXT_SPOKEN = 4;
/** 비교용 글 머리의 대답(뗄 때 쓴다) */
const ANSWER_HEAD = /^(?:ううん|うん|いいえ|はい|ええ)/u;
/** 소리로만 견줄 짧은 가나 줄의 최대 글자 수와, 견줄 소리(자모열)의 최소 길이 */
const SHORT_KANA = 4;
const MIN_SOUND_PHONES = 3;
const KANJI_CHAR = new RegExp(`[${KANJI_RANGE}々]`, "u");
const KANJI_CHARS = new RegExp(`[${KANJI_RANGE}々]`, "gu");

/** 문장 끝·쉼표마다 나눈 조각들 */
function partsOf(ja: string): string[] {
  return ja
    .split(/(?<=[。．？！?!、，,…])|\s+/u)
    .filter((p) => normalizeJa(p) !== "");
}

function unitsOf(sentences: Sentence[], toKana: (t: string) => string): Unit[] {
  const out: Unit[] = [];
  sentences.forEach((s, k) => {
    const parts = partsOf(s.ja);
    for (const p of parts)
      out.push({
        k,
        plain: normalizeJa(p),
        kana: normalizeJa(
          parts.length === 1 && s.reading ? s.reading : toKana(p),
        ),
      });
  });
  return out;
}

/** 같은 말을 한 줄에 두 번 받아 적었으면(「AA」) 한 번만 */
export function undoubled(plain: string): string {
  const chars = [...plain];
  const half = chars.length / 2;
  if (chars.length >= 4 && Number.isInteger(half)) {
    const a = chars.slice(0, half).join("");
    if (a === chars.slice(half).join("")) return a;
  }
  return plain;
}

/** 원래 글에서 같은 말이 두 번이면(빈칸·부호를 사이에 둔 「A A」) 앞의 것만 */
export function undoubledText(text: string): string {
  const t = text.trim();
  for (const m of t.matchAll(/[\s\p{P}]+/gu)) {
    const at = m.index ?? 0;
    const left = t.slice(0, at + m[0].length);
    const right = t.slice(at + m[0].length);
    if (right !== "" && normalizeJa(left) === normalizeJa(right))
      return left.trim();
  }
  return t;
}

/** 조각 길이와 창 크기에 따른 기준 */
function need(length: number, windowUnits: number): number {
  if (length <= 2) return 1;
  if (length <= 4) return 0.75;
  return windowUnits <= NARROW_WINDOW ? 0.55 : 0.65;
}

/** 볼 조각 범위들([처음, 끝] 포함) */
function windowOf(
  prev: number | null,
  next: number | null,
  size: number,
): [number, number][] {
  const last = size - 1;
  if (prev !== null && next !== null)
    return prev <= next
      ? [[prev, next]]
      : [
          [prev, last],
          [0, next],
        ];
  if (prev !== null) return [[prev, Math.min(last, prev + OPEN_WINDOW)]];
  if (next !== null) return [[Math.max(0, next - OPEN_WINDOW), next]];
  return [[0, last]];
}

/**
 * 맞추지 못한 일본어 구간을 읽는 차례로 소책자 문장과 맞춘다.
 * cards는 바로 맞춘 결과(구간 전체를 맞춘 카드가 닻), makeCard는 고른 문장으로 카드를 만든다.
 * 새로 맞춘 구간도 다음 구간의 앞 닻이 된다.
 */
export function alignInOrder(
  segments: AlignSegment[],
  cards: Record<string, CueCard>,
  ordered: Sentence[],
  toKana: (t: string) => string,
  makeCard: (sentences: Sentence[]) => CueCard,
): Record<string, CueCard> {
  const units = unitsOf(ordered, toKana);
  if (units.length === 0) return cards;
  const out = { ...cards };
  const keyOf = (s: { ja: string }) => normalizeJa(s.ja);
  const firstUnit = new Map<string, number>();
  const lastUnit = new Map<string, number>();
  units.forEach((u, i) => {
    const key = keyOf(ordered[u.k]);
    if (!firstUnit.has(key)) firstUnit.set(key, i);
    lastUnit.set(key, i);
  });
  /** 구간 전체를 차례 안 문장과 맞춘 카드면 그 조각 범위 */
  const span = (card: CueCard | undefined): [number, number] | null => {
    if (!card?.whole || card.sentences.length === 0) return null;
    const firsts = card.sentences.map((s) => firstUnit.get(keyOf(s)));
    const lasts = card.sentences.map((s) => lastUnit.get(keyOf(s)));
    if (firsts.some((f) => f === undefined)) return null;
    return [
      Math.min(...(firsts as number[])),
      Math.max(...(lasts as number[])),
    ];
  };
  /**
   * 닻 구간이 실제로 읽은 조각 범위. 소책자 항목 하나에 문장이 여럿이면(うん。今、着いたよ。…)
   * 받아쓰기가 그 일부만 한 줄로 적기도 해서, 항목 전체가 아니라 줄 글과 가장 닮은 조각 범위를 닻으로 쓴다
   * (그래야 다음 줄이 같은 항목의 남은 조각과 맞는다).
   */
  const covered = (i: number, range: [number, number]): [number, number] => {
    const [a, b] = range;
    if (a === b) return range;
    const plain = undoubled(normalizeJa(segments[i].text));
    const kana = undoubled(normalizeJa(toKana(segments[i].text)));
    let best: [number, number] = range;
    let bestScore = -1;
    for (let from = a; from <= b; from++)
      for (let to = from; to <= b; to++) {
        const run = units.slice(from, to + 1);
        const score = Math.max(
          similarity(plain, run.map((u) => u.plain).join("")),
          similarity(kana, run.map((u) => u.kana).join("")),
        );
        if (score > bestScore) {
          bestScore = score;
          best = [from, to];
        }
      }
    return best;
  };
  /**
   * 글자로 못 맞춘 짧은 가나 줄(ガス)을 창 안의 낱말 하나짜리 문장과 소리(kanaPhones: 유성·무성을 같게 본다)로
   * 견준다. 소리가 똑같은 문장이 창 안에 하나뿐일 때만 고른다(貸す/課す처럼 둘이면 고르지 않는다).
   * 이 단계가 없으면 앞뒤 맥락 단계(repair.ts)가 소리가 비슷한 이웃 문장(返す)을 붙인다
   */
  const soundAlike = (
    forms: string[],
    ranges: [number, number][],
  ): { from: number; to: number; score: number } | null => {
    const phones = new Set(
      forms
        .filter((f) => !KANJI_CHAR.test(f) && [...f].length <= SHORT_KANA)
        .map(kanaPhones)
        .filter((p) => p.length >= MIN_SOUND_PHONES),
    );
    if (phones.size === 0) return null;
    const hits = new Map<string, number>();
    for (const [a, b] of ranges)
      for (let i = a; i <= b; i++) {
        const sentence = ordered[units[i].k];
        const key = keyOf(sentence);
        if (partsOf(sentence.ja).length !== 1) continue;
        if (phones.has(kanaPhones(units[i].kana)) && !hits.has(key))
          hits.set(key, i);
      }
    if (hits.size !== 1) return null;
    const at = [...hits.values()][0];
    return { from: at, to: at, score: 0 };
  };
  /** i 뒤로 가장 가까운, 대답말만이 아닌 일본어 줄(강사의 뜻 줄·되풀이한 대답은 건너뛴다). 없으면 -1 */
  /**
   * i 앞(dir -1)·뒤(dir 1)로 가장 가까운, 대답말만이 아닌 일본어 줄(강사의 뜻 줄·되풀이한 대답은 건너뛴다).
   * 없으면 -1
   */
  const spokenNear = (i: number, dir: 1 | -1): number => {
    for (let j = i + dir, n = 0; n < NEXT_SPOKEN; j += dir, n++) {
      const s = segments[j];
      if (!s) return -1;
      if (s.lang === "ko" || answerForm(s.text) !== null) continue;
      return normalizeJa(s.text) === "" ? -1 : j;
    }
    return -1;
  };
  const reversed = (s: string) => [...s].reverse().join("");
  /**
   * 줄 j가 문장 whole의 조각 part(대답 앞이나 뒤)를 읽었나. 줄이 차례 안 문장과 맞았으면 그 문장이
   * whole이거나, 그 문장(대답 머리는 뗀다: うん/ううん은 받아쓰기가 뒤바꾼다)이 part와 똑같아야 한다.
   * 아니면 글로 견준다: 조각을 여러 줄로 나눠 읽거나 다른 문장까지 한 줄에 붙여 적기도 하므로, 통째와 함께
   * 짧은 쪽 길이(±1글자: じゃあ/じゃ 같은 늘임)만큼씩 part 쪽 끝(after면 앞, before면 뒤)끼리도 견준다
   */
  const reads = (
    j: number,
    whole: string,
    part: Unit[],
    side: "after" | "before",
  ): boolean => {
    if (j < 0 || part.length === 0) return false;
    const plainPart = part.map((u) => u.plain).join("");
    const kanaPart = part.map((u) => u.kana).join("");
    const line = undoubled(normalizeJa(segments[j].text));
    const lineKana = undoubled(normalizeJa(toKana(segments[j].text)));
    // 뒤 줄이 비슷한 다른 문장(「窓、開けなかった？」)과 맞았어도 글이 조각과 똑같으면 조각을 읽은 것이다
    if (line === plainPart || lineKana === kanaPart) return true;
    const card = cards[String(j)];
    if (card && span(card))
      return card.sentences.some((s) => {
        const key = keyOf(s);
        return (
          key === whole ||
          key === plainPart ||
          key.replace(ANSWER_HEAD, "") === plainPart
        );
      });
    // 긍정·부정만 본다. 한자 하나를 잘못 적은 줄(会わない → 合わない)은 닮은 정도가 가른다
    const noKanji = (s: string) => s.replace(KANJI_CHARS, "");
    if (!compatible(noKanji(line), noKanji(plainPart))) return false;
    const flip = side === "before" ? reversed : (s: string) => s;
    const head = (s: string, n: number) => [...s].slice(0, n).join("");
    const close = (x: string, y: string) => {
      const a = flip(x);
      const b = flip(y);
      const n = Math.min([...a].length, [...b].length);
      let score = similarity(a, b);
      for (const m of [n - 1, n, n + 1])
        if (m > 0)
          score = Math.max(
            score,
            similarity(head(a, n), head(b, m)),
            similarity(head(a, m), head(b, n)),
          );
      return score >= thresholdFor(n);
    };
    return close(line, plainPart) || close(lineKana, kanaPart);
  };
  /**
   * 대답말 줄(answer는 대답의 바른 꼴)을 조각 [from, to]로 볼 만한가. 문장이 곧 그 대답이면 그렇다.
   * 아니면 그 문장의 대답 뒤 조각을 뒤 일본어 줄이, 또는 대답 앞 조각을 앞 일본어 줄이 읽었어야 한다
   * (사이의 한국어 뜻 줄은 건너뛴다). 한쪽에만 조각이 있으면 그쪽 줄이 읽었어야 한다.
   * 낱말을 바꿔 말한 연습(「いいえ?」 뒤 「韓国人です」, 문장은 「いいえ、日本人です」)은 붙이지 않는다
   */
  const answerLeadsInto = (
    i: number,
    answer: string,
    from: number,
    to: number,
  ): boolean => {
    const k = units[from].k;
    const whole = keyOf(ordered[k]);
    if (whole.replace(/ー/gu, "") === answer.replace(/ー/gu, "")) return true;
    // 대답말만 받아 적은 줄은 조각 하나(그 대답)에만 맞춘다(여러 조각을 이으면 말하지 않은 글까지 붙는다)
    if (from !== to) return false;
    const before: Unit[] = [];
    for (let u = from - 1; u >= 0 && units[u].k === k; u--)
      before.unshift(units[u]);
    const after: Unit[] = [];
    for (let u = to + 1; u < units.length && units[u].k === k; u++)
      after.push(units[u]);
    if (before.length === 0 && after.length === 0) return true;
    return (
      reads(spokenNear(i, 1), whole, after, "after") ||
      reads(spokenNear(i, -1), whole, before, "before")
    );
  };
  // 뒤 닻: 바로 맞춘 결과에서 미리 찾아 둔다
  const nextAnchor: (number | null)[] = Array(segments.length).fill(null);
  let upcoming: number | null = null;
  for (let i = segments.length - 1; i >= 0; i--) {
    nextAnchor[i] = upcoming;
    const s = span(cards[String(i)]);
    if (s) upcoming = covered(i, s)[0];
  }

  let prev: number | null = null;
  segments.forEach((seg, i) => {
    const own = span(out[String(i)]);
    if (own) {
      prev = covered(i, own)[1];
      return;
    }
    if (seg.lang !== "ja") return;
    const plain = undoubled(normalizeJa(seg.text));
    if (plain === "") return;
    const forms = [
      ...new Set([plain, undoubled(normalizeJa(toKana(seg.text)))]),
    ];
    const ranges = windowOf(prev, nextAnchor[i], units.length);
    const size = ranges.reduce((n, [a, b]) => n + b - a + 1, 0);
    const next = nextAnchor[i];
    // 같은 점수면 닻에 가까운 조각(방금 읽은 문장을 되풀이하거나 곧 읽을 문장)
    const distance = (from: number, to: number) =>
      Math.min(
        prev === null ? Infinity : Math.abs(from - prev),
        next === null ? Infinity : Math.abs(next - to),
      );
    const sentencesOf = (from: number, to: number): Sentence[] => {
      const picked: Sentence[] = [];
      for (const u of units.slice(from, to + 1))
        if (!picked.includes(ordered[u.k])) picked.push(ordered[u.k]);
      return picked;
    };
    // 대답말 하나뿐인 줄은 「いいえ、～です」 문장의 앞 조각과 늘 같아 보인다. 바로 뒤 줄이 그 문장의
    // 나머지를 읽는 조각만 고르고, 없으면(낱말을 바꿔 말한 연습) 정해진 대답 카드(fixed-cards.ts)가 맡는다
    const answer = answerForm(seg.text);
    // 늘여 적은 대답(えええ·ソー)은 바른 꼴로 견준다
    if (answer && !forms.includes(answer)) forms.push(answer);
    let best: { from: number; to: number; score: number } | null = null;
    for (const [a, b] of ranges)
      for (let from = a; from <= b; from++)
        for (let to = from; to <= b && to < from + MAX_RUN; to++) {
          const run = units.slice(from, to + 1);
          const runPlain = run.map((u) => u.plain).join("");
          const runKana = run.map((u) => u.kana).join("");
          if (!compatible(plain, runPlain)) continue;
          if (answer && !answerLeadsInto(i, answer, from, to)) continue;
          for (const f of forms)
            for (const r of [runPlain, runKana]) {
              const score = similarity(f, r);
              const length = Math.min([...f].length, [...r].length);
              if (score < need(length, size)) continue;
              if (
                !best ||
                score > best.score ||
                (score === best.score &&
                  distance(from, to) < distance(best.from, best.to))
              )
                best = { from, to, score };
            }
        }
    if (!answer) best ??= soundAlike(forms, ranges);
    if (!best) return;
    out[String(i)] = {
      ...makeCard(sentencesOf(best.from, best.to)),
      inferred: true,
    };
    prev = best.to;
  });
  return out;
}
