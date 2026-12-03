import { describe, expect, it } from "vitest";
import { checkAppendix } from "./check";
import type { Appendix, AppendixLine } from "./schema";

// 모양만 같은 가짜 부록(교재 글이 아니다)
function book(lines: AppendixLine[], durationSec = 60): Appendix {
  return {
    book: "ilmuta-appendix",
    items: [
      {
        id: "A09-1",
        file: "3. 특별 부록/A09-1.mp3",
        durationSec,
        title: "시험",
        lines,
      },
    ],
  };
}

describe("checkAppendix", () => {
  it("규칙대로 읽은 수 줄은 문제가 없다", () => {
    const lines = [
      {
        start: 1,
        end: 2,
        ja: "三百",
        reading: "さんびゃく",
        ko: "300",
        n: 300,
      },
      {
        start: 3,
        end: 4,
        ja: "八千",
        reading: "はっせん",
        ko: "8000",
        n: 8000,
      },
    ];
    expect(checkAppendix(book(lines))).toEqual([]);
  });

  it("소리 바뀜을 놓친 수 줄을 줄 번호와 규칙 읽기로 알린다", () => {
    const lines = [
      {
        start: 1,
        end: 2,
        ja: "六百",
        reading: "ろくひゃく",
        ko: "600",
        n: 600,
      },
    ];
    expect(checkAppendix(book(lines))).toEqual([
      {
        item: "A09-1",
        line: 1,
        message: "600의 읽기가 규칙(ろっぴゃく)과 다르다",
      },
    ]);
  });

  it("시·날짜 줄은 그 규칙으로 대조한다", () => {
    const lines: AppendixLine[] = [
      {
        start: 1,
        end: 2,
        ja: "4時",
        reading: "よんじ",
        ko: "4시",
        n: 4,
        rule: "hour",
      },
      {
        start: 3,
        end: 4,
        ja: "2日",
        reading: "ふつか",
        ko: "2일",
        n: 2,
        rule: "day",
      },
    ];
    expect(checkAppendix(book(lines))).toEqual([
      { item: "A09-1", line: 1, message: "4의 읽기가 규칙(よじ)과 다르다" },
    ]);
  });

  it("뜻 없는 줄, 차례가 뒤집힌 줄, 길이를 넘는 줄, 겹친 표 칸을 알린다", () => {
    const cell = { table: "t", row: "r", col: "c" };
    const lines = [
      { start: 5, end: 6, ja: "あ", ko: "아", cell },
      { start: 2, end: 3, ja: "い", cell },
      { start: 50, end: 70, ja: "う", ko: "우" },
    ];
    expect(
      checkAppendix(book(lines)).map((p) => `${p.line} ${p.message}`),
    ).toEqual([
      "2 앞 줄보다 먼저 시작한다",
      "2 뜻(또는 한글 소리)이 없다",
      "2 표 칸이 겹친다: t/r/c",
      "3 오디오 길이를 넘는다",
    ]);
  });

  it("머리 줄은 뜻이 없어도 된다", () => {
    const lines = [{ start: 0, end: 1, ja: "1. 묶음 머리", heading: true }];
    expect(checkAppendix(book(lines))).toEqual([]);
  });
});
