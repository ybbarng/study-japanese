import { z } from "zod";
import type { CueCard } from "./card-schema";
import { normalizeJa, similarity } from "./match";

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
  /** prompt 없이 다시 받아 적은 글 그대로. 읽기로 견주는 소리 확인(readingMatches)에 쓴다 */
  plain: z.string().nullish(),
  /**
   * plain의 읽는 법(히라가나). plain에 서버 낱말 표로 못 읽는 한자가 있을 때 교정 갈래가 적는다.
   * 있으면 서버가 plain을 가나로 풀지 않고 이것을 쓴다
   */
  plainReading: z.string().nullish(),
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
   * 여러 군데서 나누면 시각 목록(차례대로, 모두 start와 end 사이). corrected·reading·ko는 일본어 부분만 적는다
   */
  splitAt: z.union([z.number(), z.array(z.number())]).nullish(),
  /** 일본어가 splitAt 앞(before, 없으면 이것)인지 뒤(after)인지 */
  japaneseSide: japaneseSideSchema.nullish(),
  /**
   * 나눈 토막 가운데 일본어 토막의 차례(0부터). 시각이 여럿일 때 쓴다.
   * 없으면 japaneseSide로 정한다(before: 첫 토막, after: 끝 토막)
   */
  japanesePiece: z.number().int().nonnegative().nullish(),
  /**
   * 한국어 부분의 한국어 글. 없으면 그 부분은 내주지 않는다.
   * 한국어 토막이 여럿이면 시각 차례대로 목록(빈 글인 토막은 내주지 않는다)
   */
  koreanPart: z.union([z.string(), z.array(z.string())]).nullish(),
  /**
   * 낱말 칩 뜻을 이 줄 문맥의 뜻으로 바꾼다: 칩 낱말(사전형 표기) → 뜻. 뜻이 여럿인 낱말이
   * 대표 뜻 하나로 카드 뜻과 어긋날 때 적는다
   */
  chips: z.record(z.string(), z.string()).nullish(),
  /**
   * 문제·대답의 짜임까지 보고 글과 뜻을 정한 줄(연습 문제). 소리 확인 점수를 보지 않고 올리며,
   * 소책자 문장과 맞은 줄이어도 이 글을 쓴다. 소책자에는 연습 문제 원문이 없어 물음과 대답이 뒤바뀐 비슷한 문장이 붙는다
   */
  settled: z.boolean().nullish(),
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
  /**
   * 원래 글이 한글뿐인데 일본어 줄(japanese·name)로 고친 줄. whisper가 일본어 낱말을 한글로 받아 적은 것이다.
   * 소리 확인이 없어도 그 강 낱말 목록과 정확히 같으면 올린다(promotable의 hangulOriginal)
   */
  hangulOriginal?: true;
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
  /** 강사의 한국어 말이라고 정한 줄(settled)의 시작 시각. 일본어 낱말과 소리가 닮아도(가방/かばん) 카드를 붙이지 않는다 */
  settledKorean: Set<number>;
  /** 일본어가 섞인 것까지, 글을 확정한 한국어 줄의 시작 시각. 소리로 찾은 일본어를 글에 덧붙이거나 낱자를 채우지 않는다 */
  settledText: Set<number>;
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
// 호환 한자는 U+F900부터다(글자 「豈」로 적으면 U+8C48이라 한글 음절까지 범위에 든다)
const JAPANESE = /[ぁ-ゖァ-ヺ㐀-鿿豈-﫿々]/u;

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
    settledKorean: new Set(),
    settledText: new Set(),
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
      // (짜임까지 보고 정한 줄은 "3." 같은 번호만 남기기도 한다)
      if (HANGUL.test(corrected) || (line.settled && corrected !== "")) {
        out.koreanFixed++;
        next.push({ ...seg, text: corrected, lang: "ko" });
        if (line.settled) out.settledText.add(seg.start);
        if (line.settled && !JAPANESE.test(corrected))
          out.settledKorean.add(seg.start);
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
    // 섞인 줄: splitAt(시각 하나나 여럿)에서 토막으로 나눈다. 일본어 토막 하나, 나머지는 한국어 토막
    const pieces = splitPieces(seg, line);
    if (pieces) {
      out.split++;
      const korean = koreanTexts(line.koreanPart);
      let k = 0;
      pieces.ranges.forEach((range, i) => {
        if (i === pieces.japanese) {
          next.push({
            ...seg,
            ...range,
            text: corrected || seg.text,
            lang: "ja",
          });
          return;
        }
        const text = korean[k++] ?? "";
        if (text) next.push({ ...seg, ...range, text, lang: "ko" });
      });
      out.candidates.push({ ...pieces.ranges[pieces.japanese], line });
      continue;
    }
    next.push(seg);
    out.candidates.push({
      start: seg.start,
      end: seg.end,
      line,
      ...(hangulOnly(line.original) ? { hangulOriginal: true as const } : {}),
    });
  }
  // 받아쓰기가 통째로 빠뜨린 말: 원래 글이 빈 줄은 견줄 자막 구간이 없으니 그 시각에 새로 넣는다
  for (const line of review.lines.filter(isMissedLine)) {
    const { start, end } = line;
    // 다시 받아 적은 자막에 그 말이 이미 있으면 두 번 보이지 않게 넣지 않는다
    const heard = segments.some(
      (s) =>
        s.text.trim() !== "" &&
        Math.min(s.end, end) - Math.max(s.start, start) > (end - start) / 2,
    );
    if (heard) continue;
    used.add(line);
    const lang = line.kind === "japanese" ? "ja" : "ko";
    const text = line.corrected ?? "";
    next.push({ ...segments[0], start, end, text, lang });
    if (lang === "ja") out.candidates.push({ start, end, line });
    else out.koreanFixed++;
  }
  out.mismatched = review.lines.length - used.size;
  out.segments = next.toSorted((a, b) => a.start - b.start);
  return out;
}

/** 자막에 없는 말을 새로 적은 줄인가(짜임까지 보고 정한 줄만) */
function isMissedLine(line: ReviewLine): boolean {
  return (
    line.original === "" &&
    line.settled === true &&
    (line.corrected ?? "").trim() !== ""
  );
}

/** 원래 글이 한글뿐인가(가나·한자가 하나도 없다). whisper가 일본어 낱말을 한글로 받아 적은 줄 */
function hangulOnly(text: string): boolean {
  return HANGUL.test(text) && !JAPANESE.test(text);
}

/**
 * 섞인 줄을 나눌 토막 시각과 일본어 토막 차례. 시각이 차례대로가 아니거나 구간 밖이거나,
 * 일본어 토막 차례가 토막 수를 넘으면 null(나누지 않는다).
 * 일본어 토막은 japanesePiece, 없으면 japaneseSide(before: 첫 토막, after: 끝 토막)로 정한다
 */
function splitPieces(
  seg: Segment,
  line: ReviewLine,
): { ranges: { start: number; end: number }[]; japanese: number } | null {
  const raw = line.splitAt;
  if (raw == null) return null;
  const cuts = typeof raw === "number" ? [raw] : raw;
  if (cuts.length === 0) return null;
  const points = [seg.start, ...cuts, seg.end];
  for (let i = 1; i < points.length; i++)
    if (!(points[i] > points[i - 1])) return null;
  const ranges = cuts.length + 1;
  const japanese =
    line.japanesePiece ?? (line.japaneseSide === "after" ? ranges - 1 : 0);
  if (japanese >= ranges) return null;
  return {
    ranges: points.slice(1).map((end, i) => ({ start: points[i], end })),
    japanese,
  };
}

/** 한국어 토막의 글(시각 차례). 하나면 글 하나, 여럿이면 목록 */
function koreanTexts(part: string | string[] | null | undefined): string[] {
  if (part == null) return [];
  return (typeof part === "string" ? [part] : part).map((t) => t.trim());
}

/**
 * 고친 일본어를 받아 적은 글 대신 써도 될 줄인가: 일본어 줄 고침(japanese·name)이고 확신(high)이며
 * 소리 확인(audioVerified, 또는 읽기로 견주는 소리 확인 readingMatches)을 통과했고, 고친 글에 일본어 글자가 있고 한글이 없다.
 * 카드로 올리는 기준(promotable)보다 너그럽다(짧은 줄·교재 낱말 여부는 보지 않는다): 글만 바꾸고
 * 출처는 여전히 받아 적은 글이다
 */
export function trustedJapaneseFix(line: ReviewLine): boolean {
  if (line.kind !== "japanese" && line.kind !== "name") return false;
  if (line.confidence !== "high") return false;
  const corrected = line.corrected?.trim() ?? "";
  if (!JAPANESE.test(corrected) || HANGUL.test(corrected)) return false;
  // 읽기로 견주는 소리 확인도 통과로 본다(낱말 표 없이: plainReading이나 가나뿐인 whisper 글만)
  return (
    line.audioVerified === true ||
    readingMatches(
      line,
      plainKanaOf(line.audio, (t) => t),
    )
  );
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

/** promotable에 넘기는 줄의 사정 */
export interface PromoteOptions {
  /** 「일본어 (뜻)」 꼴 한국어 줄에서 만든 후보(ReviewCandidate.heardAsKorean) */
  heardAsKorean?: boolean;
  /** 한글 원문을 일본어 줄로 고친 후보(ReviewCandidate.hangulOriginal) */
  hangulOriginal?: boolean;
  /** prompt 없는 whisper 글의 읽기(plainKanaOf). 없으면 읽기로 견주지 않는다 */
  plainKana?: string | null;
}

const KANJI_OR_DIGIT = /[㐀-鿿豈-﫿々〆0-9０-９]/u;

/**
 * prompt 없는 whisper 글(audio.plain)의 읽기(히라가나 비교용 글). 교정 파일의 audio.plainReading이 있으면 그것,
 * 없으면 toKana(낱말 표로 한자를 가나로 푸는 함수, cards.ts kanaOf)로 푼 글. 풀고도 한자·숫자가 남으면
 * 읽기를 모르는 것으로 보고 null(남은 한자를 짐작하지 않는다)
 */
export function plainKanaOf(
  audio: ReviewLine["audio"],
  toKana: (text: string) => string,
): string | null {
  const given = audio?.plainReading?.trim();
  if (given) return normalizeJa(given);
  const plain = audio?.plain?.trim();
  if (!plain) return null;
  const kana = toKana(plain);
  if (KANJI_OR_DIGIT.test(kana)) return null;
  const out = normalizeJa(kana);
  return out === "" ? null : out;
}

/**
 * 읽는 법(reading)이 고친 글(corrected)의 가나 부분과 어긋나지 않나: 한자 덩어리는 가나 한 글자 이상,
 * 장음 기호는 아무 가나 하나나 없음으로 보고, 나머지 가나는 그대로 맞아야 한다(가타카나는 히라가나로 맞춘다)
 */
function readingFits(corrected: string, reading: string): boolean {
  const pattern = [...plainForm(corrected)]
    .map((c) => {
      if (KANJI_OR_DIGIT.test(c) || /[a-zA-Z]/u.test(c)) return "K";
      if (c === "ー") return "L";
      return normalizeJa(c).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    })
    .join("")
    .replace(/K+/gu, ".+")
    .replace(/L/gu, ".?");
  return new RegExp(`^${pattern}$`, "u").test(normalizeJa(reading));
}

/**
 * 읽기로 견주는 소리 확인: prompt 없는 whisper 글의 읽기(plainKana)가 고친 글의 읽기(reading)와 닮았나.
 * 같은 소리 다른 한자(whisper가 표기를 달리 적은 줄)를 소리로 확인한다. 한자 고르기는 문맥 판단(confidence: high)에 맡긴다.
 * - reading이 있고 고친 글의 가나와 어긋나지 않아야 한다(틀린 읽기로 맞춰 보지 않게).
 * - 가나 3글자 이하는 똑같아야 한다(한 글자가 0.33~0.5라 점수가 거칠다).
 * - 그보다 길면 닮음이 threshold 이상(기본 0.85: 여섯 글자 이하는 사실상 똑같아야 하고, 일곱 글자부터 한 글자 차이를 봐준다)
 */
export function readingMatches(
  line: ReviewLine,
  plainKana: string | null | undefined,
  threshold: number = DEFAULT_THRESHOLD,
): boolean {
  if (!plainKana) return false;
  const corrected = line.corrected?.trim() ?? "";
  const reading = normalizeJa(line.reading?.trim() ?? "");
  if (!reading || !readingFits(corrected, reading)) return false;
  const heard = normalizeJa(plainKana);
  if ([...reading].length <= SHORT_KANA) return heard === reading;
  return similarity(heard, reading) >= threshold;
}

/**
 * ② 정상 카드로 올릴 줄인가. 확신(high)이고 대답 낱말이 아니며(대답은 reviewAnswer가 정해진 카드로),
 * (a) 고친 글이 교재 낱말·등장인물 이름과 정확히 같고(known, plainForm으로 만든 표기) 소리 확인을 통과했거나
 *     한글로 받아 적은 소리를 고친 줄(heardAsKorean)이거나
 * (b) 소리 확인(audioVerified)을 통과했고 prompt 없는 whisper도 원래 글보다 고친 글에 가까워졌을 때
 *     (표기만 고친 줄은 그 결과가 기준 이상이면). 가나 3글자 이하 짧은 줄은 그 결과가 기준 이상이어야 한다.
 * (c) prompt 없는 whisper 글의 읽기(plainKana)가 고친 글의 읽기(reading)와 기준 이상 닮았을 때(readingMatches).
 *     같은 소리를 다른 한자로 적어 (b)의 표기 닮음이 낮은 줄이다. audioVerified는 보지 않는다.
 * heardAsKorean 줄은 소리 확인 점수가 없으므로 (a)만 본다: 그 강 낱말처럼 닫힌 목록과 정확히 같을 때만 올린다.
 * hangulOriginal 줄(한글 원문을 일본어 줄로 고침)은 (a)에서 소리 확인 없이도 받는다.
 * options에 boolean을 주면 heardAsKorean으로 읽는다(옛 부르는 꼴).
 */
export function promotable(
  line: ReviewLine,
  known: Set<string>,
  threshold: number = DEFAULT_THRESHOLD,
  options: boolean | PromoteOptions = {},
): boolean {
  const {
    heardAsKorean = false,
    hangulOriginal = false,
    plainKana = null,
  } = typeof options === "boolean" ? { heardAsKorean: options } : options;
  if (line.kind !== "japanese" && line.kind !== "name") return false;
  if (line.confidence !== "high") return false;
  const corrected = line.corrected?.trim() ?? "";
  if (!JAPANESE.test(corrected) || HANGUL.test(corrected)) return false;
  if (line.settled) return true;
  if (ANSWER_WORDS.has(normalizeJa(corrected))) return false;
  if (heardAsKorean) return known.has(plainForm(corrected));
  const verified = line.audioVerified === true;
  if (known.has(plainForm(corrected)) && (verified || hangulOriginal))
    return true;
  if (readingMatches(line, plainKana, threshold)) return true;
  if (!verified) return false;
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
  /** 소책자 문장과 맞은 줄이어도 이것으로 바꾼다(교정 파일의 settled) */
  settled?: boolean;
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
      if (!p.settled && bookletWhole(row.card, p.text)) continue;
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
