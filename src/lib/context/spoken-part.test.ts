import { describe, expect, it } from "vitest";
import { outside, spokenPart } from "./spoken-part";

// 교재 글이 아니라 모양만 같은 가짜 문장
const cue = (text: string, ...ja: string[]) => ({
  text,
  card: {
    sentences: ja.map((s) => ({ ja: s, ko: "뜻", ruby: [{ text: s }] })),
    whole: true,
    words: [],
  },
});

describe("지금 읽는 조각의 자리", () => {
  it("대사의 뒤 반만 읽었으면 그 자리를 돌려준다", () => {
    const ja = "ううん、山じゃない。川。";
    const part = spokenPart(cue("川", ja));
    expect(ja.slice(part?.start, part?.end)).toBe("川。");
  });

  it("앞 반만 읽었으면 쉼표까지 그 자리다", () => {
    const ja = "ヤマは、川は？";
    const part = spokenPart(cue("やまは。", ja));
    expect(ja.slice(part?.start, part?.end)).toBe("ヤマは、");
  });

  it("대사를 다 읽었으면(부호만 달라도) 없다", () => {
    expect(spokenPart(cue("山 川", "山、川。"))).toBeNull();
  });

  it("같은 말이 대사에 두 번 나오면 어느 쪽인지 몰라 없다", () => {
    expect(spokenPart(cue("山", "山と山。"))).toBeNull();
  });

  it("받아쓰기 표기가 달라 찾지 못하면 없다", () => {
    expect(spokenPart(cue("やま", "山と川。"))).toBeNull();
  });

  it("문장 여럿을 이어 읽은 줄은 나누지 않는다", () => {
    expect(spokenPart(cue("山", "山。", "川。"))).toBeNull();
  });
});

describe("읽는 자리 밖인 글 조각", () => {
  it.each([
    { a: 0, b: 2, want: true },
    { a: 1, b: 3, want: false },
    { a: 2, b: 5, want: false },
    { a: 5, b: 6, want: true },
  ])("$a~$b → $want", ({ a, b, want }) => {
    expect(outside({ start: 2, end: 5 }, a, b)).toBe(want);
  });

  it("읽는 자리가 없으면 흐린 곳도 없다", () => {
    expect(outside(null, 0, 1)).toBe(false);
  });
});
