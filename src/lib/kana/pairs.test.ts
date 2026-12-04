import { describe, expect, it } from "vitest";
import { ALL_CARD_IDS, type CardId, parseCardId } from "./data";
import { learnerPairs, PAIR_GROUPS, pairQuestions, pairQueue } from "./pairs";
import { seededRng } from "./quiz";
import { DAY, newCard } from "./srs";
import { answer, emptyKanaData, type KanaData } from "./state";

const T0 = Date.UTC(2027, 1, 1, 0, 0, 0); // 서울 2027-02-01 09:00

/** 기본 글자를 모두 배운 상태 */
function learnedAll(): KanaData {
  const cards = Object.fromEntries(
    ALL_CARD_IDS.map((id) => [id, newCard(T0 - 10 * DAY)]),
  );
  return { ...emptyKanaData(), cards };
}

describe("PAIR_GROUPS", () => {
  it("묶음마다 글자가 둘 이상이고, 모두 있는 카드이며, 한 묶음은 한 글자 종류다", () => {
    const ids = new Set<string>(ALL_CARD_IDS);
    for (const g of PAIR_GROUPS) {
      expect(g.cards.length).toBeGreaterThanOrEqual(2);
      expect(g.cards.filter((c) => !ids.has(c))).toEqual([]);
      expect(new Set(g.cards.map((c) => parseCardId(c).script)).size).toBe(1);
    }
  });

  it("묶음 id가 겹치지 않는다(연습 기록 키로 쓴다)", () => {
    const ids = PAIR_GROUPS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("pairQueue", () => {
  it("아직 다 배우지 않은 묶음은 내지 않는다", () => {
    const d = {
      ...emptyKanaData(),
      cards: {
        "hira:sa": newCard(T0),
        "hira:chi": newCard(T0),
        "hira:ru": newCard(T0),
        "hira:ro": newCard(T0),
      },
    };
    expect(pairQueue(d, T0).map((g) => g.id)).toEqual(["ru-ro"]);
  });

  it("실제로 헷갈린 기록이 있는 묶음을 먼저 낸다", () => {
    let d = learnedAll();
    d = answer(d, "kata:so", false, T0, "kata:n");
    d = answer(d, "kata:so", false, T0, "kata:n");
    d = answer(d, "hira:ne", false, T0, "hira:wa");
    expect(
      pairQueue(d, T0 + DAY)
        .map((g) => g.id)
        .slice(0, 2),
    ).toEqual(["so-n", "ne-re-wa"]);
  });

  it("오늘 이미 연습한 묶음은 헷갈린 기록이 있어도 뒤로 미룬다", () => {
    let d = learnedAll();
    d = answer(d, "kata:so", false, T0, "kata:n");
    d = { ...d, pairs: { "so-n": T0 } };
    const order = pairQueue(d, T0 + 60_000).map((g) => g.id);
    expect(order.at(-1)).toBe("so-n");
  });

  it("정해 둔 묶음에 없는 짝을 헷갈리면 그 짝도 연습 묶음으로 낸다", () => {
    const d = answer(learnedAll(), "hira:ma", false, T0, "hira:mo");
    expect(learnerPairs(d).map((g) => g.cards)).toEqual([
      ["hira:ma", "hira:mo"],
    ]);
    expect(pairQueue(d, T0 + DAY)[0].id).toBe("mix:hira:ma|hira:mo");
  });
});

describe("pairQuestions", () => {
  const group = PAIR_GROUPS.find((g) => g.id === "ne-re-wa");
  if (!group) throw new Error("묶음 없음");

  it("글자마다 소리→글자·글자→소리를 한 번씩 내고, 보기는 묶음 글자뿐이다", () => {
    const qs = pairQuestions(group, seededRng(1), () => true);
    expect(qs).toHaveLength(6);
    for (const c of group.cards)
      expect(
        qs
          .filter((q) => q.answer === c)
          .map((q) => q.kind)
          .sort(),
      ).toEqual(["char-to-sound", "sound-to-char"]);
    for (const q of qs)
      expect([...q.choices].sort()).toEqual([...group.cards].sort());
  });

  it("소리가 없는 글자는 글자→소리만 낸다", () => {
    const qs = pairQuestions(
      group,
      seededRng(2),
      (c: CardId) => c !== "hira:wa",
    );
    expect(qs.filter((q) => q.answer === "hira:wa").map((q) => q.kind)).toEqual(
      ["char-to-sound"],
    );
  });

  it("같은 글자가 연달아 나오지 않는다", () => {
    for (let seed = 0; seed < 30; seed++) {
      const qs = pairQuestions(group, seededRng(seed), () => true);
      const repeats = qs.filter(
        (q, i) => i > 0 && q.answer === qs[i - 1].answer,
      );
      expect(repeats).toEqual([]);
    }
  });
});
