import { describe, expect, it } from "vitest";
import { doneTimes, ilmuntaRecords, ilmutaRecords } from "./records";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

describe("ilmutaRecords", () => {
  it("강의를 끝까지 들은 강만 끝낸 시각이 있고, 0강은 넣지 않는다", () => {
    const r = ilmutaRecords({
      L00: { plays: 1, completedPlays: 1, firstCompletedAt: 1 },
      L01: {
        plays: 3,
        completedPlays: 1,
        firstCompletedAt: kst("2027-01-02T10:00"),
      },
      L02: { plays: 2, completedPlays: 0, firstCompletedAt: null },
    });
    expect([r.has(0), r.size]).toEqual([false, 60]);
    expect(r.get(1)).toEqual({ doneAt: kst("2027-01-02T10:00"), plays: 3 });
    expect(r.get(2)).toEqual({ doneAt: null, plays: 2 });
  });
});

describe("ilmuntaRecords", () => {
  const lesson = {
    no: 7,
    lectures: [
      { file: "강의 mp3/L07-01.MP3" },
      { file: "강의 mp3/L07-02.MP3" },
    ],
  };

  it("트랙을 모두 끝까지 들어야 끝냄이고, 끝낸 시각은 마지막 트랙을 처음 끝낸 때", () => {
    const r = ilmuntaRecords([lesson], {
      "L07-01": {
        plays: 2,
        completedPlays: 1,
        firstCompletedAt: kst("2027-04-10T08:00"),
      },
      "L07-02": {
        plays: 1,
        completedPlays: 1,
        firstCompletedAt: kst("2027-04-11T08:00"),
      },
    });
    expect(r.get(7)).toEqual({ doneAt: kst("2027-04-11T08:00"), plays: 3 });
  });

  it("트랙 하나라도 끝까지 안 들었으면 아직", () => {
    const r = ilmuntaRecords([lesson], {
      "L07-01": { plays: 1, completedPlays: 1, firstCompletedAt: 5 },
      "L07-02": { plays: 1, completedPlays: 0, firstCompletedAt: null },
    });
    expect(r.get(7)).toEqual({ doneAt: null, plays: 2 });
  });

  it("강의 트랙이 없는 과는 끝냄으로 치지 않는다", () => {
    const r = ilmuntaRecords([{ no: 9, lectures: [] }], {});
    expect(r.get(9)).toEqual({ doneAt: null, plays: 0 });
  });
});

describe("doneTimes", () => {
  it("끝낸 것만 번호와 시각으로 남긴다", () => {
    const m = doneTimes(
      new Map([
        [1, { doneAt: 100, plays: 1 }],
        [2, { doneAt: null, plays: 4 }],
      ]),
    );
    expect([...m]).toEqual([[1, 100]]);
  });
});
