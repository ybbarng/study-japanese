import { describe, expect, it } from "vitest";
import { withGrammarTerms } from "./grammar-terms";

describe("한국어 줄의 문법 용어", () => {
  it.each([
    ["나이형과 타형을 시험합니다.", "ない형과 た형을 시험합니다."],
    ["이번에는 동사태형이에요.", "이번에는 동사て형이에요."],
    ["이형경사의 정중채형", "い형용사의 정중체형"],
    ["나 향용사의 보통 체형", "な형용사의 보통체형"],
    ["인류동사, 이류 동사, 삼뇨동사", "1류동사, 2류동사, 3류동사"],
    ["17가에서는 시험을 합니다.", "17과에서는 시험을 합니다."],
    ["모모가 모모입니다.", "뭐뭐가 뭐뭐입니다."],
  ])("「%s」는 교재 표기로 바로잡는다", (heard, fixed) => {
    expect(withGrammarTerms(heard)).toBe(fixed);
  });

  it.each([
    // 「이」가 「이것」의 뜻일 수 있다
    "이 형용사는 시험에 나옵니다.",
    "형태가 바뀌고 사전형이 됩니다.",
    "3개가 있는 방입니다.",
    "누나 형용사",
  ])("「%s」처럼 뜻이 갈리거나 맞게 적힌 글은 그대로 둔다", (text) => {
    expect(withGrammarTerms(text)).toBe(text);
  });
});
