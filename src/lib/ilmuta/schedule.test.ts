import { describe, expect, it } from "vitest";
import {
  ilmutaDoneAt,
  ilmutaPace,
  ilmutaPlannedMs,
  ilmutaUnitPace,
} from "./schedule";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

/** 0~60강 줄. done에 적은 강만 그 시각에 끝낸 것으로 */
function rows(done: Record<number, string> = {}) {
  return Array.from({ length: 61 }, (_, no) => ({
    no,
    lectureDoneAt: done[no] ? kst(done[no]) : null,
  }));
}

describe("일무따 기대 일정", () => {
  it("3강은 1월 5일이고 계획 밖 번호는 날짜가 없다", () => {
    expect(ilmutaPlannedMs(3)).toBe(kst("2027-01-05T00:00"));
    expect(ilmutaPlannedMs(61)).toBeNull();
  });

  it("12월에 끝낸 3강은 빠름, 1월 20일에 안 끝낸 1강은 지연", () => {
    expect(
      ilmutaUnitPace(3, kst("2026-12-20T10:00"), kst("2026-12-21T09:00")),
    ).toEqual({
      kind: "early",
      days: 16,
    });
    expect(ilmutaUnitPace(1, null, kst("2027-01-20T09:00"))).toEqual({
      kind: "late",
      days: 19,
    });
  });
});

describe("ilmutaDoneAt: 들은 기록에서 계획의 강마다 끝낸 시각", () => {
  it("0~60강 61줄을 내고, 강의를 끝까지 들은 강만 처음 끝까지 들은 시각을 단다", () => {
    const out = ilmutaDoneAt({
      L05: { plays: 2, completedPlays: 1, firstCompletedAt: 5000 },
      L06: { plays: 1, completedPlays: 0, firstCompletedAt: null },
      "05-1": { plays: 1, completedPlays: 1, firstCompletedAt: 7000 },
    });
    expect(out).toHaveLength(61);
    expect(out.filter((r) => r.lectureDoneAt !== null)).toEqual([
      { no: 5, lectureDoneAt: 5000 },
    ]);
  });
});

describe("ilmutaPace: 지도·첫 화면 요약", () => {
  it("시작 전에 끝낸 강이 없으면 1월 1일 시작과 달별 범위만 보인다", () => {
    const v = ilmutaPace(rows(), kst("2026-12-04T12:00"));
    expect(v.headline).toBe("1월 1일 시작");
    expect(v.lines).toEqual([
      "1월 0~18강 · 2월 19~38강 · 3월 39~60강을 그달에 고르게",
      "다음 0강 1/1 (금)",
    ]);
  });

  it("시작 전에 3강을 끝냈으면 1강 앞섬", () => {
    const v = ilmutaPace(
      rows({ 3: "2026-12-20T10:00" }),
      kst("2026-12-21T09:00"),
    );
    expect(v.headline).toBe("일정보다 1강 앞섬");
  });

  it("1월 20일에 3강만 끝냈으면 늦음, 오늘 할 강·밀린 강·이번 달 남은 강을 적는다", () => {
    const v = ilmutaPace(
      rows({ 3: "2026-12-20T10:00" }),
      kst("2027-01-20T09:00"),
    );
    expect(v.headline).toBe("일정보다 11강 늦음");
    expect(v.lines).toEqual([
      "오늘 할 강 12강",
      "밀린 강 0·1·2·4·5…강",
      "1월 범위 0~18강 · 남은 18강",
    ]);
    expect(v.months.map((m) => m.done)).toEqual([1, 0, 0]);
  });

  it("끝낸 시각이 넣은 지금보다 뒤면 세지 않는다", () => {
    const v = ilmutaPace(
      rows({ 3: "2027-01-10T10:00" }),
      kst("2027-01-02T09:00"),
    );
    expect(v.months[0].done).toBe(0);
  });
});
