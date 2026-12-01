import { describe, expect, it } from "vitest";
import { KANJI_RANGE } from "./scripts";

const kanji = new RegExp(`^[${KANJI_RANGE}]$`, "u");
// 호환 한자는 NFC로 맞추면 다른 글자로 바뀌므로 글자 대신 코드 번호로 적는다
const isKanji = (codes: number[]) =>
  codes.map((c) => kanji.test(String.fromCodePoint(c)));

describe("한자 글자 범위", () => {
  it("CJK 확장 A·통합 한자·호환 한자의 처음과 끝을 품는다", () => {
    expect(isKanji([0x3400, 0x4e00, 0x8c48, 0x9fff, 0xf900, 0xfaff])).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it("한글 음절·자모와 통합 한자·호환 한자 사이 글자는 품지 않는다", () => {
    expect(isKanji([0xac00, 0xd7a3, 0xc57c, 0x3131, 0xa000, 0xf8ff])).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });
});
