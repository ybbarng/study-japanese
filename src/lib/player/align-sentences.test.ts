import { describe, expect, it } from "vitest";
import type { ContextCue } from "@/lib/context/cues";
import { alignSentences } from "./align-sentences";

// 교재 글이 아니라 모양만 같은 가짜 문장
function line(start: number, text: string, lang: "ja" | "ko" = "ja") {
  return { kind: "subtitle", start, end: start + 1, text, lang } as ContextCue;
}
const lines = (...texts: string[]) => texts.map((t, i) => line(i * 3, t));

const DRILL = [
  { ja: "山？", ko: "산이야?" },
  { ja: "かわ？", ko: "강이야?" },
  { ja: "うん、山。", ko: "응, 산이야." },
  { ja: "うん、かわ。", ko: "응, 강이야." },
  { ja: "ううん、うみじゃない。", ko: "아니, 바다가 아니야." },
];

describe("예문 줄을 화면 문장에 붙이기", () => {
  it("한 문장이 '대답'과 '낱말' 두 줄로 쪼개져도 그 낱말만 있는 앞 문장으로 되돌아가지 않는다", () => {
    const cues = lines(
      "山？",
      "かわ？",
      "うん、山。",
      "うん。",
      "かわ",
      "うん、かわ。",
    );
    // 대답만 있는 조각은 어느 쪽인지 알 수 없어 앞 문장에 머문다. 낱말 조각(かわ)이 1로 돌아가지 않는 것이 핵심
    expect(alignSentences(cues, DRILL)).toEqual([0, 1, 2, 2, 3, 3]);
  });

  it("대본을 처음부터 다시 읽으면 처음 문장으로 되돌아간다", () => {
    const once = [
      "山はたかい。",
      "かわはながい。",
      "そらはあおい。",
      "ゆきはしろい。",
      "はなはあかい。",
      "うみはひろい。",
    ];
    const script = once.map((ja) => ({ ja }));
    expect(alignSentences(lines(...once, ...once), script)).toEqual([
      0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5,
    ]);
  });

  it("글이 똑같은 문장이 둘이면 차례에 맞는 쪽에 붙인다", () => {
    const twice = [{ ja: "山。" }, { ja: "かわ。" }, { ja: "山。" }];
    expect(alignSentences(lines("山。", "かわ。", "山。"), twice)).toEqual([
      0, 1, 2,
    ]);
  });

  it("일본어를 놓친 문장은 뜻을 읽는 한국어 줄로 찾는다", () => {
    const cues = [
      line(0, "山？"),
      line(3, "강이야?", "ko"),
      line(6, "うん、山。"),
    ];
    expect(alignSentences(cues, DRILL)).toEqual([0, 1, 2]);
  });

  it("뜻에 붙은 괄호 설명은 읽지 않으므로 뜻이 같은 다음 문장으로 앞서가지 않는다", () => {
    const same = [
      { ja: "とりがいなかった。", ko: "없었어. [날짐승, 길짐승 등]" },
      { ja: "いしがなかった。", ko: "없었어. [돌]" },
    ];
    const cues = [
      line(0, "とりがいなかった。"),
      line(3, "없었어.", "ko"),
      line(6, "とりがいなかった。"),
      line(9, "いしがなかった。"),
    ];
    expect(alignSentences(cues, same)).toEqual([0, 0, 0, 1]);
  });

  it("어느 문장과도 닮지 않은 줄은 붙이지 않는다", () => {
    const cues = [line(0, "山？"), line(3, "잘 들어 보세요", "ko")];
    expect(alignSentences(cues, DRILL)).toEqual([0, -1]);
  });
});
