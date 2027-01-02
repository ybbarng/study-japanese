import { conversationScripts } from "@/lib/ilmuta/conversation";
import type { Ilmuta, IlmutaLesson } from "@/lib/textbook/schema";
import { withoutNoise } from "@/lib/transcript/hallucination";
import {
  ilmuntaCardSource,
  ilmuntaGlossary,
  ilmutaCardSource,
  itemWithoutBookText,
  knownWordForms,
  type LessonExtras,
  lessonNoOfItem,
  looksLikeMeaning,
} from "./card-sources";
import {
  buildCards,
  type CardSource,
  type CueWord,
  findWords,
  kanaOf,
  reviewedCard,
  sentenceCard,
} from "./cards";
import { CHIME, isChime } from "./chime";
import { conjugatedReadings } from "./conjugations";
import type { Transcript } from "./cues";
import { answerOf } from "./fixed-cards";
import { withGrammarTerms } from "./grammar-terms";
import type { KoreanVocab } from "./korean-vocab";
import { harmonizeMeanings } from "./meaning-lines";
import {
  fillJamo,
  isKoreanMixed,
  kanaForRomaji,
  kanaHints,
  particlesOfFrames,
  placeholderText,
  withoutMisheardKorean,
} from "./misheard";
import {
  type PreparedReview,
  type Promotion,
  plainForm,
  plainKanaOf,
  prepareReview,
  promotable,
  promoteSegments,
  type ReviewCandidate,
  reviewAnswer,
  type TranscriptReview,
  withoutOtherReadings,
  withTrustedFixes,
} from "./review";
import { joinedLines, onlySpokenSentences } from "./spoken-part";
import { findRepeatPairs, type TranscriptPair } from "./transcript-pairs";

// 자막 하나를 내줄 모양으로 만든다: 잡음 줄과 한국어 말을 받아 적은 가타카나 줄을 거르고 카드를 붙인다.
// 파일을 읽지 않는 순수 함수다. 서버(server.ts)와 숫자 보고(scripts/context/match-report.ts)가 함께 쓴다.

/**
 * 강 부제에 가나가 없으면(일문따, 부제 없는 일무따 강) 끝소리를 말하는 줄(「ㄱ, ㄱ로 끝나는」)의
 * 낱자를 5단 동사 끝소리로 채운다
 */
const GODAN_ENDINGS = [..."うくぐすつぬぶむる"];

/**
 * 일문따 강의가 스스로 되풀이한 문장(일본어 → 한국어 → 같은 일본어). 두 번 받아 적은 글이 닮았으니
 * 한 번만 들린 것보다 믿을 만하다. 강사가 사이에 하는 말은 뜻이 아니라 설명일 수 있어,
 * 뜻으로 볼 만할 때만(looksLikeMeaning) 짝으로 쓴다. 뜻 없는 짝은 뜻 없는 카드가 되어
 * 활용형·나눠 읽은 문장처럼 뜻이 있는 카드를 가리므로 쓰지 않는다.
 * 그 과 문법 예문 짝(pairs)과 같은 문장이면 예문 짝이 먼저 쓰인다(뜻이 있다).
 */
function selfPairs(
  segments: Transcript["segments"],
  lessons: IlmutaLesson[] | null,
): TranscriptPair[] {
  const glossary = ilmuntaGlossary(lessons);
  return findRepeatPairs(segments, {
    toKana: (t) => kanaOf(t, glossary),
    koIsMeaning: looksLikeMeaning,
  }).filter((p) => p.ko !== "");
}

/**
 * ilmuta는 일무따 교재(볼 수 없으면 null), pairs는 일문따 그 과의 문장 짝,
 * extras는 일무따 그 강의 등장인물 이름·분석 읽기(lesson-names-server.ts),
 * review는 Claude가 고친 자막 줄(교정 파일, review.ts·docs/transcript-review.md).
 * 카드 열쇠(segments 차례)가 어긋나지 않게 거른 뒤에 카드를 붙인다.
 */
export function contextTranscript(
  book: string,
  item: string,
  original: Transcript,
  ilmuta: Ilmuta | null,
  pairs: TranscriptPair[] | null,
  extras: LessonExtras | null = null,
  review: TranscriptReview | null = null,
  vocab: KoreanVocab | null = null,
): Transcript {
  const lessons = ilmuta?.lessons ?? null;
  // 교정 파일(review.ts): 한국어를 가나로 적은 줄은 한국어 줄로 돌리거나 숨기고, 헛것은 빼고,
  // 일본어 부분 시각이 있는 줄은 나눈다. 일본어 줄 후보는 카드를 붙인 뒤 올릴지 정한다
  const prepared = prepareReview(original.segments, review);
  const transcript: Transcript =
    prepared.segments === original.segments
      ? original
      : { ...original, segments: prepared.segments };
  // 문형 설명의 한국어 자리 말(누구누구·뭐뭐)을 가나로 받아 적은 줄과 한글이 섞인 줄은
  // 강사의 설명(한국어 줄)으로 돌린다. 그다음 한국어 말을 가나로 받아 적은 줄을 거른다
  // (돌린 줄이 한국어 줄로 세어져야 그 사이 줄을 바르게 가른다)
  let relabeled = false;
  const labeled = withoutNoise(transcript.segments).map((s) => {
    if (s.lang !== "ja") {
      const text = isChime(s) ? CHIME : withGrammarTerms(s.text);
      if (text === s.text) return s;
      relabeled = true;
      return { ...s, text };
    }
    const text =
      placeholderText(s.text, book === "ilmunta") ??
      (isKoreanMixed(s.text) ? s.text : null);
    if (text === null) return s;
    relabeled = true;
    return { ...s, text, lang: "ko" as const };
  });
  // 히라가나 줄까지 거르는 것은 강사가 한국어로 말하는 강의만(예문 mp3는 거의 일본어다)
  const known = knownWordForms(lessons);
  const segments = withoutMisheardKorean(labeled, known, {
    kanaLines: transcript.kind === "lecture",
    kanaKnown: new Set([...known, ...conjugatedReadings()]),
  });
  const clean: Transcript =
    segments.length === transcript.segments.length && !relabeled
      ? transcript
      : { ...transcript, segments };
  const no = lessonNoOfItem(item);
  const base =
    book === "ilmuta"
      ? lessons && no !== null
        ? ilmutaCardSource(lessons, no, item, extras)
        : null
      : ilmuntaCardSource(
          lessons,
          [
            ...(pairs ?? []),
            // 예문 짝처럼 믿을 만한 일본어 고침을 반영해 찾는다(고치기 전 글로 찾으면 같은 문장이 두 표기로
            // 생겨, 반쪽 줄이 어느 문장인지 모르게 된다)
            ...selfPairs(
              withTrustedFixes(clean.segments, prepared.candidates),
              lessons,
            ),
          ],
          no,
          extras,
        );
  // 소책자에 원문이 없는 오디오는 맞추지 못한 줄도 받아 적은 글로 보인다(낱말 칩만, 뜻 없음)
  const source =
    base && itemWithoutBookText(book, item)
      ? { ...base, noBookText: true }
      : base;
  const cards = source ? buildCards(clean.segments, source) : {};
  clean.segments.forEach((s, i) => {
    if (s.lang !== "ko") return;
    // 글을 확정한 줄에 소리로 찾은 일본어를 덧붙인 카드(가르(変える)치다)도 뺀다
    const annotated =
      prepared.settledText.has(s.start) && cards[String(i)]?.text !== undefined;
    if (annotated || prepared.settledKorean.has(s.start))
      delete cards[String(i)];
  });
  // 한국어 줄에 남은 한글 낱자는 그 강이 다루는 가나·조사로 채우고(못 채우면 가린다),
  // 로마자로 적힌 일본어(조사 no 등)는 가나로 바꾼다
  const lesson =
    book === "ilmuta" ? lessons?.find((l) => l.no === no) : undefined;
  const subtitleKana = kanaHints(lesson?.subtitle);
  const hints = subtitleKana.length > 0 ? subtitleKana : GODAN_ENDINGS;
  const particles = particlesOfFrames(
    lesson?.examples.flatMap((e) => e.patterns ?? []) ?? [],
  );
  clean.segments.forEach((s, i) => {
    if (s.lang !== "ko" || prepared.settledText.has(s.start)) return;
    const card = cards[String(i)];
    const before = card?.text ?? s.text;
    const jamo = fillJamo(before, hints, particles) ?? before;
    const text = kanaForRomaji(jamo) ?? jamo;
    if (text === before) return;
    cards[String(i)] = card
      ? { ...card, text }
      : { sentences: [], whole: false, words: [], text, inferred: true };
  });
  const promoted = promoteSegments(
    clean.segments,
    cards,
    source
      ? reviewPromotions(
          prepared,
          source,
          extras,
          review?.threshold,
          clean.segments,
        )
      : [],
  );
  // 카드 뜻과 바로 옆 강사 줄이 같은 뜻을 따로 받아 적어 낱말 하나만 다르면 맞는 쪽으로 맞춘다(meaning-lines.ts)
  const harmonized =
    source && transcript.kind === "lecture"
      ? harmonizeMeanings(
          promoted.segments,
          promoted.cards,
          (ja) => meaningWords(ja, source),
          vocab ?? undefined,
        )
      : promoted.cards;
  const result =
    promoted.segments === clean.segments
      ? clean
      : { ...clean, segments: promoted.segments };
  const scripts =
    lesson && source
      ? conversationScripts(lesson).map(
          (s) => sentenceCard(s.sentences, source).sentences,
        )
      : [];
  const spoken = Object.fromEntries(
    Object.entries(harmonized).map(([i, card]) => {
      const { text } = result.segments[Number(i)];
      const lines = scripts
        .map((script) => joinedLines(text, card, script))
        .find((found) => found !== null);
      return [
        i,
        lines
          ? onlySpokenSentences(text, { ...card, sentences: lines }, true)
          : onlySpokenSentences(text, card),
      ];
    }),
  );
  return Object.keys(spoken).length > 0 || source
    ? { ...result, cards: spoken }
    : result;
}

/**
 * 뜻을 견줄 때 증거로 쓸 일본어 글 속 낱말: 자리가 확인된 것과, 활용하는 낱말의 한자 앞부분 뒤에 가나가 붙어
 * 나온 것(磨かせた 속 磨く). 두 오타 후보를 가를 때만 쓰므로 칩보다 너그럽게 찾는다
 */
function meaningWords(ja: string, source: CardSource): CueWord[] {
  const all = [...source.words, ...(source.heardOnlyWords ?? [])];
  const out = findWords(
    ja,
    all,
    Number.POSITIVE_INFINITY,
    true,
    source.inflected,
  );
  for (const w of all) {
    const stem = w.ja.replace(/[ぁ-ゖ]+$/u, "");
    if (stem === w.ja || !/^[㐀-鿿々]+$/u.test(stem)) continue;
    const at = ja.indexOf(stem);
    if (at >= 0 && /[ぁ-ゖ]/u.test(ja[at + stem.length] ?? "")) out.push(w);
  }
  return out;
}

/**
 * 교정 파일의 일본어 줄 후보 가운데 정상 카드로 올릴 줄(review.ts promotable).
 * 교재 낱말·등장인물 이름과 정확히 같은지는 이 강·과의 낱말 표(source.words)와 이름(extras.names)으로 본다
 */
function reviewPromotions(
  prepared: PreparedReview<Transcript["segments"][number]>,
  source: CardSource,
  extras: LessonExtras | null,
  threshold: number | undefined,
  segments: Transcript["segments"],
): Promotion[] {
  if (prepared.candidates.length === 0) return [];
  const known = new Set(
    [...source.words, ...(extras?.names ?? [])].map((w) => plainForm(w.ja)),
  );
  // prompt 없는 whisper 글을 받아 적은 글과 같은 낱말 표로 가나로 풀어 읽기로 견준다(review.ts readingMatches)
  const glossary = source.heardGlossary ?? source.glossary;
  const out: Promotion[] = [];
  for (const c of prepared.candidates) {
    const options = {
      heardAsKorean: c.heardAsKorean === true,
      hangulOriginal: c.hangulOriginal === true,
      plainKana: plainKanaOf(c.line.audio, (t) => kanaOf(t, glossary)),
    };
    if (promotable(c.line, known, threshold, options)) {
      const text = c.line.corrected?.trim() ?? "";
      out.push({
        start: c.start,
        end: c.end,
        text,
        settled: c.line.settled === true,
        card: withoutOtherReadings(
          reviewedCard(
            text,
            c.line.reading,
            c.line.ko ?? "",
            source,
            c.line.chips,
            c.line.settled === true,
          ),
          text,
          c.line.reading,
        ),
      });
      continue;
    }
    const answer = answerPromotion(c, segments);
    if (answer) out.push(answer);
  }
  return out;
}

/**
 * 대답 낱말 교정 줄(review.ts reviewAnswer)을 정해진 대답 카드(fixed-cards.ts answerOf)로.
 * うん 무리는 answerOf가 이웃 한국어 줄로도 가르는데, 교정 글과 다르게 갈리면 올리지 않는다
 */
function answerPromotion(
  c: ReviewCandidate,
  segments: Transcript["segments"],
): Promotion | null {
  const word = reviewAnswer(c.line, c.heardAsKorean === true);
  if (!word) return null;
  const at = segments.findIndex(
    (s) =>
      Math.abs(s.start - c.start) < 0.005 && Math.abs(s.end - c.end) < 0.005,
  );
  const answer =
    at >= 0
      ? answerOf(segments, at, word)
      : answerOf([{ text: word, lang: "ja", start: c.start }], 0);
  if (!answer || answer.ja !== word) return null;
  return {
    start: c.start,
    end: c.end,
    text: answer.ja,
    card: {
      sentences: [
        { ja: answer.ja, ko: answer.ko, ruby: [{ text: answer.ja }] },
      ],
      whole: true,
      words: [],
      inferred: true,
      reviewed: true,
    },
  };
}
