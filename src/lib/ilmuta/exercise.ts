import type { CueSentence } from "@/lib/context/cards";
import type { ContextCue } from "@/lib/context/cues";
import { spokenMeanings } from "@/lib/context/spoken-part";

// 연습 문제는 종이책에만 글이 있다. 음성이 지시문·보기·번호·주어진 말·정답을 차례로 읽으므로 자막에서 문제지를 짠다.
// 음성의 꼴: 「1.」 지시문 → 「보기」 주어진 말, 정답 → 「1.」 주어진 말 (생각할 틈) 정답 → 「2.」 …
// 번호를 받아 적지 못한 강도 있어, 번호가 없으면 쉬는 틈의 길이로 문제가 바뀐 것을 안다.

export interface ExerciseLine {
  start: number;
  /** 일본어 줄이면 글과 읽는 법, 한국어 줄이면 null */
  ja: Pick<CueSentence, "ja" | "ruby"> | null;
  ko: string;
}

export interface ExerciseQuestion {
  start: number;
  /** 주어진 말(낱말 둘이나 문장 하나) */
  given: ExerciseLine[];
  /** 정답. 여럿이면 모두 맞는 답이다 */
  answers: ExerciseLine[];
}

export interface ExerciseSection {
  start: number;
  instruction: string;
  sample: ExerciseQuestion | null;
  questions: ExerciseQuestion[];
}

/** 정답을 읽기 전에 생각할 틈(초). 주어진 말끼리는 1초 안쪽으로 붙어 나온다 */
const THINK_SEC = 2.2;
/** 번호를 받아 적지 못했어도 정답 뒤로 이만큼 쉬면 다음 문제다. 다른 정답을 더 읽을 때는 3.3초쯤 쉰다 */
const NEXT_SEC = 3.7;
/** 보기 안에서 줄 사이 틈은 이보다 짧다. 보기 뒤 첫 문제는 번호가 없어도 이만큼은 쉰다 */
const SAMPLE_SEC = 1.8;

const NUMBER = /^\d+\s*[.번]?$/u;
const SAMPLE = /^보기[.:]?$/u;
const TITLE = /^연습\s*문제[.]?$/u;
/** 지시문의 끝말 */
const ASKS = /(보세요|주세요|하세요|쓰세요|답하세요|고르세요|바꾸세요)[.]?$/u;

const koreanText = (c: ContextCue) => (c.card?.text ?? c.text).trim();

function lineOf(c: ContextCue): ExerciseLine[] {
  if (c.lang === "ko") return [{ start: c.start, ja: null, ko: koreanText(c) }];
  const sentences = c.card?.whole ? c.card.sentences : [];
  if (sentences.length === 0)
    return [
      { start: c.start, ja: { ja: c.text, ruby: [{ text: c.text }] }, ko: "" },
    ];
  const meanings = spokenMeanings(c);
  return sentences.map((s, i) => ({
    start: c.start,
    ja: { ja: s.ja, ruby: s.ruby },
    ko: meanings[i] ?? s.ko,
  }));
}

interface Draft {
  start: number;
  sample: boolean;
  cues: ContextCue[];
}

/** 한 문제의 줄들을 주어진 말과 정답으로 나눈다. 나눌 수 없으면 null */
function questionOf({ start, sample, cues }: Draft): ExerciseQuestion | null {
  if (cues.length < 2) return null;
  const gap = (i: number) => cues[i].start - cues[i - 1].end;
  const later = cues.map((_, i) => i).slice(1);
  // 보기는 생각할 틈 없이 정답까지 읽는다. 첫마디(「네,」)를 끊어 읽었으면 첫마디부터 정답이다
  const sampleAnswer =
    cues.length > 2 && isLead(cues[cues.length - 2])
      ? cues.length - 2
      : cues.length - 1;
  const at =
    // 한국어 문장을 일본어로 옮기는 문제는 말이 바뀌는 곳이 정답이다
    later.find((i) => cues[i - 1].lang === "ko" && cues[i].lang === "ja") ??
    (sample ? sampleAnswer : later.find((i) => gap(i) >= THINK_SEC));
  if (at === undefined || cues[at].lang !== "ja") return null;
  const answers = joinLeads(cues.slice(at));
  // 첫마디만 읽고 아직 나머지를 읽지 않았다
  if (isLead(cues[cues.length - 1])) return null;
  return { start, given: cues.slice(0, at).flatMap(lineOf), answers };
}

/** 대답의 첫마디 */
const LEADS = new Set(["はい", "いいえ", "うん", "ううん", "ええ"]);
const isLead = (c: ContextCue) =>
  c.lang === "ja" && LEADS.has(c.text.replace(/[、。！!,.\s]/gu, ""));

/** 첫마디와 나머지를 끊어 읽은 정답을 한 문장으로 잇는다 */
function joinLeads(cues: ContextCue[]): ExerciseLine[] {
  const out: ExerciseLine[] = [];
  let lead: ExerciseLine | null = null;
  for (const c of cues) {
    const [line, ...rest] = lineOf(c);
    if (isLead(c) && line.ja) {
      const bare = line.ja.ja.replace(/[、。]$/u, "");
      lead = {
        start: c.start,
        ja: { ja: `${bare}、`, ruby: [{ text: `${bare}、` }] },
        ko: `${line.ko.replace(/[,.]$/u, "")}, `,
      };
      continue;
    }
    out.push(
      lead?.ja && line.ja
        ? {
            start: lead.start,
            ja: {
              ja: lead.ja.ja + line.ja.ja,
              ruby: [...lead.ja.ruby, ...line.ja.ruby],
            },
            ko: lead.ko + line.ko,
          }
        : line,
      ...rest,
    );
    lead = null;
  }
  return out;
}

/**
 * 문제지를 화면에 보일 강. 지시문·주어진 말·정답이 서로 맞는지 하나씩 읽어 본 강만 넣는다
 * (받아쓰기가 틀린 채로 문제지가 되면 틀린 답을 외우게 된다).
 */
const CHECKED_LESSONS: ReadonlySet<number> = new Set([1, 2, 3]);

export const hasExerciseSheet = (lessonNo: number) =>
  CHECKED_LESSONS.has(lessonNo);

/** 듣는 동안 짚을 자리(data-note) */
export const sectionNote = (item: string, section: number) =>
  `${item}-section-${section}`;
export const questionNote = (
  item: string,
  section: number,
  question: number | "sample",
) => `${item}-question-${section}-${question}`;

export const answerNote = (question: string) => `${question}-answer`;

/** 음성이 지시문과 문제, 정답을 읽어 가는 시각표 */
export function exerciseMarks(
  item: string,
  sections: ExerciseSection[],
): { start: number; target: string }[] {
  return sections.flatMap((s, i) => [
    { start: s.start, target: sectionNote(item, i) },
    ...(s.sample
      ? [{ start: s.sample.start, target: questionNote(item, i, "sample") }]
      : []),
    ...s.questions.flatMap((q, k) => [
      { start: q.start, target: questionNote(item, i, k) },
      {
        start: q.answers[0].start,
        target: answerNote(questionNote(item, i, k)),
      },
    ]),
  ]);
}

/** 자막에서 짠 문제지. 음성의 꼴과 달라 한 문제라도 나누지 못하면 null(틀린 문제지를 보이지 않는다) */
export function exerciseSections(cues: ContextCue[]): ExerciseSection[] | null {
  const sections: { start: number; instruction: string; drafts: Draft[] }[] =
    [];
  let number: number | null = null;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    const text = koreanText(c);
    if (c.lang === "ko") {
      if (TITLE.test(text)) continue;
      if (NUMBER.test(text)) {
        number = c.start;
        continue;
      }
      // 이어지는 한국어 줄들이 「~해 보세요」로 끝나면 새 묶음의 지시문이다
      const run: string[] = [];
      for (let k = i; k < cues.length && cues[k].lang === "ko"; k++) {
        const t = koreanText(cues[k]);
        if (NUMBER.test(t) || SAMPLE.test(t)) break;
        run.push(t);
      }
      const end = run.findIndex((t) => ASKS.test(t));
      if (end >= 0) {
        sections.push({
          start: number ?? c.start,
          instruction: run.slice(0, end + 1).join(" "),
          drafts: [],
        });
        number = null;
        i += end;
        continue;
      }
    }
    const drafts = sections.at(-1)?.drafts;
    if (!drafts) return null;
    if (c.lang === "ko" && SAMPLE.test(text)) {
      drafts.push({ start: c.start, sample: true, cues: [] });
      number = null;
      continue;
    }
    const last = drafts.at(-1);
    const before = last?.cues.at(-1);
    const answered = last ? questionOf(last) !== null : false;
    if (
      !last ||
      number !== null ||
      (before && answered && c.lang === "ko") ||
      (before && answered && last.sample) ||
      (before && answered && c.start - before.end >= NEXT_SEC)
    ) {
      // 보기의 주어진 말이 둘이면 둘째 줄에서 이미 나뉜 것처럼 보인다. 보기는 번호나 쉬는 틈이 나올 때까지 잇는다
      const sampling =
        last?.sample &&
        number === null &&
        before &&
        c.start - before.end < SAMPLE_SEC;
      if (!sampling) {
        drafts.push({ start: number ?? c.start, sample: false, cues: [c] });
        number = null;
        continue;
      }
    }
    last?.cues.push(c);
  }
  const out: ExerciseSection[] = [];
  for (const { start, instruction, drafts } of sections) {
    const found = drafts.map((d) => ({ d, q: questionOf(d) }));
    if (found.some((f) => f.q === null)) return null;
    const pick = (sample: boolean) =>
      found.flatMap((f) => (f.q && f.d.sample === sample ? [f.q] : []));
    const questions = pick(false);
    if (questions.length < 2) return null;
    out.push({ start, instruction, sample: pick(true)[0] ?? null, questions });
  }
  return out.length > 0 ? out : null;
}
