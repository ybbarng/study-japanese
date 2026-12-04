import { describe, expect, it } from "vitest";
import { LESSONS, learnedThrough } from "@/lib/kana/lessons";
import { nextBridge, withBridges } from "./bridges";

describe("withBridges", () => {
  it("다리는 열리는 레슨 바로 뒤에 놓인다", () => {
    const ids = withBridges(LESSONS).map((e) =>
      e.kind === "lesson" ? e.lesson.id : e.bridge.id,
    );
    expect(ids.slice(ids.indexOf("d10"), ids.indexOf("d10") + 3)).toEqual([
      "d10",
      "read-h",
      "d11",
    ]);
    expect(ids.slice(ids.indexOf("d20"), ids.indexOf("d20") + 3)).toEqual([
      "d20",
      "read-k",
      "d21",
    ]);
  });

  it("히라가나 첫 읽기는 히라가나 기본 46자를 다 배운 날 뒤, 가타카나 읽기는 가타카나 기본을 다 배운 날 뒤에 열린다", () => {
    expect(learnedThrough("d10").cards.size).toBe(46);
    expect(learnedThrough("d09").cards.has("hira:n")).toBe(false);
    expect(learnedThrough("d20").cards.has("kata:n")).toBe(true);
    expect(learnedThrough("d19").cards.has("kata:n")).toBe(false);
  });
});

describe("nextBridge", () => {
  const upto = (n: number) => new Set(LESSONS.slice(0, n).map((l) => l.id));

  it("히라가나 기본(d10)을 마치기 전에는 열린 다리가 없다", () => {
    expect(nextBridge(upto(9))).toBeNull();
  });

  it("d10을 마치면 히라가나 첫 읽기가 열린다", () => {
    expect(nextBridge(upto(10))?.id).toBe("read-h");
  });

  it("히라가나 첫 읽기를 마쳤고 d20 전이면 열린 다리가 없다", () => {
    expect(nextBridge(new Set([...upto(19), "read-h"]))).toBeNull();
  });

  it("d20을 마치면 가타카나 읽기가 열린다", () => {
    expect(nextBridge(new Set([...upto(20), "read-h"]))?.id).toBe("read-k");
  });
});
