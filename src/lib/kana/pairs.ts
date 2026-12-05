import { type CardId, parseCardId } from "./data";
import { type Rng, shuffle } from "./quiz";
import { DAY } from "./srs";
import { type KanaData, pairKey } from "./state";

/**
 * 모양이 닮아 자주 헷갈리는 글자 묶음. 나란히 놓고 다른 곳을 짚어 준 뒤, 묶음 안에서만 고르는 문제를 낸다.
 * `tip`은 두 글자를 가르는 곳만 짧게 적는다(외우는 이야기는 hints.ts가 맡는다).
 */
export interface PairGroup {
  id: string;
  cards: CardId[];
  tip: string;
}

export const PAIR_GROUPS: readonly PairGroup[] = [
  {
    id: "sa-chi-ki",
    cards: ["hira:sa", "hira:chi", "hira:ki"],
    tip: "さ·き는 아래 획이 왼쪽으로 둥근 'c' 꼴, ち는 오른쪽으로 둥근 숫자 5의 아랫부분 꼴이에요. き는 さ에 가로획이 하나 더 있어요(가로 둘).",
  },
  {
    id: "nu-me",
    cards: ["hira:nu", "hira:me"],
    tip: "둘 다 엇갈린 획 위에 큰 고리를 그려요. ぬ는 끝에 작은 매듭 고리가 하나 더 있고, め는 매듭 없이 끝나요.",
  },
  {
    id: "ne-re-wa",
    cards: ["hira:ne", "hira:re", "hira:wa"],
    tip: "왼쪽 세로획은 셋이 같아요. 오른쪽 끝이 ね는 작은 매듭 고리, れ는 밖으로 삐쳐 올리는 꼬리, わ는 안으로 둥글게 감아 닫아요.",
  },
  {
    id: "ru-ro",
    cards: ["hira:ru", "hira:ro"],
    tip: "る는 끝에 작은 고리가 있고, ろ는 고리 없이 열린 채 끝나요.",
  },
  {
    id: "ha-ho",
    cards: ["hira:ha", "hira:ho"],
    tip: "は는 오른쪽 가로획이 하나, ほ는 가로획이 둘이고 맨 위 가로획이 세로획 꼭대기를 막아요.",
  },
  {
    id: "i-ri",
    cards: ["hira:i", "hira:ri"],
    tip: "い는 왼쪽 획이 길고 두 획이 나란히 서요. り는 오른쪽 획이 길게 아래로 내려가요.",
  },
  {
    id: "a-o",
    cards: ["hira:a", "hira:o"],
    tip: "お는 오른쪽 위에 점이 있어요. あ는 점이 없고 비스듬한 획이 가운데를 지나요.",
  },
  {
    id: "ta-na",
    cards: ["hira:ta", "hira:na"],
    tip: "왼쪽 十 꼴은 같아요. た는 오른쪽에 こ가 있고, な는 오른쪽에 점과 매듭 고리가 있어요.",
  },
  {
    id: "shi-tsu",
    cards: ["kata:shi", "kata:tsu"],
    tip: "シ는 점 둘이 왼쪽에 위아래로 서고 마지막 획을 아래에서 위로 쳐 올려요. ツ는 점 둘이 위에 나란히 서고 마지막 획을 위에서 아래로 내려요.",
  },
  {
    id: "so-n",
    cards: ["kata:so", "kata:n"],
    tip: "ソ는 긴 획을 위에서 아래로 내려요(ツ처럼). ン은 긴 획을 아래에서 위로 쳐 올려요(シ처럼).",
  },
  {
    id: "ku-ke-ta",
    cards: ["kata:ku", "kata:ke", "kata:ta"],
    tip: "ク 안에 짧은 획을 하나 더하면 タ예요. ケ는 가로획이 오른쪽으로 길게 뻗고 세로획이 그 아래로 떨어져요.",
  },
  {
    id: "u-wa-fu",
    cards: ["kata:u", "kata:wa", "kata:fu"],
    tip: "フ는 한 획이에요. ワ는 フ 왼쪽에 짧은 세로획이 더 있고, ウ는 ワ 위에 점이 하나 더 있어요.",
  },
  {
    id: "su-nu",
    cards: ["kata:su", "kata:nu"],
    tip: "ス는 짧은 획이 오른쪽 아래로 삐쳐요. ヌ는 짧은 획이 큰 획을 가로질러 엇갈려요.",
  },
  {
    id: "ko-yu",
    cards: ["kata:ko", "kata:yu"],
    tip: "コ는 오른쪽이 막힌 네모 반쪽이에요. ユ는 아래 가로획이 길게 뻗어 받쳐요.",
  },
  {
    id: "chi-te",
    cards: ["kata:chi", "kata:te"],
    tip: "テ는 맨 위 획이 곧은 가로획이에요. チ는 맨 위 획이 비스듬히 기울어요.",
  },
  {
    id: "a-ma",
    cards: ["kata:a", "kata:ma"],
    tip: "ア는 가운데서 긴 획이 왼쪽 아래로 내려가요. マ는 안쪽에 짧은 점 하나만 찍혀요.",
  },
];

/** 묶음의 글자를 모두 배웠는지 */
function allLearned(group: PairGroup, learned: ReadonlySet<string>): boolean {
  return group.cards.every((c) => learned.has(c));
}

/** 묶음 안 글자끼리 헷갈린 횟수의 합 */
export function groupMisses(group: PairGroup, data: KanaData): number {
  let n = 0;
  for (const a of group.cards)
    for (const b of group.cards)
      if (a < b) n += data.confusions[pairKey(a, b)]?.miss ?? 0;
  return n;
}

/**
 * 학습자가 실제로 헷갈렸지만 정해 둔 묶음에 없는 짝. 둘 다 배운 글자만, 많이 헷갈린 차례로.
 * 묶음 id는 `mix:<키>`로 만든다(연습 기록 `pairs`에 그대로 쓴다).
 */
export function learnerPairs(data: KanaData): PairGroup[] {
  const known = new Set(
    PAIR_GROUPS.flatMap((g) =>
      g.cards.flatMap((a) => g.cards.map((b) => pairKey(a, b))),
    ),
  );
  return Object.entries(data.confusions)
    .filter(([k]) => !known.has(k))
    .filter(([k]) => k.split("|").every((id) => id in data.cards))
    .sort(([ka, a], [kb, b]) => b.miss - a.miss || (ka < kb ? -1 : 1))
    .map(([k]) => ({
      id: `mix:${k}`,
      cards: k.split("|") as CardId[],
      tip: "직접 헷갈렸던 두 글자예요. 나란히 놓고 다른 곳을 찾아본 뒤 골라 봐요.",
    }));
}

/**
 * 오늘 연습할 짝 묶음 차례. 실제로 헷갈린 기록이 많은 묶음이 먼저, 그다음 오래 연습하지 않은 묶음.
 * 글자를 모두 배운 묶음만 낸다.
 */
export function pairQueue(data: KanaData, now: number): PairGroup[] {
  const learned = new Set(Object.keys(data.cards));
  const fixed = PAIR_GROUPS.filter((g) => allLearned(g, learned));
  const all = [...fixed, ...learnerPairs(data)];
  const misses = (g: PairGroup) => groupMisses(g, data);
  const last = (g: PairGroup) => data.pairs[g.id] ?? 0;
  // 하루 안에 다시 본 묶음은 헷갈린 기록이 있어도 뒤로(같은 날 같은 묶음만 되풀이하지 않게)
  const fresh = (g: PairGroup) => now - last(g) >= DAY / 2;
  return all.sort(
    (a, b) =>
      Number(fresh(b)) - Number(fresh(a)) ||
      misses(b) - misses(a) ||
      last(a) - last(b),
  );
}

/** 짝 연습 문제: 묶음 글자 하나를 보이거나 들려주고, 보기는 묶음 글자(또는 소리)만 */
export interface PairQuestion {
  kind: "sound-to-char" | "char-to-sound";
  answer: CardId;
  choices: CardId[];
}

/**
 * 묶음 하나의 문제. 글자마다 두 방향(소리→글자, 글자→소리)을 한 번씩, 섞어서.
 * 소리가 없는 글자(요음 등)는 글자→소리만 낸다. 같은 글자가 연달아 나오지 않게 한다.
 */
export function pairQuestions(
  group: PairGroup,
  rng: Rng,
  hasSound: (c: CardId) => boolean,
): PairQuestion[] {
  const qs: PairQuestion[] = [];
  for (const c of group.cards) {
    if (hasSound(c))
      qs.push({ kind: "sound-to-char", answer: c, choices: group.cards });
    qs.push({ kind: "char-to-sound", answer: c, choices: group.cards });
  }
  // 남은 문제가 가장 많은 글자 가운데서 바로 앞과 다른 글자를 고른다(그래야 끝에 같은 글자만 남지 않는다)
  let left = shuffle(qs, rng);
  const out: PairQuestion[] = [];
  while (left.length > 0) {
    const prev = out.at(-1)?.answer;
    const count = (c: CardId) => left.filter((q) => q.answer === c).length;
    const cands = left.filter((q) => q.answer !== prev);
    const pool = cands.length > 0 ? cands : left;
    const most = Math.max(...pool.map((q) => count(q.answer)));
    const pick = pool.find((q) => count(q.answer) === most) as PairQuestion;
    out.push(pick);
    left = left.filter((q) => q !== pick);
  }
  return out.map((q) => ({ ...q, choices: shuffle(q.choices, rng) }));
}

/** 묶음이 어느 글자 종류인지(화면 제목용) */
export function groupScript(group: PairGroup): "hira" | "kata" {
  return parseCardId(group.cards[0]).script;
}
