import type { CueCard, CueWord } from "./card-schema";

// 자막 카드에 보일 낱말 그림을 고른다. 화면을 모르는 순수 함수다(재생 화면이 그림 표를 받지 않게 꼴만 쓴다).

const hasPicture = (w: CueWord) => !!(w.picture || w.emoji);

/**
 * 카드에 보일 그림 낱말: 그림 있는 칩, 그리고 칩을 다시 두지 않은 문장 그림(card.pictures).
 * withChips가 false면 문장 그림만 준다(칩 줄이 칩 그림을 따로 그리는 넓은 화면)
 */
export function cuePictureWords(
  card: CueCard | undefined,
  withChips: boolean,
): CueWord[] {
  if (!card) return [];
  const chips = withChips ? card.words.filter(hasPicture) : [];
  const sentence = (card.pictures ?? []).filter(
    (p) => hasPicture(p) && !chips.some((c) => c.ja === p.ja),
  );
  return [...chips, ...sentence];
}
