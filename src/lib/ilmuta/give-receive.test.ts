import { describe, expect, it } from "vitest";
import {
  chooseGiveVerb,
  GIVE_EXAMPLES,
  GIVE_QUESTIONS,
  pastForm,
} from "./give-receive";

describe("chooseGiveVerb", () => {
  it("받는 사람이 나면 주는 사람이 누구든 くれる다", () => {
    expect(chooseGiveVerb("other", "me")).toBe("くれる");
    expect(chooseGiveVerb("mine", "me")).toBe("くれる");
  });

  it("주는 사람이 나면 받는 사람이 내 가족이어도 あげる다", () => {
    expect(chooseGiveVerb("me", "other")).toBe("あげる");
    expect(chooseGiveVerb("me", "mine")).toBe("あげる");
  });

  it("남이 내 쪽 사람에게 주면 くれる, 내 쪽 사람이 남에게 주면 あげる다", () => {
    expect(chooseGiveVerb("other", "mine")).toBe("くれる");
    expect(chooseGiveVerb("mine", "other")).toBe("あげる");
  });

  it("둘이 나와 같은 거리면 あげる다", () => {
    expect(chooseGiveVerb("other", "other")).toBe("あげる");
    expect(chooseGiveVerb("mine", "mine")).toBe("あげる");
  });
});

describe("지은 예문과 연습 문제", () => {
  it("예문마다 적어 둔 동사가 규칙으로 고른 동사와 같고 문장에도 그 동사가 들어 있다", () => {
    for (const e of GIVE_EXAMPLES) {
      expect(chooseGiveVerb(e.giver, e.receiver)).toBe(e.verb);
      expect(e.ja).toContain(pastForm(e.verb));
      expect(e.reading).toContain(pastForm(e.verb));
    }
  });

  it("연습 문제는 두 동사가 모두 정답으로 나온다", () => {
    const answers = new Set(
      GIVE_QUESTIONS.map((q) => chooseGiveVerb(q.giver, q.receiver)),
    );
    expect([...answers].sort()).toEqual(["あげる", "くれる"]);
  });
});
