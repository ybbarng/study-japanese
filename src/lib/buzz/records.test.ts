import { describe, expect, it } from "vitest";
import { doneTimes, ilmuntaRecords, ilmutaRecords } from "./records";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

describe("ilmutaRecords", () => {
  it("강의를 끝까지 들은 강만 끝낸 시각이 있고, 0강은 넣지 않는다", () => {
    const r = ilmutaRecords({
      L00: { plays: 1, completedPlays: 1, firstCompletedAt: 1 },
      L01: {
        plays: 3,
        completedPlays: 2,
        firstCompletedAt: kst("2027-01-02T10:00"),
      },
      L02: { plays: 2, completedPlays: 0, firstCompletedAt: null },
    });
    expect([r.has(0), r.size]).toEqual([false, 60]);
    expect(r.get(1)?.doneAt).toBe(kst("2027-01-02T10:00"));
    expect(r.get(2)?.doneAt).toBeNull();
  });

  it("들은 횟수는 회차 수가 아니라 끝까지 들은 횟수다(강 화면 재생 기록 칸과 같은 숫자)", () => {
    const r = ilmutaRecords({
      L01: { plays: 3, completedPlays: 2, firstCompletedAt: 1 },
      L02: { plays: 2, completedPlays: 0, firstCompletedAt: null },
    });
    expect([r.get(1)?.listens, r.get(2)?.listens]).toEqual([2, 0]);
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
    // 들은 횟수는 트랙마다 끝까지 들은 횟수의 합(1 + 1)
    expect(r.get(7)).toEqual({ doneAt: kst("2027-04-11T08:00"), listens: 2 });
  });

  it("트랙 하나라도 끝까지 안 들었으면 아직", () => {
    const r = ilmuntaRecords([lesson], {
      "L07-01": { plays: 1, completedPlays: 1, firstCompletedAt: 5 },
      "L07-02": { plays: 1, completedPlays: 0, firstCompletedAt: null },
    });
    expect(r.get(7)).toEqual({ doneAt: null, listens: 1 });
  });

  it("강의 트랙이 없는 과는 끝냄으로 치지 않는다", () => {
    const r = ilmuntaRecords([{ no: 9, lectures: [] }], {});
    expect(r.get(9)).toEqual({ doneAt: null, listens: 0 });
  });
});

describe("doneTimes", () => {
  it("끝낸 것만 번호와 시각으로 남긴다", () => {
    const m = doneTimes(
      new Map([
        [1, { doneAt: 100, listens: 1 }],
        [2, { doneAt: null, listens: 4 }],
      ]),
    );
    expect([...m]).toEqual([[1, 100]]);
  });
});
