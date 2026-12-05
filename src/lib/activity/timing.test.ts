import { describe, expect, it } from "vitest";
import { areaOfPath, createAnswerClock, createDwell } from "./timing";

const T = 1_800_000_000_000;

describe("문제 답의 걸린 시간", () => {
  it("화면에 들어온 때부터 첫 답, 그 답부터 다음 답까지를 잰다", () => {
    const clock = createAnswerClock();
    clock.mark(T);
    expect(clock.take(T + 3200)).toBe(3200);
    expect(clock.take(T + 4700)).toBe(1500);
  });

  it("기준 없이 받은 첫 답과 1분 넘게 걸린 답은 걸린 시간을 비운다", () => {
    const clock = createAnswerClock();
    expect(clock.take(T)).toBeNull();
    expect(clock.take(T + 60_001)).toBeNull();
    // 늦은 답 뒤에도 그 답을 기준으로 다시 잰다
    expect(clock.take(T + 62_001)).toBe(2000);
  });
});

describe("보이는 동안만 재는 머문 시간", () => {
  it("숨길 때 이어 보인 구간 하나를 돌려주고, 숨긴 동안은 세지 않는다", () => {
    const d = createDwell(T, true);
    expect(d.hide(T + 10_000)).toEqual({ at: T, ms: 10_000 });
    d.show(T + 600_000);
    expect(d.hide(T + 605_000)).toEqual({ at: T + 600_000, ms: 5000 });
  });

  it("대상이 바뀌면 앞 구간을 끝내고 같은 시각에 새 구간을 시작한다", () => {
    const d = createDwell(T, true);
    expect(d.restart(T + 4000)).toEqual({ at: T, ms: 4000 });
    expect(d.hide(T + 9000)).toEqual({ at: T + 4000, ms: 5000 });
  });

  it("숨겨진 채 대상이 바뀌면 구간이 없고, 다시 보일 때 시작한다", () => {
    const d = createDwell(T, false);
    expect(d.restart(T + 1000)).toBeNull();
    expect(d.hide(T + 5000)).toBeNull();
    d.show(T + 6000);
    expect(d.hide(T + 9000)).toEqual({ at: T + 6000, ms: 3000 });
  });

  it("2초보다 짧게 보인 구간은 남기지 않는다", () => {
    const d = createDwell(T, true);
    expect(d.hide(T + 1999)).toBeNull();
  });
});

describe("주소의 공부 영역", () => {
  it.each([
    ["/kana/lesson/d03", "kana"],
    ["/ilmuta/12", "ilmuta"],
    ["/ilmunta/drill", "ilmunta"],
    ["/songs/abc/sync", "song"],
    ["/", null],
    ["/stats", null],
    ["/kanaxyz", null],
  ])("%s → %s", (path, area) => {
    expect(areaOfPath(path)).toBe(area);
  });
});
