// 51·52강 あげる·くれる 정리. 강의 설명을 바탕으로 세션이 직접 쓴 글과 지은 예문이다(책 칼럼을 옮기지 않았다).
// 어느 동사를 쓰는지는 `chooseGiveVerb` 규칙 하나로 정하고, 예문·연습 문제가 그 규칙과 맞는지 시험한다.

/** 나에게서 얼마나 먼 사람인지: 나 → 내 쪽(가족·내 편) → 남 */
export type Closeness = "me" | "mine" | "other";

const RANK: Record<Closeness, number> = { me: 0, mine: 1, other: 2 };

export type GiveVerb = "あげる" | "くれる";

/**
 * 주는 사람과 받는 사람으로 동사를 고른다.
 * - 받는 사람이 나면 くれる, 주는 사람이 나면 あげる
 * - 둘 다 내가 아니면 누가 나에게 더 가까운지로 정한다: 받는 쪽이 더 가까우면 くれる, 아니면 あげる
 *   (둘이 나와 같은 거리면 あげる)
 */
export function chooseGiveVerb(
  giver: Closeness,
  receiver: Closeness,
): GiveVerb {
  if (receiver === "me") return "くれる";
  if (giver === "me") return "あげる";
  return RANK[receiver] < RANK[giver] ? "くれる" : "あげる";
}

export interface GiveExample {
  ja: string;
  reading: string;
  ko: string;
  giver: Closeness;
  receiver: Closeness;
  verb: GiveVerb;
  /** 왜 이 동사인지 한 줄 */
  why: string;
}

/** 세션이 지은 예문. 강의·교재 예문과 겹치지 않게 사람·물건을 골랐다 */
export const GIVE_EXAMPLES: readonly GiveExample[] = [
  {
    ja: "わたしは 田中さんに 本を あげた。",
    reading: "わたしは たなかさんに ほんを あげた。",
    ko: "나는 다나카 씨에게 책을 줬다.",
    giver: "me",
    receiver: "other",
    verb: "あげる",
    why: "내가 남에게 준다 → あげる",
  },
  {
    ja: "田中さんが わたしに 傘を くれた。",
    reading: "たなかさんが わたしに かさを くれた。",
    ko: "다나카 씨가 나에게 우산을 줬다.",
    giver: "other",
    receiver: "me",
    verb: "くれる",
    why: "남이 나에게 준다 → くれる",
  },
  {
    ja: "田中さんが 妹に お菓子を くれた。",
    reading: "たなかさんが いもうとに おかしを くれた。",
    ko: "다나카 씨가 (내) 여동생에게 과자를 줬다.",
    giver: "other",
    receiver: "mine",
    verb: "くれる",
    why: "받는 사람이 내 가족(내 쪽) → くれる",
  },
  {
    ja: "妹が 田中さんに 花を あげた。",
    reading: "いもうとが たなかさんに はなを あげた。",
    ko: "(내) 여동생이 다나카 씨에게 꽃을 줬다.",
    giver: "mine",
    receiver: "other",
    verb: "あげる",
    why: "내 쪽 사람이 남에게 준다 → あげる",
  },
  {
    ja: "田中さんが 鈴木さんに 時計を あげた。",
    reading: "たなかさんが すずきさんに とけいを あげた。",
    ko: "다나카 씨가 스즈키 씨에게 시계를 줬다.",
    giver: "other",
    receiver: "other",
    verb: "あげる",
    why: "둘 다 남이고 나와 거리가 같다 → あげる",
  },
];

/** 주는 사람·받는 사람을 보고 동사를 골라 보는 연습. 정답은 `chooseGiveVerb`로 매긴다 */
export interface GiveQuestion {
  /** 동사 자리를 비운 문장 */
  ja: string;
  reading: string;
  ko: string;
  giver: Closeness;
  receiver: Closeness;
}

export const GIVE_QUESTIONS: readonly GiveQuestion[] = [
  {
    ja: "山田さんが わたしに ペンを ＿＿。",
    reading: "やまださんが わたしに ぺんを ＿＿。",
    ko: "야마다 씨가 나에게 펜을 줬다.",
    giver: "other",
    receiver: "me",
  },
  {
    ja: "わたしは 弟に ゲームを ＿＿。",
    reading: "わたしは おとうとに げーむを ＿＿。",
    ko: "나는 남동생에게 게임을 줬다.",
    giver: "me",
    receiver: "mine",
  },
  {
    ja: "山田さんが 父に お酒を ＿＿。",
    reading: "やまださんが ちちに おさけを ＿＿。",
    ko: "야마다 씨가 (우리) 아버지에게 술을 줬다.",
    giver: "other",
    receiver: "mine",
  },
  {
    ja: "父が 山田さんに お茶を ＿＿。",
    reading: "ちちが やまださんに おちゃを ＿＿。",
    ko: "(우리) 아버지가 야마다 씨에게 차를 줬다.",
    giver: "mine",
    receiver: "other",
  },
];

/** 연습 문제 정답(과거형으로 쓴 문장이라 た꼴로 보인다) */
export function pastForm(verb: GiveVerb): string {
  return verb === "あげる" ? "あげた" : "くれた";
}

export const CLOSENESS_LABEL: Record<Closeness, string> = {
  me: "나",
  mine: "내 쪽(가족·내 편)",
  other: "남",
};
