import { describe, expect, it } from "vitest";
import {
  historyHeadline,
  historyTotals,
  listenedText,
  sessionResult,
  sessionWhen,
} from "./format";
import { listenHistory } from "./history";

const T0 = Date.UTC(2027, 0, 4, 23, 5); // 2027-01-05 (화) 08:05 KST

describe("재생 기록 글", () => {
  it("회차 시각은 서버 시간대와 상관없이 한국 날짜·요일·시각으로 쓴다", () => {
    expect(sessionWhen(T0)).toBe("1/5 (화) 08:05");
  });

  it("들은 시간은 1분 안쪽은 초, 1시간 안쪽은 분, 넘으면 시간과 분", () => {
    expect([
      listenedText(42),
      listenedText(754),
      listenedText(3600),
      listenedText(4500),
    ]).toEqual(["42초", "13분", "1시간", "1시간 15분"]);
  });

  it("주 숫자는 끝까지 들은 횟수다", () => {
    const h = listenHistory(
      [
        { startedAt: T0, listenedSec: 600, completed: true },
        { startedAt: T0 + 86_400_000, listenedSec: 200, completed: false },
      ],
      600,
    );
    expect(historyHeadline(h)).toBe("1번 들음");
  });

  it("듣다 멈춘 회차만 있으면 아직 끝까지 듣지 않았다고 쓴다", () => {
    const h = listenHistory(
      [{ startedAt: T0, listenedSec: 200, completed: false }],
      600,
    );
    expect(historyHeadline(h)).toBe("아직 끝까지 듣지 않음");
  });

  it("보조 줄에 누적 시간과 길이로 환산한 회분을 쓴다", () => {
    const h = listenHistory(
      [{ startedAt: T0, listenedSec: 900, completed: true }],
      600,
    );
    expect(historyTotals(h)).toBe("누적 15분 · 길이로 1.5회분");
  });

  it("반복 재생한 회차는 끝까지 n번으로 쓴다", () => {
    const [s] = listenHistory(
      [{ startedAt: T0, listenedSec: 1200, completed: true }],
      600,
    ).recent;
    expect(sessionResult(s)).toBe("끝까지 2번");
  });
});
