import { describe, expect, it } from "vitest";
import { asidesAt, asidesOf } from "./lecture-asides";

describe("asidesAt", () => {
  it("45강 강의 409초에는 부록 숫자 화면으로 가는 길이 뜬다", () => {
    expect(asidesAt("ilmuta", "L45", 409).map((a) => a.href)).toEqual([
      "/ilmuta/appendix/a03-4?from=45&t=416",
    ]);
  });

  it("51강 340초·52강 240초에는 그 강의 あげる·くれる 정리로 가는 길이 뜬다", () => {
    expect(asidesAt("ilmuta", "L51", 340).map((a) => a.href)).toEqual([
      "/ilmuta/51#give-receive",
    ]);
    expect(asidesAt("ilmuta", "L52", 240).map((a) => a.href)).toEqual([
      "/ilmuta/52#give-receive",
    ]);
  });

  it("구간 밖, 다른 강, 예문, 다른 책, 재생 전에는 아무것도 뜨지 않는다", () => {
    expect(asidesAt("ilmuta", "L45", 100)).toEqual([]);
    expect(asidesAt("ilmuta", "L44", 409)).toEqual([]);
    expect(asidesAt("ilmuta", "45-3", 409)).toEqual([]);
    expect(asidesAt("ilmunta", "L45", 409)).toEqual([]);
    expect(asidesAt("ilmuta", "L45", null)).toEqual([]);
  });
});

describe("asidesOf", () => {
  it("길이 있는 강만 돌려준다", () => {
    expect(asidesOf(45)).toHaveLength(1);
    expect(asidesOf(1)).toEqual([]);
  });
});
