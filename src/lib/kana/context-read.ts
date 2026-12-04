import { type Rng, shuffle } from "./quiz";
import { readingHangul } from "./words";

/**
 * 강의 낱말을 가나로 읽기. 일무따 강 화면의 단어 단계에서, 그 강 낱말의 읽는 법(가나)만 보이고
 * 한글 소리 넷 가운데 고르게 한다. 강의를 듣는 1분기 내내 가나를 맥락에서 꺼내 쓰게 하려고.
 * 낱말 데이터는 서버가 읽는 교재 데이터(git 밖)에서 오고, 여기서는 모양만 안다.
 */

export interface ContextWord {
  /** 교재 표기(한자 섞임일 수 있다) */
  ja: string;
  /** 읽는 법(가나) */
  reading?: string;
  /** 한국어 뜻 */
  ko: string;
}

export interface ContextReadQuestion {
  word: ContextWord;
  /** 화면에 보일 가나 */
  kana: string;
  /** 답(한글 소리) */
  answer: string;
  /** 한글 소리 보기(답 포함, 섞인 차례) */
  choices: string[];
}

/** 낱말을 읽을 가나. 읽는 법이 있으면 그것, 없으면 표기가 가나뿐일 때 표기. 못 읽으면 null */
export function kanaFormOf(word: ContextWord): string | null {
  const kana = (word.reading ?? word.ja).trim();
  return readingHangul(kana) === null ? null : kana;
}

/**
 * 가나로 읽기 문제. 가나로 읽을 수 있는 낱말이 4개보다 적으면 빈 배열(보기를 못 만든다).
 * 같은 가나는 한 번만 낸다.
 */
export function makeContextRead(
  words: readonly ContextWord[],
  rng: Rng,
  count = 8,
): ContextReadQuestion[] {
  const seen = new Set<string>();
  const items: { word: ContextWord; kana: string; hangul: string }[] = [];
  for (const word of words) {
    const kana = kanaFormOf(word);
    if (!kana || seen.has(kana)) continue;
    const hangul = readingHangul(kana) as string;
    // 소리가 같은 두 낱말(표기만 다름)은 보기에서 가를 수 없어 하나만
    if (items.some((x) => x.hangul === hangul)) continue;
    seen.add(kana);
    items.push({ word, kana, hangul });
  }
  if (items.length < 4) return [];
  return shuffle(items, rng)
    .slice(0, count)
    .map((it) => {
      const others = shuffle(
        items.filter((x) => x !== it).map((x) => x.hangul),
        rng,
      ).slice(0, 3);
      return {
        word: it.word,
        kana: it.kana,
        answer: it.hangul,
        choices: shuffle([it.hangul, ...others], rng),
      };
    });
}
