import { describe, expect, it } from "vitest";
import type { CueCard } from "./card-schema";
import { cuePictureWords } from "./cue-pictures";

// 교재 문장이 아니라 모양만 같은 가짜 낱말을 쓴다(저장소 규칙)

const mountain = { ja: "山", ko: "산", picture: "mountain" };
const rain = { ja: "雨", ko: "비", emoji: "🌧️" };
const plain = { ja: "今日", ko: "오늘" };

const card = (over: Partial<CueCard>): CueCard => ({
  sentences: [],
  whole: true,
  words: [],
  ...over,
});

describe("카드에 보일 낱말 그림", () => {
  it("좁은 칸은 그림 있는 칩 뒤에 문장 그림을 잇는다(그림 없는 칩은 뺀다)", () => {
    expect(
      cuePictureWords(
        card({ words: [plain, rain], pictures: [mountain] }),
        true,
      ),
    ).toEqual([rain, mountain]);
  });

  it("넓은 화면은 칩 줄이 칩 그림을 그리므로 문장 그림만 준다", () => {
    expect(
      cuePictureWords(card({ words: [rain], pictures: [mountain] }), false),
    ).toEqual([mountain]);
  });

  it("칩과 같은 낱말의 문장 그림은 한 번만 보인다", () => {
    expect(
      cuePictureWords(card({ words: [mountain], pictures: [mountain] }), true),
    ).toEqual([mountain]);
  });

  it("문장 그림이 없는 카드나 카드가 없는 줄은 빈 목록이다", () => {
    expect(cuePictureWords(card({ words: [plain] }), false)).toEqual([]);
    expect(cuePictureWords(undefined, true)).toEqual([]);
  });
});
