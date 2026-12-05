import { describe, expect, it } from "vitest";
import type { ActivityEvent } from "@/lib/activity/schema";
import { stepTotals } from "./steps";

function step(
  item: string,
  ms: number | null,
  area: ActivityEvent["area"] = "ilmuta",
): ActivityEvent {
  return {
    clientId: `step-${item}-${ms}`,
    at: Date.UTC(2027, 0, 5),
    kind: "step",
    area,
    item,
    ms,
    ok: null,
    data: null,
  };
}

describe("단계에 머문 시간", () => {
  it("단계 이름마다 더하고 본 강 수를 센다(오래 머문 단계부터)", () => {
    expect(
      stepTotals(
        [
          step("L1:words", 60_000),
          step("L1:words", 30_000),
          step("L2:words", 30_000),
          step("L2:patterns", 200_000),
          step("d03:quiz", 99_000, "kana"),
        ],
        "ilmuta",
      ),
    ).toEqual([
      { step: "patterns", ms: 200_000, units: 1 },
      { step: "words", ms: 120_000, units: 2 },
    ]);
  });

  it("머문 시간이 없는 줄과 단계 없는 열쇠는 버린다", () => {
    expect(
      stepTotals([step("L1:words", null), step("nolabel", 5000)], "ilmuta"),
    ).toEqual([]);
  });
});
