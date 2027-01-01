import { describe, expect, it } from "vitest";
import { recoverAt } from "./broken-spot";

describe("recoverAt", () => {
  it("통신이 끊겨 멈췄으면 듣던 자리부터 잇는다", () => {
    expect(recoverAt({ error: { code: 2 }, currentTime: 0 }, 41.2)).toBe(41.2);
  });

  it("옮겨 간 자리를 풀지 못하면 옮기기 전이 아니라 가려던 자리 바로 뒤에서 연다", () => {
    expect(
      recoverAt({ error: { code: 3 }, currentTime: 114.5 }, 20),
    ).toBeCloseTo(114.6);
  });
});
