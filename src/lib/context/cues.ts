import type { CueCard, Transcript } from "./card-schema";

// 강의 재생 화면의 "맥락": 지금 재생 위치에 맞춰 띄울 것들. 일무따·일문따가 함께 쓴다.
// 자막(content/transcripts/<book>/<item>.json)에, 서버가 일본어 구간마다 맞춘 소책자 문장·낱말
// 카드(cards.ts)를 붙여 내준다. 카드가 없는 구간은 자막만 보인다.
// 자막의 꼴(transcriptSchema)은 card-schema.ts에 있다. 이 파일은 모든 화면의 재생기가 쓰므로
// 값으로는 zod·카드 만들기 코드를 끌어오지 않는다.

export type { Transcript };

export type ContextCue = {
  kind: "subtitle";
  start: number;
  end: number;
  text: string;
  lang: "ko" | "ja";
  /** 맞춘 소책자 문장·낱말(있을 때만) */
  card?: CueCard;
};

/** 자막을 시작 시각 차례의 큐로 */
export function transcriptCues(t: Transcript): ContextCue[] {
  return t.segments
    .map((s, i): ContextCue | null => {
      const text = s.text.trim();
      if (text === "") return null;
      const card = t.cards?.[String(i)];
      return {
        kind: "subtitle",
        start: s.start,
        end: s.end,
        text,
        lang: s.lang,
        ...(card ? { card } : {}),
      };
    })
    .filter((c): c is ContextCue => c !== null)
    .sort((a, b) => a.start - b.start)
    .reduce<ContextCue[]>((cues, c) => {
      const before = cues.at(-1);
      if (before && isEcho(before, c))
        cues[cues.length - 1] = { ...before, end: Math.max(before.end, c.end) };
      else cues.push(c);
      return cues;
    }, []);
}

/** 이보다 짧게 되풀이된 줄은 다시 말한 것이 아니다(초) */
const ECHO_SEC = 0.5;

/** 받아쓰기가 앞줄의 끝자락을 같은 글로 한 번 더 적은 줄인가(쉬는 틈 없이 붙어 있고 아주 짧다) */
function isEcho(before: ContextCue, c: ContextCue): boolean {
  return (
    c.start - before.end < 0.05 &&
    c.end - c.start < ECHO_SEC &&
    cueText(c) === cueText(before) &&
    (c.text === before.text || !isPiece(c))
  );
}

/** 한 대사를 나눠 읽은 조각인가. 조각마다 대사 카드 통째가 붙으므로 화면 글만으로는 되풀이와 구별되지 않는다 */
function isPiece(c: ContextCue): boolean {
  const bare = (s: string) => s.replace(/[\s。、，．,.？！?!]/gu, "");
  const whole = bare(cueText(c));
  const heard = bare(c.text);
  return heard !== whole && whole.includes(heard);
}

/** 구간 전체를 교재 문장(또는 짝)과 맞췄는지 */
function leadsWithSentences(cue: ContextCue): boolean {
  return !!cue.card?.whole && cue.card.sentences.length > 0;
}

/**
 * 화면에 보일 글: 구간 전체를 소책자 문장과 맞췄으면 정확한 소책자 글,
 * 서버가 고친 글이 있으면 그것(한글로 적힌 일본어에 표기를 덧붙인 글 등), 아니면 받아 적은 자막
 */
export function cueText(cue: ContextCue): string {
  if (cue.card && leadsWithSentences(cue))
    return cue.card.sentences.map((s) => s.ja).join(" ");
  return cue.card?.text ?? cue.text;
}

/**
 * 교재와 맞추지 못한 일본어 줄인가. whisper가 일본어를 자주 틀리게 받아 적어서(엉뚱한 가나·틀린 읽기),
 * 화면은 이 줄을 흐리게 보이고 "정확하지 않을 수 있음"을 붙인다. 일본어를 모르는 학습자가
 * 틀린 글을 정답으로 익히지 않게 하려는 것이다. 숨기지 않는 까닭: 그 순간 일본어가 들리는데 자막이
 * 비면 고장처럼 보이고, 줄을 눌러 그 말을 다시 듣는 손잡이도 사라진다.
 */
export function cueUnsure(cue: ContextCue): boolean {
  return cue.lang === "ja" && !leadsWithSentences(cue);
}

/**
 * 시각 t에 보일 큐의 위치. 구간 사이 빈틈(말 없는 곳)에서는 바로 앞 큐를 잠깐 더 보여 준다
 * (holdSec까지). 첫 큐 전이거나 오래 비면 -1.
 */
export function cueIndexAt(
  cues: ContextCue[],
  t: number,
  holdSec = 1.5,
): number {
  let lo = 0;
  let hi = cues.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (found === -1) return -1;
  return t <= cues[found].end + holdSec ? found : -1;
}

/**
 * 시각 t에 가장 가까운 지난 큐(빈틈이 길어도). 문장 반복을 걸 때 "방금 들은 문장"을 고른다.
 */
export function cueIndexBefore(cues: ContextCue[], t: number): number {
  return cueIndexAt(cues, t, Number.POSITIVE_INFINITY);
}
