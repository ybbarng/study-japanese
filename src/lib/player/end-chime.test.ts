import { describe, expect, it } from "vitest";
import { CHIME_SEC, endChimeWav } from "./end-chime";

describe("강 끝 알림음", () => {
  const view = new DataView(endChimeWav().buffer);
  const samples = Array.from({ length: (view.byteLength - 44) / 2 }, (_, i) =>
    view.getInt16(44 + i * 2, true),
  );
  const loudest = (from: number, to: number) =>
    Math.max(...samples.slice(from, to).map(Math.abs));

  it("적어 둔 길이만큼 이어지는 16bit 소리다", () => {
    expect(view.getUint16(34, true)).toBe(16);
    expect(samples.length / view.getUint32(24, true)).toBeCloseTo(CHIME_SEC, 2);
  });

  it("소리가 나되 말소리를 덮을 만큼 크지 않다", () => {
    expect(loudest(0, samples.length)).toBeGreaterThan(3000);
    expect(loudest(0, samples.length)).toBeLessThan(32_767 / 2);
  });

  it("뚝 끊기지 않게 조용히 시작해 조용히 끝난다", () => {
    expect(loudest(0, 5)).toBeLessThan(300);
    expect(loudest(samples.length - 100, samples.length)).toBeLessThan(50);
  });
});
