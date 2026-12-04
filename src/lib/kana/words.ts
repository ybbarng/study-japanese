import { type CardId, cardId, getSound, parseCardId } from "./data";
import { LESSONS, type Word } from "./lessons";
import { pickDistractors, type Rng, shuffle } from "./quiz";
import { scriptOf, tokenize } from "./text";

/**
 * 낱말로 가나 읽기. 글자 하나씩 고르는 연습만 하면 낱말 속에서는 못 읽는 일이 생긴다
 * (고립 암기). 배운 글자로 된 낱말을 읽게 해 글자를 맥락에서 꺼내 쓰게 한다.
 */

const HANGUL_BASE = 0xac00;
const FINAL = { n: 4, s: 19 } as const;

/** 한글 글자에 받침을 붙인다. 이미 받침이 있거나 한글이 아니면 그대로 */
function addFinal(text: string, final: number): string {
  const last = text.at(-1);
  if (!last) return text;
  const code = last.charCodeAt(0) - HANGUL_BASE;
  if (code < 0 || code > 11171 || code % 28 !== 0) return text;
  return text.slice(0, -1) + String.fromCharCode(last.charCodeAt(0) + final);
}

/**
 * 가나 낱말을 가나 화면이 쓰는 한글 소리로 적는다(か는 언제나 '카', data.ts `ko`).
 * ん은 앞 글자에 받침 ㄴ, っ은 받침 ㅅ, 길게 끄는 소리(ー, おう 등)는 그대로 적어 길이를 살린다.
 * 모르는 글자가 있으면 null.
 */
export function readingHangul(kana: string): string | null {
  let out = "";
  for (const u of tokenize(kana)) {
    if (u.soundId === "n" && out) out = addFinal(out, FINAL.n);
    else if (u.soundId) out += getSound(u.soundId).ko;
    else if (u.mark === "sokuon" && out) out = addFinal(out, FINAL.s);
    else if (u.mark === "chouon") out += "ー";
    else return null;
  }
  return out;
}

/** 끝낸 레슨의 낱말(그 레슨까지 배운 글자로 읽힌다). 같은 낱말은 한 번만 */
export function wordsOfLessons(completed: ReadonlySet<string>): Word[] {
  const seen = new Set<string>();
  const out: Word[] = [];
  for (const l of LESSONS) {
    if (!completed.has(l.id)) continue;
    for (const w of l.words)
      if (!seen.has(w.kana)) {
        seen.add(w.kana);
        out.push(w);
      }
  }
  return out;
}

/** 낱말 문제: 빈칸 채우기(뜻·소리를 보고 빠진 글자 고르기) 또는 읽는 법 고르기 */
export type WordQuestion =
  | {
      kind: "fill";
      word: Word;
      /** 빈칸 자리(tokenize 단위 차례) */
      blank: number;
      answer: CardId;
      choices: CardId[];
    }
  | {
      kind: "read";
      word: Word;
      answer: string;
      /** 한글 소리 보기 4개(답 포함, 섞인 차례) */
      choices: string[];
    };

/**
 * 낱말 한 판. 빈칸 채우기와 읽는 법 고르기를 번갈아 낸다.
 * 빈칸 채우기의 오답은 헷갈리는 짝을 먼저 쓰고(quiz.ts `pickDistractors`), 배운 글자에서 고른다.
 */
export function makeWordRound(
  words: readonly Word[],
  learned: readonly CardId[],
  rng: Rng,
  count = 10,
): WordQuestion[] {
  const usable = words.filter((w) => readingHangul(w.kana) !== null);
  if (usable.length < 4) return [];
  const picked = shuffle(usable, rng).slice(0, count);
  return picked.map((word, i) => {
    if (i % 2 === 0) {
      const fill = fillQuestion(word, learned, rng);
      if (fill) return fill;
    }
    return readQuestion(word, usable, rng);
  });
}

function fillQuestion(
  word: Word,
  learned: readonly CardId[],
  rng: Rng,
): WordQuestion | null {
  const script = scriptOf(word.kana);
  const units = tokenize(word.kana);
  const slots = units
    .map((u, k) => ({ u, k }))
    .filter(({ u }) => u.soundId && u.soundId !== "n");
  if (slots.length === 0) return null;
  const { u, k } = slots[Math.floor(rng() * slots.length)];
  const answer = cardId(script, u.soundId as string);
  const pool = learned.filter((c) => parseCardId(c).script === script);
  const choices = shuffle([answer, ...pickDistractors(answer, pool, rng)], rng);
  return { kind: "fill", word, blank: k, answer, choices };
}

function readQuestion(
  word: Word,
  usable: readonly Word[],
  rng: Rng,
): WordQuestion {
  const answer = readingHangul(word.kana) as string;
  const len = [...answer].length;
  // 길이가 비슷한 낱말을 오답으로 먼저 쓴다(글자 수만 보고 고르지 않게)
  const others = shuffle(
    usable
      .map((w) => readingHangul(w.kana) as string)
      .filter((h, k, all) => h !== answer && all.indexOf(h) === k),
    rng,
  ).sort(
    (a, b) => Math.abs([...a].length - len) - Math.abs([...b].length - len),
  );
  return {
    kind: "read",
    word,
    answer,
    choices: shuffle([answer, ...others.slice(0, 3)], rng),
  };
}

/** 빈칸 자리를 □로 바꾼 낱말 조각들(화면에서 빈칸만 따로 꾸미려고) */
export function blankedUnits(
  word: Word,
  blank: number,
): { text: string; blank: boolean }[] {
  return tokenize(word.kana).map((u, k) => ({
    text: k === blank ? "□" : u.text,
    blank: k === blank,
  }));
}
