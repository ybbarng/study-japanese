import {
  type Glossary,
  hasKanji,
  type RubySegment,
  rubySegments,
  splitOkurigana,
} from "@/lib/ilmuta/ruby";
import { pictureOf } from "@/lib/pictures";
import { KANJI_RANGE } from "@/lib/text/scripts";
import type { Sentence } from "@/lib/textbook/schema";
import { alignInOrder, undoubled } from "./align";
import type { CueCard, CueOrigin, CueWord } from "./card-schema";
import { type FixedSource, fixedCards } from "./fixed-cards";
import {
  bestCandidate,
  kanjiAgree,
  type MatchCandidate,
  matchSegment,
  normalizeJa,
  type PieceMatch,
  similarity,
  splitSentences,
} from "./match";
import { jamoDistance } from "./meaning";
import { rubyFromReading } from "./reading-ruby";
import { type RepairSegment, repairCards, wordSentence } from "./repair";
import { plainForm } from "./review";
import { bookGroups } from "./review-book";
import {
  counterFitsAt,
  inflectedFitsAt,
  kanjiCompounds,
  wordFitsAt,
} from "./word-bounds";

// 자막의 일본어 구간마다 붙일 "맥락 카드": 맞춘 소책자 문장(정확한 글·읽는 법·뜻)과 구간 속 낱말.
// 서버가 자막을 내줄 때 만들어 붙인다(화면은 소책자 전체를 받지 않아도 된다).
// 카드의 꼴은 card-schema.ts에 있다(재생 화면이 이 파일의 그림 표·맞추기 코드를 받지 않게).

export {
  type CueCard,
  type CueOrigin,
  type CueSentence,
  type CueWord,
  cueCardSchema,
  cueOriginSchema,
  cueSentenceSchema,
  cueWordSchema,
} from "./card-schema";

/**
 * 낱말의 다른 꼴(활용한 꼴): 받아 적은 글에 form이 나오면 word(사전형) 칩을 단다.
 * 활용 엔진이 만든 꼴만 쓴다(conjugations.ts). 받아 적은 글을 엄격하게 볼 때만 찾는다
 */
export interface InflectedWord {
  form: string;
  word: CueWord;
}

/** 카드를 만들 재료 */
export interface CardSource {
  /** 맞출 문장(소책자 문장, 또는 자막에서 받아 적은 짝) */
  sentences: Sentence[];
  /** 문장 출처. 없으면 소책자 */
  origin?: CueOrigin;
  /** 한자 낱말 → 읽는 법(문장에 후리가나를 단다) */
  glossary: Glossary;
  /**
   * 받아 적은 글에 읽는 법을 달 때 더 쓸 낱말(읽기가 하나뿐인 사전 색인 낱말, 드릴 낱말의 활용한 꼴).
   * 자리 확인(word-bounds.ts)은 그대로 거친다. 없으면 glossary만
   */
  heardGlossary?: Glossary;
  /**
   * 받아 적은 문장의 읽는 법(Claude가 문장마다 적은 히라가나, sentence-readings.ts). 열쇠는 plainForm(ja).
   * 있으면 그 읽기를 한자 덩어리마다 나눠 단다(reading-ruby.ts)
   */
  sentenceReadings?: ReadonlyMap<string, string>;
  /** 낱말 카드로 띄울 낱말 */
  words: CueWord[];
  /** 이 강·과에서 익히는 낱말. 한글 소리나 가나로 적힌 곳을 찾는다(repair.ts). 없으면 찾지 않는다 */
  focus?: CueWord[];
  /** 예문 mp3가 소책자 문장을 읽는 차례. 있으면 차례로 한 번 더 맞춘다(align.ts) */
  ordered?: Sentence[];
  /** 맞추지 못한 짧은 줄을 알아볼 정해진 재료(대답·문형 틀·활용형, fixed-cards.ts) */
  fixed?: FixedSource;
  /** 받아 적은 글에서 찾을 낱말의 활용한 꼴 */
  inflected?: InflectedWord[];
  /** 받아 적은 글에서만 더 찾을 낱말(사전 색인). words에 같은 표기가 있으면 words가 먼저다 */
  heardOnlyWords?: CueWord[];
  /** 소책자에 원문이 없는 오디오인가(맞추지 못한 일본어 줄에 noBookText를 단다) */
  noBookText?: boolean;
}

/** 한 구간에 보일 낱말은 이만큼까지 */
const MAX_WORDS = 6;

/** 문장의 읽는 법. 받아 적은 글(transcript)이면 자리가 확인된 낱말에만 단다(word-bounds.ts) */
function rubyOf(s: Sentence, source: CardSource): RubySegment[] {
  if (source.origin === "transcript") return heardRuby(s.ja, s.reading, source);
  if (s.reading && s.reading !== s.ja && hasKanji(s.ja))
    return splitOkurigana(s.ja, s.reading);
  return rubySegments(s.ja, source.glossary);
}

/**
 * 받아 적은 글의 읽는 법: 문장 읽기(교정 파일·문장 읽기 파일)가 있으면 한자 덩어리마다 나눠 달고,
 * 없거나 글과 맞지 않으면 자리가 확인된 낱말에만 단다(사전 색인·활용한 꼴까지)
 */
function heardRuby(
  text: string,
  reading: string | null | undefined,
  source: CardSource,
): RubySegment[] {
  const glossary = source.heardGlossary ?? source.glossary;
  const known = reading ?? source.sentenceReadings?.get(plainForm(text));
  return rubyFromReading(text, known, glossary);
}

/** 문장 글 속 낱말. 받아 적은 글로 만든 카드면 낱말 칩도 자리가 확인된 것만(활용한 꼴까지) */
function wordsIn(text: string, source: CardSource): CueWord[] {
  return source.origin === "transcript"
    ? heardWords(text, source)
    : findWords(text, source.words, MAX_WORDS);
}

/** 받아 적은 자막 글 속 낱말: 출처와 상관없이 늘 자리가 확인된 것만, 활용한 꼴까지 찾는다 */
function heardWords(text: string, source: CardSource): CueWord[] {
  return findWords(
    text,
    heardVocabulary(source),
    MAX_WORDS,
    true,
    source.inflected,
  );
}

const heardCache = new WeakMap<CardSource, CueWord[]>();

/** 받아 적은 글에서 찾을 낱말: words에 사전 색인 낱말을 겹치지 않게 보탠다(재료마다 한 번) */
function heardVocabulary(source: CardSource): CueWord[] {
  if (!source.heardOnlyWords?.length) return source.words;
  const hit = heardCache.get(source);
  if (hit) return hit;
  const have = new Set(source.words.map((w) => w.ja));
  const out = [
    ...source.words,
    ...source.heardOnlyWords.filter((w) => !have.has(w.ja)),
  ];
  heardCache.set(source, out);
  return out;
}

/** 두 낱말 목록을 겹치지 않게 잇는다(MAX_WORDS까지) */
function joinWords(a: CueWord[], b: CueWord[]): CueWord[] {
  const out = [...a];
  for (const w of b) if (!out.some((x) => x.ja === w.ja)) out.push(w);
  return out.slice(0, MAX_WORDS);
}

/** 문장 꼴로 볼 만한 받아쓰기의 최소 글자 수(부호 빼고). 짧은 소리(さあ·イル)는 잡음이 많다 */
const MIN_HEARD_SENTENCE = 6;

/**
 * 원문이 없는 오디오의 맞추지 못한 일본어 줄을 "받아 적은 글"로 보일 만한가:
 * 자리가 확인된 낱말이 있거나, 히라가나가 든 충분히 긴 문장 꼴이다.
 */
export function heardLineWorthShowing(text: string, words: CueWord[]) {
  if (words.length > 0) return true;
  const plain = normalizeJa(text);
  return [...plain].length >= MIN_HEARD_SENTENCE && /[ぁ-ゖ]/u.test(text);
}

/** 한자 낱말을 읽는 법으로 푼 글(비교용) */
export function kanaOf(text: string, glossary: Glossary): string {
  return rubySegments(text, glossary)
    .map((s) => s.reading ?? s.text)
    .join("");
}

/** 같은 글의 문장은 하나만 남긴다(회화 Basic·Advanced에 같은 문장이 두 번 나온다) */
function uniqueSentences(sentences: Sentence[]): Sentence[] {
  const seen = new Set<string>();
  return sentences.filter((s) => {
    const key = normalizeJa(s.ja);
    if (key === "" || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const hangulOf = (t: string) => t.replace(/[^가-힣]/gu, "");

/** 받아쓰기 오타로 볼 다른 글자 수의 상한 */
const MAX_TYPO_SYLLABLES = 2;

/**
 * 한글만 남긴 두 뜻이 받아쓰기 오타 차이인가(「물을」→「무들」, 「선물」→「산물」).
 * 글자 수가 같고, 다른 글자가 둘 이하이면서 전체의 절반을 넘지 않고, 다른 글자마다 자모 하나만 다르다.
 * 닮음 비율 하나로 보면 짧은 말의 다른 뜻(「가세요」·「오세요」는 세 글자 중 둘이 같다)이 합쳐진다.
 * 글자 수가 다른 짝(「앉으세요」·「드세요」)과 자모 둘 이상 다른 글자(가→와)는 다른 말로 본다
 */
function heardTypo(x: string, y: string): boolean {
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) {
    if (x[i] === y[i]) continue;
    if (jamoDistance(x[i], y[i]) !== 1) return false;
    diff++;
  }
  return diff <= MAX_TYPO_SYLLABLES && diff * 2 <= x.length;
}

/**
 * 두 한국어 뜻이 같은 뜻인가: 한글만 남겨 같거나 한쪽이 다른 쪽을 품는다(빈 뜻은 어느 뜻과도 같다).
 * heard면(받아 적은 뜻) 받아쓰기 오타 차이(heardTypo)도 같은 뜻으로 본다
 */
function sameMeaning(a: string, b: string, heard: boolean): boolean {
  const x = hangulOf(a);
  const y = hangulOf(b);
  if (x === "" || y === "" || x.includes(y) || y.includes(x)) return true;
  return heard && heardTypo(x, y);
}

/**
 * 같은 글·같은 뜻의 문장은 하나만 남긴다. 같은 글이라도 뜻이 다르면 둘 다 남긴다
 * (짧은 말은 자리에 따라 뜻이 다르다: 앉으라는 말·먹으라는 말). 어느 짝을 쓸지는 contextChoice가 고른다.
 * heard면 뜻이 받아 적은 글이라 오타를 같은 뜻으로 본다
 */
function distinctSentences(sentences: Sentence[], heard: boolean): Sentence[] {
  const kept = new Map<string, Sentence[]>();
  return sentences.filter((s) => {
    const key = normalizeJa(s.ja);
    if (key === "") return false;
    const same = kept.get(key) ?? [];
    if (same.some((k) => sameMeaning(k.ko, s.ko, heard))) return false;
    kept.set(key, [...same, s]);
    return true;
  });
}

/**
 * 낱말 칩이 카드 문장을 되풀이하나(단어 코너: 문장이 곧 그 낱말): 문장부호를 뺀 글이 같고,
 * 낱말 뜻(쉼표로 나눈 뜻마다)이 문장 뜻에 다 들어 있다(한글만 견준다, 차례는 보지 않는다).
 * 글이 같아도 낱말 뜻이 더 말해 주면(문장은 그 자리 뜻 「앉으세요」, 칩은 낱말 뜻 「어서 ~(하세요)」,
 * 또는 칩에만 있는 다른 뜻·쓰임 설명) 남긴다
 */
function repeatsSentence(
  w: CueWord,
  sentences: readonly { ja: string; ko: string }[],
): boolean {
  const key = normalizeJa(w.ja);
  const senses = w.ko.split(/[,，/]/u).map(hangulOf);
  return sentences.some((s) => {
    if (normalizeJa(s.ja) !== key) return false;
    const meaning = hangulOf(s.ko);
    return senses.every((sense) => meaning.includes(sense));
  });
}

/** 한국어 뜻 줄이 짝의 뜻과 맞는 정도로 볼 최소 닮음(한글만 견준다) */
const NEIGHBOR_MEANING_SIMILARITY = 0.8;

/**
 * 같은 글로 뜻이 다른 짝이 여럿일 때 이 줄에 맞는 짝을 고른다.
 * 바로 뒤 한국어 줄(뜻을 읽은 줄)을 먼저, 없거나 가르지 못하면 바로 앞 한국어 줄을 본다.
 * 그 줄과 뜻이 맞는 짝이 하나뿐일 때만 고르고, 아니면 처음 맞춘 짝을 그대로 둔다.
 */
function contextChoice(
  index: number,
  sentences: Sentence[],
  segments: RepairSegment[],
  i: number,
): number {
  const key = normalizeJa(sentences[index].ja);
  const same = sentences.flatMap((s, k) =>
    normalizeJa(s.ja) === key && hangulOf(s.ko) !== "" ? [k] : [],
  );
  if (same.length < 2) return index;
  return neighborFit(same, sentences, segments, i) ?? index;
}

/**
 * 바로 뒤 한국어 줄(뜻을 읽은 줄)을 먼저, 없거나 가르지 못하면 바로 앞 한국어 줄을 보고
 * 그 줄과 뜻이 맞는 짝이 하나뿐이면 그 짝. 아니면 null
 */
function neighborFit(
  options: number[],
  sentences: Sentence[],
  segments: RepairSegment[],
  i: number,
): number | null {
  for (const near of [segments[i + 1], segments[i - 1]]) {
    if (near?.lang !== "ko") continue;
    const line = hangulOf(near.text);
    if (line === "") continue;
    const fits = options.filter((k) => {
      const ko = hangulOf(sentences[k].ko);
      return (
        ko !== "" &&
        (line.includes(ko) ||
          ko.includes(line) ||
          heardTypo(line, ko) ||
          similarity(line, ko) >= NEIGHBOR_MEANING_SIMILARITY)
      );
    });
    if (fits.length === 1) return fits[0];
  }
  return null;
}

const KANJI_CHARS = new RegExp(`[${KANJI_RANGE}々]`, "gu");

/**
 * 가까운 일본어 줄(뒤·앞, 그다음 둘째 뒤·앞)에 같은 소리 문장 가운데 하나에만 있는 한자가 나오면 그 문장
 * (「…飴を渡しますか」 다음 줄 「あめですか」). 가장 가까운 줄에서 하나로 갈리면 고르고, 아니면 null
 */
function neighborKanjiFit(
  options: number[],
  sentences: Sentence[],
  segments: RepairSegment[],
  i: number,
): number | null {
  const kanji = options.map(
    (k) => new Set(sentences[k].ja.match(KANJI_CHARS) ?? []),
  );
  const own = kanji.map((set, n) =>
    [...set].filter((c) => kanji.every((other, m) => m === n || !other.has(c))),
  );
  if (own.every((chars) => chars.length === 0)) return null;
  for (const j of [i + 1, i - 1, i + 2, i - 2]) {
    const near = segments[j];
    if (near?.lang !== "ja") continue;
    const fits = options.filter((_, n) =>
      own[n].some((c) => near.text.includes(c)),
    );
    if (fits.length === 1) return fits[0];
    if (fits.length > 1) return null;
  }
  return null;
}

/**
 * 소리가 같은 다른 낱말 문장(暑い/熱い, 雨/飴) 가운데 이 줄에 맞는 것을 고른다.
 * 받아쓰기는 같은 소리 낱말의 한자를 자주 바꿔 적으므로 옆 한국어 줄 뜻(neighborFit),
 * 낱말 목록 차례(neighborOrderFit), 옆 일본어 줄의 한자(neighborKanjiFit)를 먼저 본다.
 * 옆 줄로 가르지 못하면 받아 적은 한자와 같은 쪽(bestCandidate가 이미 고른 쪽)을 둔다.
 * 고른 문장이 받아 적은 글과 한자가 어긋나는 같은 소리 문장이고 옆 줄도 뒷받침하지 않으면 -1(붙이지 않는다)
 */
function homophoneChoice(
  index: number,
  piece: string,
  sentences: Sentence[],
  segments: RepairSegment[],
  i: number,
  toKana: (t: string) => string,
  exactIndex: (j: number) => number = () => -1,
): number {
  const key = kanaKeyOf(sentences[index], toKana);
  const same = sentences.flatMap((s, k) =>
    kanaKeyOf(s, toKana) === key ? [k] : [],
  );
  // 글까지 같은 문장끼리(뜻만 다른 そうですか)는 뜻 고르기(contextChoice)가 이미 골랐다
  const kinds = new Set(same.map((k) => normalizeJa(sentences[k].ja)));
  const fit =
    kinds.size > 1
      ? (neighborFit(same, sentences, segments, i) ??
        neighborOrderFit(same, segments, i, exactIndex) ??
        neighborKanjiFit(same, sentences, segments, i))
      : null;
  if (fit !== null) return fit;
  const written = normalizeJa(piece);
  if (normalizeJa(toKana(piece)) !== key) return index;
  // 가나로만 적혀 같은 소리의 다른 낱말 문장 둘 이상과 같으면 어느 것인지 모른다
  if (!hasKanji(piece)) return kinds.size > 1 ? -1 : index;
  if (kanjiAgree(written, normalizeJa(sentences[index].ja))) return index;
  // 받아 적은 한자와 다른 같은 소리 문장: 그 강에 하나뿐이면 받아쓰기가 한자를 잘못 적은 것으로 보고 두되,
  // 옆 한국어 줄이 있는데 뜻이 맞지 않으면(暑い 옆 「덥다」, 카드는 熱い) 다른 낱말이라 붙이지 않는다
  if (kinds.size > 1) return -1;
  if (nearestKorean(segments, i) === null) return index;
  return neighborFit(same, sentences, segments, i) ?? -1;
}

/** 문장의 읽는 법(비교용 가나) */
function kanaKeyOf(s: Sentence, toKana: (t: string) => string): string {
  return normalizeJa(s.reading ?? toKana(s.ja));
}

/** 낱말 목록 차례를 볼 때 앞뒤로 살필 구간 수 */
const ORDER_NEAR = 4;

/**
 * 소책자를 차례로 읽는 자리(낱말 코너·회화)에서 같은 소리 문장(熱い/暑い, 뜻이 다른 そうですか)을 차례로 가른다.
 * 뒤로 가장 가까운, 소책자 문장과 맞는 일본어 줄이 소책자의 n번째면 n-1번째 문장,
 * 앞으로 가장 가까운 그런 줄이 p번째면 p+1번째 문장이 이 줄이다(한국어 뜻 줄, 아무 문장과도 맞지 않는 줄,
 * 같은 소리 줄은 건너뛴다). 바로 옆 차례의 후보가 없거나 앞뒤가 다른 문장을 가리키면 null
 */
function neighborOrderFit(
  options: number[],
  segments: RepairSegment[],
  i: number,
  exactIndex: (j: number) => number,
): number | null {
  const look = (dir: 1 | -1): number | null => {
    for (let j = i + dir, n = 0; n < ORDER_NEAR; j += dir, n++) {
      const s = segments[j];
      if (!s) return null;
      if (s.lang === "ko") continue;
      const k = exactIndex(j);
      if (k < 0 || options.includes(k)) continue;
      const want = k - dir;
      return options.includes(want) ? want : null;
    }
    return null;
  };
  const after = look(1);
  const before = look(-1);
  if (after !== null && before !== null) return after === before ? after : null;
  return after ?? before;
}

/**
 * 소책자에 원문이 없는 오디오에서, 줄이 「대답 + 말 + 소책자 문장의 대답 뒤 나머지」 꼴이면 그 문장
 * (「いいえ、12時に寝ませんでした」 → 「いいえ、寝ませんでした。」). 대답은 긍정·부정이 같아야 하고,
 * 나머지는 한자가 든 네 글자 이상이어야 한다. 그런 문장이 하나뿐일 때만 고르고, 아니면 found 그대로
 */
function answerTailMatch(
  text: string,
  sentences: Sentence[],
  toKana: (t: string) => string,
  found: PieceMatch[],
): PieceMatch[] {
  const split = (s: string) => {
    const m = s.match(/^(いいえ|いえ|ううん|うん|はい|ええ)/u);
    if (!m) return null;
    const no = /^(いいえ|いえ|ううん)$/u.test(m[1]);
    return { no, rest: s.slice(m[1].length) };
  };
  const line = split(normalizeJa(text));
  const lineKana = split(normalizeJa(toKana(text)));
  if (!line || !lineKana) return found;
  const hits = new Set<number>();
  sentences.forEach((s, k) => {
    const head = split(normalizeJa(s.ja));
    const headKana = split(kanaKeyOf(s, toKana));
    if (!head || !headKana || head.no !== line.no) return;
    if ([...head.rest].length < 4 || !hasKanji(head.rest)) return;
    if (line.rest === head.rest) return;
    if (line.rest.endsWith(head.rest) || lineKana.rest.endsWith(headKana.rest))
      hits.add(k);
  });
  if (hits.size !== 1) return found;
  return [{ piece: text, index: [...hits][0], score: 0 }];
}

/** 바로 뒤(없으면 바로 앞) 한국어 줄의 한글. 없으면 null */
function nearestKorean(segments: RepairSegment[], i: number): string | null {
  for (const near of [segments[i + 1], segments[i - 1]]) {
    if (near?.lang !== "ko") continue;
    const line = hangulOf(near.text);
    if (line !== "") return line;
  }
  return null;
}

/** 소책자 항목 안 문장 조각을 따로 비교할 때 조각의 최소 길이(짧은 맞장구는 여러 항목에 걸린다) */
const MIN_PART_LENGTH = 6;

/**
 * 소책자 항목 하나의 비교용 글들: 통째(한자 표기·가나 표기), 그리고 한 항목에 문장이 여럿이면
 * 충분히 긴 문장 조각마다. 강의는 항목 속 한 문장만 읽기도 한다.
 */
export function candidateForms(
  s: Sentence,
  toKana: (text: string) => string,
): string[] {
  const forms = [normalizeJa(s.ja), normalizeJa(s.reading ?? toKana(s.ja))];
  const parts = splitSentences(s.ja);
  if (parts.length > 1)
    for (const p of parts) {
      const plain = normalizeJa(p);
      if ([...plain].length < MIN_PART_LENGTH) continue;
      forms.push(plain, normalizeJa(toKana(p)));
    }
  return [...new Set(forms.filter((f) => f !== ""))];
}

/** 낱말 카드에 띄울 만한 낱말: 한자가 있거나 가나 세 글자 이상(짧은 가나는 문장 속에서 잘못 걸린다) */
function wordWorthShowing(w: CueWord): boolean {
  return hasKanji(w.ja) || [...w.ja].length >= 3;
}

/**
 * 글 속에서 앞에서부터 가장 긴 낱말을 찾는다(겹치는 짧은 낱말은 건너뛴다).
 * strict면 자리가 확인된 낱말만(word-bounds.ts: 이름·합성어·외래어의 일부, 다른 낱말의 어간은 뺀다).
 * inflected는 strict일 때만 보는 활용한 꼴(한자가 든 두 글자 이상만: 가나만인 꼴은 다른 말과 겹친다).
 * 활용한 꼴이 나오면 그 사전형 칩을 단다(食べました → 食べる).
 */
export function findWords(
  text: string,
  words: CueWord[],
  max: number = MAX_WORDS,
  strict = false,
  inflected: InflectedWord[] = [],
): CueWord[] {
  const forms: InflectedWord[] = [
    ...words.filter(wordWorthShowing).map((w) => ({ form: w.ja, word: w })),
    ...(strict
      ? inflected.filter((f) => hasKanji(f.form) && [...f.form].length >= 2)
      : []),
  ];
  const byFirst = new Map<string, InflectedWord[]>();
  for (const f of forms) {
    const list = byFirst.get(f.form[0]) ?? [];
    list.push(f);
    byFirst.set(f.form[0], list);
  }
  for (const list of byFirst.values())
    list.sort((a, b) => b.form.length - a.form.length);
  const compounds = strict ? kanjiCompounds(words.map((w) => w.ja)) : undefined;
  const byJa = new Map<string, CueWord>();
  for (const w of words) if (!byJa.has(w.ja)) byJa.set(w.ja, w);
  const out: CueWord[] = [];
  const seen = new Set<string>();
  let i = 0;
  while (i < text.length && out.length < max) {
    const hit = byFirst
      .get(text[i])
      ?.find(
        (f) =>
          text.startsWith(f.form, i) &&
          (!strict ||
            (wordFitsAt(text, i, f.form, compounds) &&
              counterFitsAt(text, i, f.form, f.word.ko) &&
              (f.form === f.word.ja || inflectedFitsAt(text, i, f.form)))),
      );
    if (hit) {
      // 활용한 꼴의 사전형 칩은 낱말 목록에 같은 낱말이 있으면 그쪽(뜻을 모은 칩)을 쓴다
      if (!seen.has(hit.word.ja)) out.push(byJa.get(hit.word.ja) ?? hit.word);
      seen.add(hit.word.ja);
      i += hit.form.length;
    } else i++;
  }
  return out;
}

/** 그림이 있는 낱말이면 붙인다(그린 그림 → 그림 문자) */
function withPicture(w: CueWord): CueWord {
  const p = pictureOf(w.ja);
  if (!p) return w;
  return p.kind === "svg" ? { ...w, picture: p.id } : { ...w, emoji: p.emoji };
}

/**
 * 자막 구간마다 카드를 만든다. 열쇠는 원래 segments의 차례(문자열).
 * 일본어 구간을 소책자 문장과 맞춘 뒤, 맞추지 못한 곳은 앞뒤 맥락과 소리로 한 번 더 살핀다(repair.ts).
 * 맞춘 문장도 낱말도 없으면 카드를 두지 않는다(화면은 자막만 보인다).
 */
export function buildCards(
  segments: RepairSegment[],
  source: CardSource,
): Record<string, CueCard> {
  const toKana = (t: string) => kanaOf(t, source.glossary);
  const direct = matchCards(segments, source);
  const matched = source.ordered
    ? alignInOrder(segments, direct, source.ordered, toKana, (sentences) =>
        sentenceCard(sentences, source),
      )
    : direct;
  // 한글 소리로 찾는 낱말은 낱말 목록(words)에 든 것만(사전 색인 낱말은 받아 적은 글의 칩에만 쓴다)
  const repaired = source.focus
    ? repairCards(
        segments,
        matched,
        source.focus,
        toKana,
        new Set(source.words.map((w) => w.ja)),
      )
    : matched;
  const cards = fixedCards(
    segments,
    repaired,
    source.fixed ?? {},
    toKana,
    (s) => sentenceCard([s], source),
  );
  if (source.noBookText) markHeardLines(segments, cards);
  // 앞뒤 맥락으로 찾은 카드의 낱말까지 그림을 붙인다
  return Object.fromEntries(
    Object.entries(cards).map(([k, c]) => [
      k,
      withSentencePictures(
        c.words.length ? { ...c, words: c.words.map(withPicture) } : c,
        source,
      ),
    ]),
  );
}

const vocabCache = new WeakMap<CardSource, Map<string, CueWord>>();

/** 문장부호를 뺀 표기 → 낱말(낱말 목록이 사전 색인보다 먼저). 재료마다 한 번 만든다 */
function vocabByForm(source: CardSource): Map<string, CueWord> {
  const hit = vocabCache.get(source);
  if (hit) return hit;
  const map = new Map<string, CueWord>();
  for (const w of heardVocabulary(source)) {
    const key = normalizeJa(w.ja);
    if (key !== "" && !map.has(key)) map.set(key, w);
  }
  vocabCache.set(source, map);
  return map;
}

/**
 * 카드 문장이 곧 그림 있는 낱말이면(단어 코너, 뜻이 같아 뺀 칩) 그 낱말을 문장 그림(pictures)으로 둔다.
 * 칩은 다시 두지 않아도 그림은 보이게 한다. 칩에 같은 낱말이 있으면(칩이 그림을 보인다) 두지 않는다.
 * 낱말은 낱말 목록에서 찾아 읽는 법·뜻을 쓰고, 없으면 문장 글·뜻으로 둔다
 */
function withSentencePictures(card: CueCard, source: CardSource): CueCard {
  const shown = new Set(card.words.map((w) => normalizeJa(w.ja)));
  const pictures: CueWord[] = [];
  for (const s of card.sentences) {
    const key = normalizeJa(s.ja);
    if (key === "" || shown.has(key)) continue;
    const word = vocabByForm(source).get(key) ?? {
      ja: plainForm(s.ja),
      ko: s.ko,
    };
    const pictured = withPicture(word);
    if (!pictured.picture && !pictured.emoji) continue;
    pictures.push(pictured);
    shown.add(key);
  }
  return pictures.length > 0 ? { ...card, pictures } : card;
}

/**
 * 원문이 없는 오디오: 문장 카드가 끝내 붙지 않은 일본어 줄 가운데 일본어로 볼 만한 줄에
 * noBookText를 단다(heardLineWorthShowing). 맥락·소리로 찾은 단계까지 다 거친 뒤에 본다
 */
function markHeardLines(
  segments: RepairSegment[],
  cards: Record<string, CueCard>,
): void {
  segments.forEach((seg, i) => {
    if (seg.lang !== "ja" || seg.text.trim() === "") return;
    const card: CueCard | undefined = cards[String(i)];
    if (card?.sentences.length) return;
    if (!heardLineWorthShowing(card?.text ?? seg.text, card?.words ?? []))
      return;
    cards[String(i)] = card
      ? { ...card, noBookText: true }
      : { sentences: [], whole: false, words: [], noBookText: true };
  });
}

/**
 * 줄 전체가 아는 낱말 하나(부호·な 꼬리는 무시)인지 묻는 함수. 낱말 표는 한 번만 만든다.
 * 낱말 둘 이상이 든 줄(あの人は誰)은 조사가 사라지지 않게 받아쓰기에 낱말 칩만 단다(matchCards).
 * 한자 낱말의 읽는 법(가나)으로 적힌 줄은 가나 세 글자 이상이거나 이 강·과에서 익히는 낱말일 때만 본다
 * (두 글자 가나는 같은 소리의 다른 낱말이 많다).
 */
export function wordLineMatcher(
  words: CueWord[],
  focus: CueWord[] = [],
): (text: string) => CueWord | null {
  const focusJa = new Set(focus.map((w) => w.ja));
  // 표기(한자 낱말은 한자 표기, 가나 낱말은 두 글자 이상)와, 한자 낱말의 읽는 법
  const forms = new Map<string, CueWord>();
  const readings = new Map<string, CueWord>();
  // 읽는 법이 같은 다른 낱말이 있는 읽기(あつい: 暑い·熱い). 가나로만 적힌 줄은 어느 낱말인지 모른다
  const homophones = new Set<string>();
  for (const w of words) {
    const ja = normalizeJa(w.ja.replace(/[～~]/g, ""));
    if (ja !== "" && (hasKanji(w.ja) || [...ja].length >= 2) && !forms.has(ja))
      forms.set(ja, w);
    const reading = w.reading ? normalizeJa(w.reading) : "";
    if (reading === "" || reading === ja) continue;
    const have = readings.get(reading);
    if (!have) readings.set(reading, w);
    else if (normalizeJa(have.ja) !== ja) homophones.add(reading);
  }
  return (text) => {
    const plain = undoubled(normalizeJa(text));
    if (plain === "") return null;
    const byForm = forms.get(plain);
    if (byForm) return byForm;
    const byReading = readings.get(plain);
    if (!byReading || homophones.has(plain)) return null;
    // 읽는 법은 세 글자 이상. 이 강·과에서 익히는 낱말이면 두 글자부터 보되, 가타카나로 적힌 줄
    // (アメ: 雨일 수도 飴일 수도)과 문법 낱말과 소리가 같은 것(なら)은 두 글자로 보지 않는다
    const n = [...plain].length;
    const twoOk =
      n === 2 &&
      focusJa.has(byReading.ja) &&
      !/[ァ-ヺ]/u.test(text) &&
      !GRAMMAR_KANA.has(plain);
    return n >= 3 || twoOk ? byReading : null;
  };
}

/** 두 글자 읽는 법이 같은 문법 낱말(조건·조사 등) */
const GRAMMAR_KANA = new Set(["なら", "から", "まで", "だけ", "ので", "のに"]);

/** 고른 소책자 문장으로 만든 카드(구간 전체를 맞춘 것으로 본다) */
export function sentenceCard(
  sentences: Sentence[],
  source: CardSource,
): CueCard {
  return {
    ...(source.origin === "transcript"
      ? { origin: "transcript" as const }
      : {}),
    sentences: sentences.map((s) => ({
      ja: s.ja,
      ko: s.ko,
      ruby: rubyOf(s, source),
    })),
    whole: true,
    words: wordsIn(sentences.map((s) => s.ja).join("　"), source).filter(
      (w) => !repeatsSentence(w, sentences),
    ),
  };
}

/** 낱말 칩 뜻을 교정 파일이 그 줄에 적은 뜻으로 바꾼다(뜻이 여럿인 낱말의 그 자리 뜻) */
function withChipMeanings(
  words: CueWord[],
  chips: Readonly<Record<string, string>> | null | undefined,
): CueWord[] {
  if (!chips) return words;
  return words.map((w) => (chips[w.ja] ? { ...w, ko: chips[w.ja] } : w));
}

/** 한국어 뜻을 문장 끝(. ? ! 。)마다 나눈다 */
function koSentences(ko: string): string[] {
  return ko
    .split(/(?<=[.?!。？！])\s*/u)
    .map((s) => s.trim())
    .filter((s) => s !== "");
}

/** 읽는 법을 단 글을 글 속 자리 [start, end)로 자른다. 읽기가 걸린 조각을 가르면 그 읽기는 버린다 */
function sliceRuby(
  ruby: RubySegment[],
  start: number,
  end: number,
): RubySegment[] {
  const out: RubySegment[] = [];
  let at = 0;
  for (const seg of ruby) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + seg.text.length);
    if (from < to) {
      const text = seg.text.slice(from - at, to - at);
      const cut = text.length !== seg.text.length;
      out.push(seg.reading && !cut ? { text, reading: seg.reading } : { text });
    }
    at += seg.text.length;
  }
  return out;
}

/**
 * 교정 파일로 올린 줄의 카드(review.ts): 고친 글을 문장으로, 교정 파일의 읽는 법·뜻을 단다.
 * 받아 적은 글이므로 낱말 칩은 자리가 확인된 것만 찾는다(word-bounds.ts).
 * 소책자가 있는 책이면 고친 글이 소책자 문장과 글자가 같은지 본다(review-book.ts):
 * - 소책자 항목 통째(여럿이면 항목마다 한 줄)와 같으면 소책자 카드로 보인다(의심 표시 없음)
 * - 항목 조각과 같으면 "교재 문장과 같은 글"로 보이고(bookText), 항목이 바뀌는 자리(사람이 바뀌는 자리)에서 줄을 나눈다
 * chips는 낱말 칩 뜻을 그 줄 문맥의 뜻으로 바꾼다(교정 파일의 chips).
 * 칩을 다시 두지 않은 낱말의 그림은 문장 그림으로 남긴다(withSentencePictures).
 * settled면 고친 글·뜻을 그대로 쓴다: 소책자와 견줄 때 부호를 보지 않아 물음이 평서문으로 바뀔 수 있다
 */
export function reviewedCard(
  text: string,
  reading: string | null | undefined,
  ko: string,
  source: CardSource,
  chips?: Readonly<Record<string, string>> | null,
  settled = false,
): CueCard {
  return withSentencePictures(
    reviewedCardOf(text, reading, ko, source, chips, settled),
    source,
  );
}

function reviewedCardOf(
  text: string,
  reading: string | null | undefined,
  ko: string,
  source: CardSource,
  chips: Readonly<Record<string, string>> | null | undefined,
  settled: boolean,
): CueCard {
  const groups =
    settled || source.origin === "transcript"
      ? null
      : bookGroups(text, uniqueSentences(source.sentences));
  if (groups?.every((g) => g.whole)) {
    const card = sentenceCard(
      groups.map((g) => g.sentence),
      source,
    );
    return {
      ...card,
      words: withChipMeanings(card.words, chips).map(withPicture),
    };
  }
  const ruby = heardRuby(text, reading, source);
  const words = withChipMeanings(
    heardWords(text, source).filter(
      (w) => !repeatsSentence(w, [{ ja: text, ko }]),
    ),
    chips,
  ).map(withPicture);
  const base = {
    origin: "transcript" as const,
    reviewed: true,
    whole: true,
    words,
  };
  if (!groups) return { ...base, sentences: [{ ja: text, ko, ruby }] };
  // 소책자 항목 조각과 같은 글: 항목마다 줄을 나누고, 뜻은 문장 수가 맞을 때만 같은 자리에서 나눈다
  const kos = koSentences(ko);
  const counts = groups.map(
    (g) => splitSentences(text.slice(g.start, g.end)).length,
  );
  const aligned = counts.reduce((a, b) => a + b, 0) === kos.length;
  if (groups.length > 1 && !aligned)
    return { ...base, bookText: true, sentences: [{ ja: text, ko, ruby }] };
  let k = 0;
  const sentences = groups.map((g, i) => {
    const part = kos.slice(k, k + counts[i]).join(" ");
    k += counts[i];
    if (g.whole)
      return {
        ja: g.sentence.ja,
        ko: g.sentence.ko || part,
        ruby: rubyOf(g.sentence, source),
      };
    // 사이 빈칸은 빼고 자른다(글과 읽는 법 조각이 같은 글이 되게)
    const slice = text.slice(g.start, g.end);
    const start = g.start + (slice.length - slice.trimStart().length);
    const end = g.end - (slice.length - slice.trimEnd().length);
    return {
      ja: text.slice(start, end),
      ko: groups.length === 1 ? ko : part,
      ruby: sliceRuby(ruby, start, end),
    };
  });
  return { ...base, bookText: true, sentences };
}

/** 줄 통째를 한 후보와 맞춘 결과(조각 하나짜리). 못 맞추면 null */
function wholeLineMatch(
  text: string,
  candidates: MatchCandidate[],
  toKana: (t: string) => string,
): PieceMatch[] | null {
  const forms = [...new Set([normalizeJa(text), normalizeJa(toKana(text))])];
  const hit = bestCandidate(forms, candidates);
  return hit.index >= 0 ? [{ piece: text, ...hit }] : null;
}

function matchCards(
  segments: RepairSegment[],
  source: CardSource,
): Record<string, CueCard> {
  const sentences = distinctSentences(
    source.sentences,
    source.origin === "transcript",
  );
  const toKana = (t: string) => kanaOf(t, source.glossary);
  const candidates: MatchCandidate[] = sentences.map((s) => ({
    forms: candidateForms(s, toKana),
  }));
  const out: Record<string, CueCard> = {};
  const lineWordOf = wordLineMatcher(source.words, source.focus);
  // 줄이 바로 맞는 소책자 문장의 차례(같은 소리 낱말을 소책자 차례로 가를 때 쓴다). 없으면 -1
  const nearCache = new Map<number, number>();
  const exactIndex = (j: number): number => {
    const s = segments[j];
    if (s?.lang !== "ja") return -1;
    const hit = nearCache.get(j);
    if (hit !== undefined) return hit;
    const plain = undoubled(normalizeJa(s.text));
    const found = bestCandidate(
      [...new Set([plain, normalizeJa(toKana(s.text))])],
      candidates,
    );
    const k = found.doubtful ? -1 : found.index;
    nearCache.set(j, k);
    return k;
  };
  segments.forEach((seg, i) => {
    if (seg.lang !== "ja" || seg.text.trim() === "") return;
    // 같은 말을 한 줄에 두 번 받아 적었으면 한 번만 견준다
    const once = undoubled(normalizeJa(seg.text));
    const text = once === normalizeJa(seg.text) ? seg.text : once;
    const split = matchSegment(text, candidates, toKana);
    // 짧은 문장이 붙은 줄(ええ。…)은 조각으로 나누면 짧은 조각을 못 맞추니 줄 통째로도 견준다
    const found =
      split.length > 1 && split.some((p) => p.index < 0)
        ? (wholeLineMatch(text, candidates, toKana) ?? split)
        : split;
    // 같은 글로 뜻이 다른 짝이 있으면 앞뒤 한국어 줄에 맞는 짝으로 바꾼다
    // 소리가 같은 다른 낱말 문장이면 옆 한국어 줄·받아 적은 한자로 고른다(못 고르면 맞추지 않는다).
    // 한자가 크게 어긋나 믿기 어려운 짝(doubtful)은 옆 한국어 줄이 그 문장 뜻일 때만 쓴다.
    // 소책자에 원문이 없는 오디오(연습 문제)는 원래 글이 소책자에 없어 한자가 어긋나는 짝이 거의 늘
    // 낱말만 바꾼 다른 연습 문장이다(習わなかった/会わなかった). 그 짝은 쓰지 않는다
    // 가나가 똑같거나, 바로 앞뒤 일본어 줄(연습 문제의 물음)에 그 문장의 한자가 나오면 같은 문장을
    // 한자만 잘못 적은 것이라 쓴다(「…消しましたか」 다음 「いいえまだ決していません」)
    const kanjiOff = (p: PieceMatch) => {
      const s = sentences[p.index];
      if (kanjiAgree(normalizeJa(p.piece), normalizeJa(s.ja))) return false;
      if (normalizeJa(toKana(p.piece)) === kanaKeyOf(s, toKana)) return false;
      const own = (s.ja.match(KANJI_CHARS) ?? []).filter(
        (c) => !p.piece.includes(c),
      );
      return ![segments[i - 1], segments[i + 1]].some(
        (near) => near?.lang === "ja" && own.some((c) => near.text.includes(c)),
      );
    };
    const found2 =
      source.noBookText && found.every((p) => p.index < 0)
        ? answerTailMatch(text, sentences, toKana, found)
        : found;
    // 믿기 어려운 짝은 그 후보들 가운데 옆 한국어 줄 뜻과 맞는 것 하나만(選択 → 掃除·洗濯 가운데 「빨래」)
    const confirmed = (p: PieceMatch): PieceMatch =>
      p.doubtful
        ? {
            ...p,
            index:
              neighborFit(
                p.alternatives ?? [p.index],
                sentences,
                segments,
                i,
              ) ?? -1,
          }
        : p;
    const pieces = found2.map(confirmed).map((p) =>
      p.doubtful
        ? p
        : source.noBookText && p.index >= 0 && kanjiOff(p)
          ? { ...p, index: -1 }
          : p.index >= 0
            ? {
                ...p,
                index: homophoneChoice(
                  contextChoice(p.index, sentences, segments, i),
                  p.piece,
                  sentences,
                  segments,
                  i,
                  toKana,
                  exactIndex,
                ),
              }
            : p,
    );
    if (!pieces.every((p) => p.index >= 0) || pieces.length === 0) {
      // 줄 전체가 아는 낱말 하나면 낱말 카드로(받아쓰기 대신 교재 낱말의 표기·읽는 법·뜻)
      const lineWord = lineWordOf(seg.text);
      if (lineWord) {
        out[String(i)] = {
          sentences: [wordSentence(lineWord)],
          whole: true,
          words: [],
        };
        return;
      }
    }
    const matched: Sentence[] = [];
    for (const p of pieces) {
      const s = p.index >= 0 ? sentences[p.index] : null;
      if (s && !matched.includes(s)) matched.push(s);
    }
    const whole = pieces.length > 0 && pieces.every((p) => p.index >= 0);
    // 낱말은 정확한 소책자 글에서 찾는다. 맞추지 못한 조각은 받아 적은 자막 글이라 자리가 확인된 것만
    const heardText = [
      ...pieces.filter((p) => p.index < 0).map((p) => p.piece),
      ...(pieces.length === 0 ? [seg.text] : []),
    ].join("　");
    // 문장이 곧 그 낱말이고 뜻도 같으면(단어 코너) 낱말 칸에 다시 두지 않는다
    const words = joinWords(
      wordsIn(matched.map((s) => s.ja).join("　"), source),
      heardText === "" ? [] : heardWords(heardText, source),
    ).filter((w) => !repeatsSentence(w, matched));
    if (matched.length === 0 && words.length === 0) return;
    out[String(i)] = {
      // 받아 적은 글로 만든 문장이면 화면이 "교재와 다를 수 있음"을 보이도록 표시한다
      ...(source.origin === "transcript" && matched.length > 0
        ? { origin: "transcript" as const }
        : {}),
      sentences: matched.map((s) => ({
        ja: s.ja,
        ko: s.ko,
        ruby: rubyOf(s, source),
      })),
      whole,
      words,
    };
  });
  return out;
}
