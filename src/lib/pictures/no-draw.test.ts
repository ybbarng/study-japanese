import { describe, expect, it } from "vitest";
import { EMOJI, emojiOf } from "@/lib/context/emoji";
import { WORD_MANIFESTS, wordPictureId } from "./index";
import {
  drawCoverage,
  missingPictures,
  NO_DRAW_KIND_LABEL,
  NO_DRAW_WORDS,
  noDrawKind,
  pictureStatus,
} from "./no-draw";
import { NO_DRAW_GROUPS } from "./no-draw-words";

describe("그리지 않는 표", () => {
  it("그림 표에 있는 낱말이 그리지 않는 표에 함께 있지 않다", () => {
    const both = Object.keys(NO_DRAW_WORDS).filter((ja) => wordPictureId(ja));
    expect(both).toEqual([]);
  });

  it("그림 표의 낱말을 그리지 않는 표가 뗀 꼴로 붙잡지 않는다", () => {
    const pictured = Object.values(WORD_MANIFESTS).flatMap((m) =>
      Object.keys(m),
    );
    expect(pictured.filter((ja) => noDrawKind(ja))).toEqual([]);
  });

  it("그림 문자가 있는 낱말이 그리지 않는 표에 함께 있지 않다", () => {
    const both = [
      ...Object.keys(NO_DRAW_WORDS).filter((ja) => emojiOf(ja)),
      ...Object.keys(EMOJI).filter((ja) => noDrawKind(ja)),
    ];
    expect(both).toEqual([]);
  });

  it("한 낱말이 두 갈래에 들어가지 않는다", () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const [kind, words] of NO_DRAW_GROUPS)
      for (const ja of words) {
        const prev = seen.get(ja);
        if (prev) twice.push(`${ja}: ${prev}, ${kind}`);
        seen.set(ja, kind);
      }
    expect(twice).toEqual([]);
  });

  it("갈래마다 화면에 쓸 이름이 있다", () => {
    for (const [kind] of NO_DRAW_GROUPS)
      expect(NO_DRAW_KIND_LABEL[kind]).toBeTruthy();
  });
});

describe("noDrawKind", () => {
  it("뒤의 な·する를 뗀 꼴로도 찾는다", () => {
    expect(noDrawKind("簡単な")).toBe("abstract");
    expect(noDrawKind("練習する")).toBe("abstract");
  });

  it("표에 없으면 undefined, Object 기본 속성 이름에도 걸리지 않는다", () => {
    expect(noDrawKind("傘")).toBeUndefined();
    expect(noDrawKind("constructor")).toBeUndefined();
  });
});

describe("pictureStatus", () => {
  it("그린 그림 → 그림 문자 → 그리지 않음 → 빠짐 차례로 고른다", () => {
    expect(pictureStatus("傘")).toBe("picture");
    expect(pictureStatus("ええ")).toBe("noDraw");
    expect(pictureStatus("テスト語")).toBe("missing");
  });

  it("화면이 이미 붙인 표시가 있으면 그것을 따른다", () => {
    expect(pictureStatus("テスト語", { emoji: "🌂" })).toBe("emoji");
    expect(pictureStatus("テスト語", { picture: "m01-umbrella" })).toBe(
      "picture",
    );
  });
});

describe("missingPictures", () => {
  it("그림도 없고 그리지 않는 표에도 없는 낱말만 한 번씩 돌려준다", () => {
    expect(
      missingPictures(["傘", "ええ", "テスト語", "テスト語", "山田語"]),
    ).toEqual(["テスト語", "山田語"]);
  });
});

describe("drawCoverage", () => {
  it("그리지 않는 낱말을 분모에서 빼고 센다", () => {
    expect(
      drawCoverage(["picture", "noDraw", "noDraw", "noDraw", "missing"]),
    ).toEqual({
      total: 5,
      targets: 2,
      covered: 1,
      noDraw: 3,
      missing: 1,
      rate: 0.5,
    });
  });

  it("그림 문자도 그림이 붙은 것으로 센다", () => {
    expect(drawCoverage(["emoji", "picture"]).rate).toBe(1);
  });

  it("그릴 대상이 없으면 비율은 1이다", () => {
    expect(drawCoverage(["noDraw"]).rate).toBe(1);
    expect(drawCoverage([]).rate).toBe(1);
  });
});
