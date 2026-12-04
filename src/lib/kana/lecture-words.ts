import type { Ilmuta } from "@/lib/textbook/schema";
import { type ContextWord, kanaFormOf } from "./context-read";
import { canRead, type Learned } from "./course";

/**
 * 가나 레슨 날의 "방금 들은 강의 낱말". 교재 데이터(git 밖)에서 그날 강의 단어 코너 낱말을 뽑고,
 * 그날까지 배운 글자로 읽히는 것을 고른다. 화면을 모르는 순수 함수(서버 페이지가 교재를 넘긴다).
 */

export interface LectureWord extends ContextWord {
  /** 나온 강 */
  lecture: number;
}

/** `upto`강까지 단어 코너 낱말(같은 가나는 한 번만, 그 강부터 앞 강 차례로) */
export function lectureWordsUpTo(book: Ilmuta, upto: number): LectureWord[] {
  const seen = new Set<string>();
  const out: LectureWord[] = [];
  const lessons = book.lessons
    .filter((l) => l.no <= upto)
    .sort((a, b) => b.no - a.no);
  for (const l of lessons)
    for (const e of l.examples) {
      if (e.kind !== "words") continue;
      for (const s of e.sentences) {
        const kana = kanaFormOf(s);
        if (!kana || seen.has(kana)) continue;
        seen.add(kana);
        out.push({ ja: s.ja, reading: s.reading, ko: s.ko, lecture: l.no });
      }
    }
  return out;
}

export interface LectureReadable {
  lecture: number;
  /** 그날 강 가나 낱말 수 */
  total: number;
  /** 그중 배운 글자로 읽히는 낱말 */
  readable: LectureWord[];
  /** 앞 강 낱말 중 읽히는 것(그날 강 낱말이 모자랄 때 채운다) */
  earlier: LectureWord[];
}

/** 레슨 끝에 읽을 낱말 하나(교재 낱말이면 `from`에 강 이름) */
export interface ReadWord {
  kana: string;
  meaning: string;
  from?: string;
}

/**
 * 레슨 끝 "낱말 읽기" 차례: 그날 강의 낱말 중 읽히는 것(최대 `fromLecture`개) → 앞 강 낱말 →
 * 세션이 고른 레슨 낱말 순으로 `max`개. 강의를 듣고 온 소리를 바로 글자로 읽게 하려고 강의 낱말을 앞에 둔다.
 */
export function dayReadWords(
  stat: LectureReadable,
  lessonWords: readonly { kana: string; meaning: string }[],
  max = 8,
  fromLecture = 5,
): ReadWord[] {
  const out: ReadWord[] = [];
  const seen = new Set<string>();
  const push = (w: ReadWord) => {
    if (out.length >= max || seen.has(w.kana)) return;
    seen.add(w.kana);
    out.push(w);
  };
  const lect = (w: LectureWord): ReadWord => ({
    kana: kanaFormOf(w) as string,
    meaning: w.ko,
    from: `일무따 ${w.lecture}강`,
  });
  for (const w of stat.readable.slice(0, fromLecture)) push(lect(w));
  for (const w of stat.earlier.slice(0, Math.max(0, fromLecture - out.length)))
    push(lect(w));
  for (const w of lessonWords) push(w);
  return out;
}

/** 그날 강 낱말 중 읽히는 것과 비율 */
export function lectureReadable(
  words: readonly LectureWord[],
  lecture: number,
  learned: Learned,
): LectureReadable {
  const read = (w: LectureWord) => canRead(kanaFormOf(w) ?? "", learned);
  const today = words.filter((w) => w.lecture === lecture);
  return {
    lecture,
    total: today.length,
    readable: today.filter(read),
    earlier: words.filter((w) => w.lecture < lecture && read(w)),
  };
}
