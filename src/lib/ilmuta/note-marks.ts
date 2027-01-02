import { CHIME } from "@/lib/context/chime";
import { type ContextCue, cueText } from "@/lib/context/cues";
import { normalizeJa, similarity } from "@/lib/context/match";
import {
  sentenceParts,
  spokenPart,
  type TextRange,
} from "@/lib/context/spoken-part";
import { exerciseMarks, exerciseSections } from "@/lib/ilmuta/exercise";
import { alignParts, type PartPlace } from "@/lib/player/align-parts";
import {
  alignSentences,
  comparable,
  scoresOf,
} from "@/lib/player/align-sentences";
import { followTimeline } from "@/lib/player/follow";
import type { Example, IlmutaLesson, Sentence } from "@/lib/textbook/schema";
import { conversationScripts, type Script, speakerSides } from "./conversation";
import { groupByPattern } from "./patterns";
import { examplesOf } from "./steps";
import { lectureItem } from "./tracks";

// 강의·예문 음성을 듣는 동안 아래 교재 글의 어디를 짚을지. 음성마다 읽는 차례가 정해져 있다:
// - 강의: 단어를 차례대로, 이어서 문형마다 설명하고 그 예문을 차례대로
// - 단어·문형 예문: 글 차례 그대로 한 번
// - 회화 Basic: 새 낱말 → 이어서 듣기 → 한 문장씩 뜻과 함께 → 따라 말하기 → 다시 이어서 듣기
// - 회화 Advanced: 한 사람 대사만 읽고 빈 곳을 학습자가 말한다. 그다음 상대 대사만

/** 이 시각부터 짚을 자리. target은 화면 요소의 data-note, null이면 짚을 글이 없다 */
export interface NoteMark {
  start: number;
  target: string | null;
  /** 음성이 비워 둔, 학습자가 말할 대사 */
  mine?: boolean;
  /** 대사에 문장이 여럿일 때 지금 말하는 문장의 자리. 없으면 대사 전체 */
  spoken?: TextRange;
}

export interface NotePart {
  start: number;
  label: string;
}

export interface NoteTrack {
  marks: NoteMark[];
  /** 같은 글을 되풀이해 읽는 음성의 바퀴들(회화만) */
  parts: NotePart[];
}

const EMPTY: NoteTrack = { marks: [], parts: [] };

export const BASIC_PARTS = [
  "새 낱말",
  "이어서 듣기",
  "한 문장씩 뜻과 함께",
  "따라 말하기",
  "다시 이어서 듣기",
];
const MEANING_PART = 2;

const ROLE_LABEL = {
  left: "왼쪽 사람 되어 말하기",
  right: "오른쪽 사람 되어 말하기",
};

export const sentenceNote = (id: string, index: number) => `${id}-${index}`;
export const headNote = (id: string, no: number) => `${id}-head-${no}`;
export const wordNote = (id: string, index: number) => `${id}-word-${index}`;

/** 회화 음성의 바퀴 이름. 음성을 틀기 전에도 무엇이 나오는지 보인다 */
export function partLabels(example: Example): string[] {
  if (example.kind === "conversationBasic") return BASIC_PARTS;
  const sides = [...speakerSides(example.sentences).values()];
  if (example.kind !== "conversationAdvanced" || sides.length !== 2) return [];
  // 첫 바퀴는 먼저 말하는 사람(왼쪽)의 대사가 나오므로 학습자는 오른쪽 사람이다
  return [ROLE_LABEL.right, ROLE_LABEL.left];
}

/** 이 강의 음성 하나가 아래 글을 읽어 가는 시각표 */
export function noteTrack(
  lesson: IlmutaLesson,
  item: string,
  heard: ContextCue[],
): NoteTrack {
  if (heard.length === 0) return EMPTY;
  const cues = heard.flatMap(splitCue);
  if (item === lectureItem(lesson.no)) {
    // 「1단계」 앞은 그날 회화를 맛보기로 들려주는 대목이다. 회화의 한 낱말이 단어와 같아도 짚지 않는다
    const from = cues.findIndex((c) => /^1단계\.?$/.test(c.text.trim()));
    return {
      marks: lectureMarks(lesson, cues.slice(Math.max(0, from))),
      parts: [],
    };
  }
  const example = lesson.examples.find((e) => e.id === item);
  if (example?.kind === "exercise")
    return {
      marks: exerciseMarks(item, exerciseSections(heard) ?? []),
      parts: [],
    };
  if (!example || example.sentences.length === 0) return EMPTY;
  if (example.kind === "words" || example.kind === "patterns")
    return {
      marks: withLeads(
        alignSentences(cues, example.sentences).map((index) => ({
          part: 0,
          index,
        })),
        cues,
        example.sentences,
      ).flatMap(({ index }, i) =>
        index < 0
          ? []
          : [{ start: cues[i].start, target: sentenceNote(item, index) }],
      ),
      parts: [],
    };
  const script = conversationScripts(lesson).find((s) =>
    s.examples.some((e) => e.id === item),
  );
  if (!script) return EMPTY;
  const track =
    example.kind === "conversationBasic"
      ? basicTrack(script, lesson.conversationWords ?? [], cues)
      : advancedTrack(script, partLabels(example), cues);
  return { ...track, marks: withSpoken(track.marks, cues, script) };
}

/** 문장 여럿을 이어 읽은 줄을 문장마다 글 길이대로 나눈다. 나누지 않으면 몇 초 동안 첫 문장만 짚는다 */
function splitCue(cue: ContextCue): ContextCue[] {
  const { card } = cue;
  if (!card?.whole || card.sentences.length < 2) return [cue];
  const letters = card.sentences.reduce((n, s) => n + s.ja.length, 0);
  let start = cue.start;
  return card.sentences.map((s) => {
    const end = start + ((cue.end - cue.start) * s.ja.length) / letters;
    const piece = {
      ...cue,
      start,
      end,
      text: s.ja,
      card: { ...card, sentences: [s] },
    };
    start = end;
    return piece;
  });
}

// ── 강의 ──

interface LectureLine {
  target: string;
  sentence: Sentence;
  /** 이 글부터 새 문형이면 그 머리 */
  head?: string;
}

function lectureLines(lesson: IlmutaLesson): LectureLine[] {
  const words = examplesOf(lesson, "words").flatMap((e) =>
    e.sentences.map((sentence, i) => ({
      target: sentenceNote(e.id, i),
      sentence,
    })),
  );
  const patterns = examplesOf(lesson, "patterns").flatMap((e) =>
    groupByPattern(e).flatMap((g) =>
      g.sentences.map((sentence, i) => ({
        target: sentenceNote(e.id, e.sentences.indexOf(sentence)),
        sentence,
        ...(i === 0 && g.head ? { head: headNote(e.id, g.head.no) } : {}),
      })),
    ),
  );
  return [...words, ...patterns];
}

/** 강사의 설명에도 낱말이 섞여 나오므로 거의 그대로 읽은 줄만 근거로 삼는다 */
function lectureScores(cue: ContextCue, lines: LectureLine[]): number[] {
  const heard = (
    cue.card?.sentences.length
      ? cue.card.sentences.map((s) => s.ja)
      : [cueText(cue)]
  ).map(normalizeJa);
  const korean = cue.lang === "ko" ? normalizeJa(cueText(cue)) : null;
  return lines.map(({ sentence: s }) => {
    const ja = normalizeJa(s.ja);
    const reading = normalizeJa(s.reading ?? "");
    if (heard.some((h) => h !== "" && (h === ja || h === reading))) return 1;
    if (heard.some((h) => similarity(h, ja) >= 0.8)) return 0.8;
    if (heard.some((h) => isAnswerBody(h, s.ja))) return 0.7;
    return korean && korean === normalizeJa(s.ko ?? "") ? 0.6 : 0;
  });
}

/**
 * 「응, 산 거야.」처럼 첫마디를 떼고 읽은 대답의 뒷부분인가. 강사는 첫마디와 나머지를 끊어 읽어 줄이 둘로 나뉜다.
 * 첫마디만 들린 줄은 어느 대답인지 모르므로 여기서 세지 않고 뒤에 오는 문장에 붙인다(withLeads)
 */
function isAnswerBody(heard: string, ja: string): boolean {
  const at = ja.search(/[、，,]/u);
  return at >= 0 && heard !== "" && heard === normalizeJa(ja.slice(at));
}

function lectureMarks(lesson: IlmutaLesson, cues: ContextCue[]): NoteMark[] {
  const lines = lectureLines(lesson);
  if (lines.length === 0) return [];
  const places = withLeads(
    alignParts([cues.map((c) => lectureScores(c, lines))]).places,
    cues,
    lines.map((l) => l.sentence),
  );
  const marks: NoteMark[] = [];
  let before = -1;
  let beforeCue = -1;
  places.forEach(({ index }, c) => {
    if (index < 0) return;
    // 새 문형의 설명은 그 문형 머리를 보며 듣는다
    const head = lines
      .slice(before + 1, index + 1)
      .findLast((l) => l.head)?.head;
    if (head && index !== before && beforeCue + 1 < c)
      marks.push({ start: cues[beforeCue + 1].start, target: head });
    marks.push({ start: cues[c].start, target: lines[index].target });
    before = index;
    beforeCue = c;
  });
  return marks;
}

// ── 회화 ──

/** 뜻을 읽는 한국어 줄이 대사의 몇째 문장 뜻인지 볼 때 이만큼은 닮아야 한다 */
const MEANING_ALIKE = 0.6;

/** 이 줄이 말하는(또는 뜻을 읽는) 문장이 대사의 어디인지. 문장이 하나이거나 정할 수 없으면 undefined */
function spokenIn(cue: ContextCue, s: Sentence): TextRange | undefined {
  const line = { ja: s.ja, ko: s.ko ?? "" };
  const parts = sentenceParts(line);
  if (!parts) return undefined;
  if (cue.lang === "ko") {
    const heard = normalizeJa(cueText(cue));
    const alike = parts.map((p) => similarity(heard, normalizeJa(p.ko)));
    const best = Math.max(...alike);
    return best >= MEANING_ALIKE ? parts[alike.indexOf(best)].range : undefined;
  }
  // 카드가 같은 대사면 한자 읽는 법까지 견준다(받아쓰기가 한자를 가나로 적기도 한다)
  const same = cue.card?.sentences.find((c) => c.ja === s.ja);
  const part = spokenPart({
    text: cue.text,
    card: {
      sentences: [{ ...line, ruby: same?.ruby ?? [{ text: s.ja }] }],
      whole: true,
      words: [],
    },
  });
  return part?.only ? part : undefined;
}

/** 대사 하나를 짚고 있는 동안에도 자막 줄마다 그 안의 어느 문장을 말하는지 나눠 짚는다 */
function withSpoken(
  marks: NoteMark[],
  cues: ContextCue[],
  script: Script,
): NoteMark[] {
  const id = script.examples[0].id;
  const lines = new Map(
    script.sentences.map((s, i) => [sentenceNote(id, i), s]),
  );
  return marks.flatMap((mark, i) => {
    const line = lines.get(mark.target ?? "");
    if (!line || mark.mine) return [mark];
    const until = marks[i + 1]?.start ?? Number.POSITIVE_INFINITY;
    const out: NoteMark[] = [mark];
    for (const cue of cues) {
      if (cue.start < mark.start || cue.start >= until) continue;
      const spoken = spokenIn(cue, line);
      const next = { ...mark, start: cue.start, spoken };
      if (cue.start === mark.start) out[0] = next;
      else if (spoken) out.push(next);
    }
    return out;
  });
}

function basicTrack(
  script: Script,
  words: Sentence[],
  cues: ContextCue[],
): NoteTrack {
  const id = script.examples[0].id;
  const wordTexts = comparable(words);
  const nothing = [0];
  const line = cues.map((c) => lineScores(c, script.sentences));
  const meaning = (c: number) => cues[c].lang === "ko";
  const { places } = alignParts(
    BASIC_PARTS.map((_, part) =>
      cues.map((c, i) => {
        if (part === 0)
          return words.length > 0
            ? scoresOf(c, wordTexts).map((v) => (v >= 0.6 ? v : 0))
            : nothing;
        // 뜻을 읽어 주는 바퀴는 하나뿐이다
        return line[i].map((v) =>
          meaning(i) && v > 0 && part !== MEANING_PART ? -v : v,
        );
      }),
    ),
  );
  const marks: NoteMark[] = [];
  const parts: NotePart[] = [{ start: 0, label: BASIC_PARTS[0] }];
  let lastWord = -1;
  places.forEach((p, c) => {
    if (p.part === 0 && p.index >= 0) {
      lastWord = c;
      marks.push({ start: cues[c].start, target: wordNote(id, p.index) });
    }
  });
  // 낱말 뒤에는 장면 설명이 나온다. 대사가 나올 때까지 짚을 글이 없다
  const scene = cues[lastWord + 1]?.start ?? 0;
  parts.push({ start: scene, label: BASIC_PARTS[1] });
  marks.push({ start: scene, target: null });
  // 첫 대사를 받아 적지 못했으면 설명이 끝난 뒤부터 그 대사를 짚는다
  const firstLine = places.findIndex((p) => p.part > 0 && p.index >= 0);
  const talk =
    cues.slice(0, Math.max(0, firstLine)).findLast((c) => c.lang === "ko")
      ?.end ?? scene;
  return {
    marks: [
      ...marks,
      ...readings(
        script.sentences,
        cues,
        places.map((p) => ({ ...p, part: p.part - 1 })),
        Math.max(scene, talk),
        (part, start) => {
          if (part > 0) parts.push({ start, label: BASIC_PARTS[part + 1] });
        },
      ).map((m) => ({
        start: m.start,
        target: sentenceNote(id, m.index),
      })),
    ],
    parts,
  };
}

function advancedTrack(
  script: Script,
  labels: string[],
  cues: ContextCue[],
): NoteTrack {
  const id = script.examples[0].id;
  const speakers = [...speakerSides(script.sentences).keys()];
  // 말하는 사람이 둘이 아니면 바퀴를 나눌 수 없다: 글 차례로만 짚는다
  if (labels.length === 0)
    return {
      marks: followTimeline(cues, script.sentences).map((t) => ({
        start: t.start,
        target: sentenceNote(id, t.index),
      })),
      parts: [],
    };
  const line = cues.map((c) => lineScores(c, script.sentences));
  const { places } = alignParts(
    speakers.map((who) =>
      line.map((scores) =>
        scores.map((v, i) => (script.sentences[i].speaker === who ? v : -v)),
      ),
    ),
  );
  const parts: NotePart[] = [];
  const marks = readings(script.sentences, cues, places, 0, (part, start) =>
    parts.push({ start, label: labels[part] }),
  ).map((m) => ({
    start: m.start,
    target: sentenceNote(id, m.index),
    ...(script.sentences[m.index].speaker === speakers[m.part]
      ? {}
      : { mine: true }),
  }));
  return { marks, parts };
}

/**
 * 줄이 대사마다 얼마나 맞는지. 대사 조각은 자막 카드가 말이 겹치는 다른 대사를 고르기도 하므로
 * ("그래요" → "네?! 그래요") 카드의 글뿐 아니라 들린 글로도 견준다.
 */
function lineScores(cue: ContextCue, sentences: Sentence[]): number[] {
  const texts = comparable(sentences);
  const shown = scoresOf(cue, texts);
  const heard =
    cue.lang === "ja" && cue.card
      ? scoresOf({ ...cue, card: undefined }, texts)
      : shown;
  const asks = asking(cueText(cue));
  const agree = (text: string) => {
    const answers = asking(text);
    return asks === null || answers === null || asks === answers;
  };
  return shown.map((v, i) => {
    const score = Math.max(v, heard[i]);
    // 두 문장을 이은 대사의 한 문장만 읽은 줄: 글이 똑같은 다른 대사가 있어도 그리로 넘어가지 않게 그 대사로 본다
    if (saysPart(cue, sentences[i], (text) => cue.lang === "ko" || agree(text)))
      return Math.max(score, PART_SCORE);
    return score === 0 || agree(sentences[i].ja)
      ? score
      : Math.max(0.05, score - ASK_COST);
  });
}

/** 대사의 한 문장을 그대로 읽은 줄의 점수. 대사를 통째로 읽은 줄(1)보다는 낮다 */
const PART_SCORE = 0.9;

/** 이 줄이 대사 속 문장 하나를 그대로 읽었는가(한국어 줄이면 그 뜻을) */
function saysPart(
  cue: ContextCue,
  s: Sentence,
  agree: (text: string) => boolean,
): boolean {
  const heard = normalizeJa(cue.text);
  if (heard === "") return false;
  const parts = sentenceParts({ ja: s.ja, ko: s.ko ?? "" }) ?? [];
  const texts = parts.map((p) =>
    cue.lang === "ko" ? p.ko : s.ja.slice(p.range.start, p.range.end),
  );
  // 「응, 별로 재미없어.」의 첫마디를 떼고 뒷부분만 읽은 줄도 그 대사다
  const whole = cue.lang === "ko" ? (s.ko ?? "") : s.ja;
  return (
    texts.some((t) => normalizeJa(t) === heard && agree(t)) ||
    [whole, ...texts].some((t) => isAnswerBody(heard, t) && agree(t))
  );
}

/** 같은 말을 묻고 답하는 대사("시험이 아니었어?" "응, 시험이 아니었어.")를 가르려고 물음이 어긋나면 덜 믿는다 */
const ASK_COST = 0.3;

/** 묻는 글이면 true, 끝맺은 글이면 false, 부호가 없어 모르면 null */
function asking(text: string): boolean | null {
  if (/[？?][！!]?$/.test(text.trim())) return true;
  return /[。.！!]$/.test(text.trim()) ? false : null;
}

/** 대사의 첫마디와 나머지를 나눠 읽었다고 볼 틈(초). 첫마디의 뜻을 읽고 첫마디를 다시 읽는 사이도 든다 */
const LEAD_GAP_SEC = 6;

/**
 * 첫마디만 따로 받아 적힌 줄("아니," 뒤에 "학생이 아니야")을 뒤에 처음 나오는 대사에 붙인다. 짧은 대답은 부정
 * 표현 수가 대사와 달라 맞지 않는 줄이 되는데, 그대로 두면 대답이 나오는데도 묻는 대사를 짚고 있다.
 */
function withLeads(
  places: PartPlace[],
  cues: ContextCue[],
  sentences: Sentence[],
): PartPlace[] {
  return places.map((p, c) => {
    if (p.index >= 0 || cues[c].lang !== "ja") return p;
    const at = places.findIndex((q, k) => k > c && q.index >= 0);
    if (at < 0 || cues[at].start - cues[c].end > LEAD_GAP_SEC) return p;
    const next = places[at];
    const heard = normalizeJa(cueText(cues[c]));
    const line = normalizeJa(sentences[next.index]?.ja ?? "");
    return heard !== "" && heard !== line && line.startsWith(heard) ? next : p;
  });
}

interface Reading {
  start: number;
  part: number;
  index: number;
}

/** 대사 하나를 짚어 둘 만한 가장 짧은 틈(초) */
const SHORTEST_SEC = 0.5;

/**
 * 바퀴마다 대사를 짚는 시각. 음성이 비워 두었거나 받아 적지 못한 대사는 앞뒤 대사 사이의 빈 시간을
 * 글 길이대로 나눠 짚는다(따로 짚을 틈이 없으면 건너뛴다).
 */
function readings(
  sentences: Sentence[],
  cues: ContextCue[],
  found: PartPlace[],
  from: number,
  onPart: (part: number, start: number) => void,
): Reading[] {
  const places = withLeads(found, cues, sentences);
  const out: Reading[] = [];
  const size = (i: number) => [...sentences[i].ja].length + 2;
  const range = (a: number, b: number) =>
    Array.from({ length: Math.max(0, b - a) }, (_, k) => a + k);
  const fill = (part: number, list: number[], a: number, b: number) => {
    if (b - a < list.length * SHORTEST_SEC) return;
    const sum = list.reduce((n, i) => n + size(i), 0);
    let at = a;
    for (const index of list) {
      out.push({ start: at, part, index });
      at += ((b - a) * size(index)) / sum;
    }
  };
  let prev: Reading & { end: number } = {
    start: from,
    end: from,
    part: -1,
    index: sentences.length - 1,
  };
  places.forEach((p, c) => {
    if (p.index < 0 || p.part < 0) return;
    const { start, end } = cues[c];
    if (p.part === prev.part)
      fill(p.part, range(prev.index + 1, p.index), prev.end, start);
    else {
      const rest = range(prev.index + 1, sentences.length);
      const lead = range(0, p.index);
      const turn = turnAt(cues, prev.end, c, rest.length, lead.length);
      if (prev.part >= 0) fill(prev.part, rest, prev.end, turn);
      // 비워 둔 첫 대사가 있으면 바퀴는 그 대사부터다
      onPart(p.part, lead.length > 0 || prev.part >= 0 ? turn : from);
      fill(p.part, lead, turn, start);
      // 바퀴 이름과 짚은 글이 함께 바뀌게, 읽기 전이라도 첫 대사로 먼저 간다
      if (lead.length === 0 && prev.part >= 0)
        out.push({ start: turn, part: p.part, index: p.index });
    }
    out.push({ start, part: p.part, index: p.index });
    prev = { start, end, part: p.part, index: p.index };
  });
  const tail = range(prev.index + 1, sentences.length);
  if (prev.part >= 0 && tail.length > 0)
    fill(prev.part, tail, prev.end, prev.end + tail.length * 2);
  return out;
}

/** 바퀴가 바뀌는 때: 사이에 난 알림 소리가 있으면 그 끝, 없으면 비운 대사 수대로 나눈 곳 */
function turnAt(
  cues: ContextCue[],
  after: number,
  next: number,
  rest: number,
  lead: number,
): number {
  const chime = cues
    .slice(0, next)
    .findLast((c) => c.start >= after && c.text === CHIME);
  if (chime) return chime.end;
  const gap = cues[next].start - after;
  return after + (rest + lead === 0 ? gap / 2 : (gap * rest) / (rest + lead));
}
