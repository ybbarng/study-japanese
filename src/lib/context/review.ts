import { z } from "zod";
import type { CueCard } from "./card-schema";
import { normalizeJa } from "./match";

// Claude가 고친 자막 줄(교정 파일, content/transcripts-review/<book>/<item>.json)을 자막에 반영한다.
// 꼴과 판정 규칙은 docs/transcript-review.md에 있다. 파일을 읽지 않는 순수 함수다.
// ① prepareReview: 지문(시각·원래 글)이 맞는 줄만 골라, 한국어를 가나로 적은 줄은 한국어 줄로 돌리거나 숨기고,
//    자리말 문형 설명은 한국어 줄로 보이고, 헛것은 빼고, 섞인 줄은 splitAt에서 둘로 나눈다.
//    일본어 줄은 올릴 후보로 남긴다.
// ② promotable: 후보 가운데 믿을 만한 줄만 정상 카드로 올린다(나머지는 흐린 받아쓰기 그대로).
// ③ promoteSegments: 올린 줄의 글·카드를 자막에 넣는다(거르기 단계에서 빠졌으면 다시 넣는다).

const confidenceSchema = z.enum(["high", "mid", "low"]);
/**
 * japanese·name: 일본어 줄 고침, korean-noise: 한국어를 가나로 적은 줄, other: 헛것·자리말 문형 설명,
 * korean: 한국어 줄(뜻·강사 설명)의 받아쓰기 오타를 고친 글(출신 → 출시)
 */
const kindSchema = z.enum([
  "japanese",
  "korean-noise",
  "name",
  "other",
  "korean",
]);

/** whisper로 소리를 다시 들은 결과. 쓰는 닮음 점수만 확인한다(나머지 필드는 받아 두기만) */
const reviewAudioSchema = z.object({
  /** prompt 없이 다시 받아 적은 글이 corrected와 닮은 정도(0~1) */
  simPlain: z.number().nullish(),
  /** 원래 받아 적은 글이 corrected와 닮은 정도(0~1) */
  simOriginal: z.number().nullish(),
  /** 소리는 같고 표기만 고쳤는지(한자로 적은 것을 교재처럼 가타카나로 바꾸는 등) */
  spellingOnly: z.boolean().nullish(),
});

/** 섞인 줄에서 일본어가 splitAt 앞(before)인지 뒤(after)인지 */
const japaneseSideSchema = z.enum(["before", "after"]);

/** 일문따 1~28과 갈래가 쓴 옛 이름(jaSide: ja-before·ja-after)을 정식 이름으로 바꿔 읽는다 */
function withJapaneseSide(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value;
  const v = value as Record<string, unknown>;
  if (v.japaneseSide != null || typeof v.jaSide !== "string") return value;
  const side = v.jaSide.replace(/^ja-/, "");
  return { ...v, japaneseSide: side };
}

/** 교정한 줄 하나. 모르는 필드(why·listenNote·index 등)는 허용하되 검증하지 않는다 */
const reviewLineObject = z.object({
  /** 지문: 원래 자막 구간의 시각과 글. 셋이 다 맞을 때만 쓴다 */
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  original: z.string(),
  /** 고친 글. korean-noise면 한국어 글(비면 숨긴다) */
  corrected: z.string().nullish(),
  /** corrected의 읽는 법(히라가나). 한자 위 읽는 법을 단다 */
  reading: z.string().nullish(),
  /** corrected의 뜻 */
  ko: z.string().nullish(),
  confidence: confidenceSchema,
  kind: kindSchema,
  /** whisper로 소리를 다시 들어 corrected가 맞다고 확인했는지 */
  audioVerified: z.boolean().nullish(),
  audio: reviewAudioSchema.nullish(),
  /**
   * 일본어와 한국어가 섞인 줄: 두 말이 갈리는 시각(초, 파일 처음부터). start < splitAt < end.
   * corrected·reading·ko는 일본어 부분만 적는다
   */
  splitAt: z.number().nullish(),
  /** 일본어가 splitAt 앞(before, 없으면 이것)인지 뒤(after)인지 */
  japaneseSide: japaneseSideSchema.nullish(),
  /** 한국어 부분의 한국어 글. 없으면 그 부분은 내주지 않는다 */
  koreanPart: z.string().nullish(),
  /**
   * 낱말 칩 뜻을 이 줄 문맥의 뜻으로 바꾼다: 칩 낱말(사전형 표기) → 뜻. 뜻이 여럿인 낱말이
   * 대표 뜻 하나로 카드 뜻과 어긋날 때 적는다
   */
  chips: z.record(z.string(), z.string()).nullish(),
});
export const reviewLineSchema = z.preprocess(
  withJapaneseSide,
  reviewLineObject,
);
export type ReviewLine = z.infer<typeof reviewLineObject>;

export const transcriptReviewSchema = z.object({
  book: z.string(),
  item: z.string(),
  method: z.string().optional(),
  /** 소리 확인의 닮음 기준(0~1). 표기만 고친 줄을 올릴 때 쓴다 */
  threshold: z.number().optional(),
  lines: z.array(reviewLineSchema),
});
export type TranscriptReview = z.infer<typeof transcriptReviewSchema>;

/** threshold가 없을 때의 소리 확인 기준 */
const DEFAULT_THRESHOLD = 0.85;
/** 시각이 같다고 볼 차이(초). 자막 파일은 소수 둘째 자리까지 적는다 */
const SAME_TIME = 0.005;

type Segment = { start: number; end: number; text: string; lang: "ko" | "ja" };

/** 일본어 줄 후보: 교정한 줄과, 자막에 내줄 그 줄의 시각(나눴으면 일본어 부분) */
export interface ReviewCandidate {
  start: number;
  end: number;
  line: ReviewLine;
  /**
   * whisper가 한글로 받아 적은 일본어를 한국어 줄(korean·korean-noise)로 두고 「일본어 (뜻)」 꼴로 고친 줄.
   * 소리 확인은 하지 않았지만 한글 받아쓰기가 그 소리를 적은 것이다(glossedJapanese)
   */
  heardAsKorean?: true;
}

/**
 * 한국어 줄 고친 글이 「일본어 (뜻)」 꼴이면 일본어와 뜻. 일문따·일무따 교정 갈래가 한글로 받아 적은
 * 일본어(이에? → いいえ, 단어 파일의 되풀이 줄)를 이렇게 적었다. 괄호 밖에 한글이 있거나 괄호 안에 한글이 없으면 null
 */
export function glossedJapanese(
  corrected: string,
): { ja: string; ko: string } | null {
  const m = corrected.trim().match(/^([^()（）]+?)\s*[(（]([^()（）]+)[)）]$/u);
  if (!m) return null;
  const [, ja, ko] = m;
  if (!JAPANESE.test(ja) || HANGUL.test(ja) || !HANGUL.test(ko)) return null;
  return { ja: ja.trim(), ko: ko.trim() };
}

/** 「일본어 (뜻)」 꼴 한국어 줄을 일본어 줄 후보로(글은 일본어 부분, 뜻은 괄호 안, 읽는 법은 없다) */
function glossedCandidate(seg: Segment, line: ReviewLine): ReviewCandidate[] {
  const glossed = glossedJapanese(line.corrected ?? "");
  if (!glossed) return [];
  return [
    {
      start: seg.start,
      end: seg.end,
      line: {
        ...line,
        kind: "japanese",
        corrected: glossed.ja,
        ko: glossed.ko,
        reading: null,
      },
      heardAsKorean: true,
    },
  ];
}

export interface PreparedReview<T extends Segment> {
  segments: T[];
  candidates: ReviewCandidate[];
  /** 한국어 줄로 돌린 줄(korean-noise의 숨긴 줄, 자리말 문형 설명인 other 포함) */
  korean: number;
  /** 한국어 줄의 받아쓰기 오타를 고친 줄(kind: korean) */
  koreanFixed: number;
  /** 헛것이라 뺀 줄(고친 글이 없거나 조각인 other) */
  dropped: number;
  /** 둘로 나눈 줄 */
  split: number;
  /** 지문이 자막과 맞지 않아 쓰지 않은 줄 */
  mismatched: number;
}

/** 이보다 짧은 other 줄은 앞 줄 꼬리 조각(헛것)이다(hallucination.ts의 꼬리 조각 기준과 같다) */
const FRAGMENT_SEC = 0.3;

const sameTime = (a: number, b: number) => Math.abs(a - b) < SAME_TIME;
const HANGUL = /[가-힣]/u;
const JAPANESE = /[ぁ-ゖァ-ヺ㐀-鿿豈-﫿々]/u;

/**
 * 지문이 맞나: 시각은 정확히, 글은 부호·빈칸을 빼고 견준다(옮겨 적다 끝의 「。」를 빠뜨린 줄이 실제로 있었다).
 * 시각이 소수 둘째 자리까지 같고 글자도 같으면 같은 구간이다
 */
function fits(seg: Segment, line: ReviewLine): boolean {
  return (
    sameTime(seg.start, line.start) &&
    sameTime(seg.end, line.end) &&
    plainForm(seg.text) === plainForm(line.original)
  );
}

/**
 * ① 자막 구간에 교정 줄을 맞춰 반영한다. review가 없으면 그대로.
 * 지문(시각·원래 글)이 맞지 않는 줄은 쓰지 않는다(자막을 다시 받아 적었으면 옛 교정은 무시된다).
 */
export function prepareReview<T extends Segment>(
  segments: T[],
  review: TranscriptReview | null,
): PreparedReview<T> {
  const out: PreparedReview<T> = {
    segments,
    candidates: [],
    korean: 0,
    koreanFixed: 0,
    dropped: 0,
    split: 0,
    mismatched: 0,
  };
  if (!review || review.lines.length === 0) return out;
  const used = new Set<ReviewLine>();
  const next: T[] = [];
  for (const seg of segments) {
    const line = review.lines.find((l) => !used.has(l) && fits(seg, l));
    if (!line) {
      next.push(seg);
      continue;
    }
    used.add(line);
    const corrected = line.corrected?.trim() ?? "";
    if (line.kind === "korean") {
      // 한국어 줄의 오타 고침: 고친 글에 한글이 있을 때만 바꾸고, 아니면 원래 줄 그대로
      if (HANGUL.test(corrected)) {
        out.koreanFixed++;
        next.push({ ...seg, text: corrected, lang: "ko" });
        // 「일본어 (뜻)」 꼴이면 일본어 카드로 올릴지도 본다(올리지 않으면 이 한국어 줄 그대로)
        out.candidates.push(...glossedCandidate(seg, line));
      } else next.push(seg);
      continue;
    }
    if (line.kind === "korean-noise") {
      out.korean++;
      if (HANGUL.test(corrected)) {
        next.push({ ...seg, text: corrected, lang: "ko" });
        out.candidates.push(...glossedCandidate(seg, line));
      }
      continue;
    }
    if (line.kind === "other") {
      // 자리말(뭐뭐·누구누구)이 섞인 문형 설명은 강사의 한국어 설명 줄로 보인다(일본어 카드는 붙이지 않는다).
      // 고친 글이 없거나 한글이 없거나 0.3초 미만 조각이면 헛것으로 숨긴다
      if (HANGUL.test(corrected) && seg.end - seg.start >= FRAGMENT_SEC) {
        out.korean++;
        next.push({ ...seg, text: corrected, lang: "ko" });
      } else out.dropped++;
      continue;
    }
    // 섞인 줄: splitAt에서 둘로 나눈다. 일본어가 앞(before, 기본)이면 start~splitAt, 뒤(after)면 splitAt~end
    const splitAt = line.splitAt;
    if (
      typeof splitAt === "number" &&
      splitAt > seg.start &&
      splitAt < seg.end
    ) {
      out.split++;
      const after = line.japaneseSide === "after";
      const jaPart = after
        ? { start: splitAt, end: seg.end }
        : { start: seg.start, end: splitAt };
      const koPart = after
        ? { start: seg.start, end: splitAt }
        : { start: splitAt, end: seg.end };
      const korean = line.koreanPart?.trim() ?? "";
      const parts: T[] = [
        { ...seg, ...jaPart, text: corrected || seg.text, lang: "ja" },
        ...(korean
          ? [{ ...seg, ...koPart, text: korean, lang: "ko" as const }]
          : []),
      ];
      next.push(...parts.sort((a, b) => a.start - b.start));
      out.candidates.push({ ...jaPart, line });
      continue;
    }
    next.push(seg);
    out.candidates.push({ start: seg.start, end: seg.end, line });
  }
  out.mismatched = review.lines.length - used.size;
  out.segments = next;
  return out;
}

/**
 * 고친 일본어를 받아 적은 글 대신 써도 될 줄인가: 일본어 줄 고침(japanese·name)이고 확신(high)이며
 * 소리 확인(audioVerified)을 통과했고, 고친 글에 일본어 글자가 있고 한글이 없다.
 * 카드로 올리는 기준(promotable)보다 너그럽다(짧은 줄·교재 낱말 여부는 보지 않는다): 글만 바꾸고
 * 출처는 여전히 받아 적은 글이다
 */
export function trustedJapaneseFix(line: ReviewLine): boolean {
  if (line.kind !== "japanese" && line.kind !== "name") return false;
  if (line.confidence !== "high" || line.audioVerified !== true) return false;
  const corrected = line.corrected?.trim() ?? "";
  return JAPANESE.test(corrected) && !HANGUL.test(corrected);
}

/**
 * 예문 짝(transcript-pairs.ts)을 만들 자막: prepareReview에 더해, 믿을 만한 일본어 고침
 * (trustedJapaneseFix)은 그 구간 글을 고친 글로 바꾸고 reviewed를 단다(되풀이 둘 중 고친 쪽을 고르게).
 * review가 없거나 바꿀 줄이 없으면 prepareReview의 segments 그대로
 */
export function reviewedForPairs<T extends Segment>(
  segments: T[],
  review: TranscriptReview | null,
): (T & { reviewed?: boolean })[] {
  const prepared = prepareReview(segments, review);
  return withTrustedFixes(prepared.segments, prepared.candidates);
}

/**
 * 후보 가운데 믿을 만한 일본어 고침(trustedJapaneseFix)과 시각이 같은 일본어 구간의 글을 고친 글로 바꾸고
 * reviewed를 단다. 바꿀 줄이 없으면 segments 그대로
 */
export function withTrustedFixes<T extends Segment>(
  segments: T[],
  candidates: ReviewCandidate[],
): (T & { reviewed?: boolean })[] {
  const fixes = candidates.filter((c) => trustedJapaneseFix(c.line));
  if (fixes.length === 0) return segments;
  return segments.map((seg) => {
    if (seg.lang !== "ja") return seg;
    const fix = fixes.find(
      (c) => sameTime(c.start, seg.start) && sameTime(c.end, seg.end),
    );
    if (!fix) return seg;
    return { ...seg, text: fix.line.corrected?.trim() ?? "", reviewed: true };
  });
}

/** 표기 비교용: 반각·전각을 맞추고 부호·공백만 뺀다(가나 종류는 그대로) */
export function plainForm(text: string): string {
  return text.normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, "");
}

/** 소리만으로는 갈리지 않는 대답 낱말(うん·ううん은 소리 확인도 틀린다) */
const ANSWER_WORDS = new Set([
  "はい",
  "いいえ",
  "いえ",
  "うん",
  "ううん",
  "ええ",
  "いや",
  "うーん",
]);
/**
 * 이만큼 이하 가나로 된 짧은 줄은 닮음 점수가 거칠다(한 글자가 0.33~0.5). 원래 글보다 조금 가까워진 것만으로는
 * 믿지 않고, prompt 없는 whisper가 고친 글을 기준 이상(사실상 그대로) 받아 적었을 때만 올린다
 */
const SHORT_KANA = 3;

/**
 * ② 정상 카드로 올릴 줄인가. 확신(high)이고 대답 낱말이 아니며(대답은 reviewAnswer가 정해진 카드로),
 * (a) 고친 글이 교재 낱말·등장인물 이름과 정확히 같고(known, plainForm으로 만든 표기) 소리 확인을 통과했거나
 *     한글로 받아 적은 소리를 고친 줄(heardAsKorean)이거나
 * (b) 소리 확인(audioVerified)을 통과했고 prompt 없는 whisper도 원래 글보다 고친 글에 가까워졌을 때
 *     (표기만 고친 줄은 그 결과가 기준 이상이면). 가나 3글자 이하 짧은 줄은 그 결과가 기준 이상이어야 한다.
 * heardAsKorean 줄은 소리 확인 점수가 없으므로 (a)만 본다: 그 강 낱말처럼 닫힌 목록과 정확히 같을 때만 올린다.
 */
export function promotable(
  line: ReviewLine,
  known: Set<string>,
  threshold: number = DEFAULT_THRESHOLD,
  heardAsKorean = false,
): boolean {
  if (line.kind !== "japanese" && line.kind !== "name") return false;
  if (line.confidence !== "high") return false;
  const corrected = line.corrected?.trim() ?? "";
  if (!JAPANESE.test(corrected) || HANGUL.test(corrected)) return false;
  if (ANSWER_WORDS.has(normalizeJa(corrected))) return false;
  const verified = line.audioVerified === true;
  if (known.has(plainForm(corrected))) return verified || heardAsKorean;
  if (!verified || heardAsKorean) return false;
  const plain = line.audio?.simPlain;
  const original = line.audio?.simOriginal;
  if (typeof plain !== "number") return false;
  const spelling = line.audio?.spellingOnly === true && plain >= threshold;
  const closer = typeof original === "number" && plain > original;
  const kana = normalizeJa(line.reading?.trim() || corrected);
  if ([...kana].length <= SHORT_KANA)
    return spelling || (closer && plain >= threshold);
  return closer || spelling;
}

/**
 * 정해진 대답 카드(fixed-cards.ts answerOf)로 보일 대답 낱말 줄이면 그 낱말(normalizeJa, 장음 뺀 꼴), 아니면 null.
 * 확신(high)이고 소리 확인을 통과했거나 한글로 받아 적은 소리를 고친 줄(heardAsKorean)이어야 한다.
 * うん·ううん은 소리 확인도 서로 틀리므로 교정 뜻(ko)이 응·아니로 맞을 때만 받는다.
 * 대답 낱말인지(뜻이 있는지)는 부르는 쪽이 answerOf로 정한다.
 */
export function reviewAnswer(
  line: ReviewLine,
  heardAsKorean: boolean,
): string | null {
  if (line.kind !== "japanese" && line.kind !== "name") return null;
  if (line.confidence !== "high") return null;
  if (line.audioVerified !== true && !heardAsKorean) return null;
  const plain = normalizeJa(line.corrected ?? "").replace(/ー/gu, "");
  if (!ANSWER_LIKE.has(plain)) return null;
  const ko = line.ko?.trim() ?? "";
  if (plain === "ううん" && !/^아니/u.test(ko)) return null;
  if (plain === "うん" && !/^응/u.test(ko)) return null;
  return plain;
}

/** 대답 카드 후보로 볼 낱말: 대답·맞장구(fixed-cards.ts ANSWER_KO에 뜻이 있는 것만 실제 카드가 된다) */
const ANSWER_LIKE = new Set([
  ...[...ANSWER_WORDS].map((w) => w.replace(/ー/gu, "")),
  "あ",
  "ああ",
  "へえ",
  "そう",
]);

/**
 * 올린 카드에서, 고친 글 통째와 표기가 같은데 교정 읽기(reading)와 읽기가 다른 낱말 칩을 뺀다.
 * 낱말 표에는 다른 강의 같은 표기 낱말(開く ひらく/あく)도 있어, 고친 글이 그 낱말 하나일 때 다른 읽기 칩이 붙는다.
 * 교정 읽기가 없으면 어느 쪽이 맞는지 몰라 그대로 둔다
 */
export function withoutOtherReadings(
  card: CueCard,
  text: string,
  reading: string | null | undefined,
): CueCard {
  const heard = normalizeJa(reading ?? "");
  if (!heard) return card;
  const whole = plainForm(text);
  const words = card.words.filter(
    (w) =>
      plainForm(w.ja) !== whole ||
      !w.reading ||
      normalizeJa(w.reading) === heard,
  );
  return words.length === card.words.length ? card : { ...card, words };
}

/** 올릴 줄 하나: 자막에 넣을 시각·글과 카드 */
export interface Promotion {
  start: number;
  end: number;
  text: string;
  card: CueCard;
}

/**
 * 소책자 문장과 구간 전체를 맞춘 카드(교재 원문이 더 낫다). 앞뒤 맥락·읽는 차례로 짐작한 카드(inferred)는
 * 그 글이 교정한 줄의 글(text)과 같을 때만 낫다고 본다. 다르면 소리로 확인한 교정 줄이 더 정확하다
 * (줄은 「中川さくら？」인데 짐작한 카드는 「ああ、中川さくら。」)
 */
function bookletWhole(card: CueCard | undefined, text?: string): boolean {
  if (
    !card?.whole ||
    card.sentences.length === 0 ||
    card.origin === "transcript"
  )
    return false;
  if (!card.inferred || text === undefined) return true;
  return (
    normalizeJa(card.sentences.map((s) => s.ja).join("")) === normalizeJa(text)
  );
}

/**
 * ③ 올린 줄의 글과 카드를 자막에 넣는다. 같은 시각 구간이 있으면 바꾸고(이미 소책자 문장과 맞았으면 둔다),
 * 거르기 단계에서 빠졌으면 시각 차례 자리에 다시 넣는다. 카드 열쇠(구간 차례)는 새 차례로 다시 매긴다.
 */
export function promoteSegments<T extends Segment>(
  segments: T[],
  cards: Record<string, CueCard>,
  promotions: Promotion[],
): { segments: T[]; cards: Record<string, CueCard> } {
  if (promotions.length === 0) return { segments, cards };
  const rows: { seg: T; card?: CueCard }[] = segments.map((seg, i) => ({
    seg,
    card: cards[String(i)],
  }));
  let inserted = false;
  for (const p of promotions) {
    const row = rows.find(
      (r) => sameTime(r.seg.start, p.start) && sameTime(r.seg.end, p.end),
    );
    if (row) {
      if (bookletWhole(row.card, p.text)) continue;
      row.seg = { ...row.seg, text: p.text, lang: "ja" };
      row.card = p.card;
      continue;
    }
    // 거른 줄을 다시 넣는다(자막 구간 꼴의 나머지 필드는 없다)
    rows.push({
      seg: { start: p.start, end: p.end, text: p.text, lang: "ja" } as T,
      card: p.card,
    });
    inserted = true;
  }
  if (inserted) rows.sort((a, b) => a.seg.start - b.seg.start);
  const nextCards: Record<string, CueCard> = {};
  rows.forEach((r, i) => {
    if (r.card) nextCards[String(i)] = r.card;
  });
  return { segments: rows.map((r) => r.seg), cards: nextCards };
}
