import { describe, expect, it } from "vitest";
import { groupByPart, idFromSlug, neighbors } from "./parts";
import type { AppendixItem } from "./schema";

// 모양만 같은 가짜 항목(교재 글이 아니다)
const item = (id: string): AppendixItem => ({
  id,
  file: `3. 특별 부록/${id}.mp3`,
  durationSec: 10,
  title: `항목 ${id}`,
  lines: [],
});

describe("groupByPart", () => {
  it("파일 이름의 묶음 번호로 나누고 번호를 숫자 차례로 늘어놓는다", () => {
    const parts = groupByPart([
      item("A04-1"),
      item("A03-10"),
      item("A03-2"),
      item("A01-1"),
    ]);
    expect(parts.map((p) => [p.no, p.title])).toEqual([
      [1, "가나표"],
      [3, "시간과 수에 관련된 말"],
      [4, "여러 가지 인사말"],
    ]);
    expect(parts[1].items.map((i) => i.id)).toEqual(["A03-2", "A03-10"]);
  });
});

describe("idFromSlug", () => {
  it("주소 조각을 항목 이름으로 바꾸고 다른 모양은 받지 않는다", () => {
    expect(idFromSlug("a03-4")).toBe("A03-4");
    expect(idFromSlug("..%2Fa03")).toBeNull();
    expect(idFromSlug("A03-4")).toBeNull();
  });
});

describe("neighbors", () => {
  it("묶음을 넘어 앞뒤 항목을 찾는다", () => {
    const items = [item("A01-2"), item("A03-1"), item("A01-1")];
    const n = neighbors(items, "A01-2");
    expect([n.prev?.id, n.next?.id]).toEqual(["A01-1", "A03-1"]);
    expect(neighbors(items, "A03-1").next).toBeNull();
  });
});
