import { describe, expect, it } from "vitest";
import type { ActivityEvent } from "@/lib/activity/schema";
import {
  answerTotals,
  answerWeeks,
  ilmutaQuizGroup,
  tallyCards,
  weakSpots,
  weakSpotsOf,
} from "./answers";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
let n = 0;

function answer(
  iso: string,
  item: string,
  ok: boolean,
  ms: number | null = 2000,
  area: ActivityEvent["area"] = "kana",
): ActivityEvent {
  n += 1;
  return {
    clientId: `answer-${n}`,
    at: kst(iso),
    kind: "answer",
    area,
    item,
    ms,
    ok,
    data: null,
  };
}

const NOW = kst("2027-01-13T21:00");

describe("주별 정답률·응답 속도", () => {
  it("주마다 맞힌 비율과 걸린 시간 가운뎃값(초)을 낸다", () => {
    const weeks = answerWeeks(
      [
        answer("2027-01-05T08:00", "hira:a", true, 1000),
        answer("2027-01-05T08:01", "hira:i", false, 3000),
        answer("2027-01-06T08:00", "hira:u", true, 2000),
        answer("2027-01-06T08:00", "hira:e", true, null), // 잰 시간 없음
        answer("2027-01-12T08:00", "hira:a", true, 1500),
      ],
      "kana",
      NOW,
      3,
    );
    expect(weeks).toEqual([
      {
        week: "2026-12-28",
        answers: 0,
        correct: 0,
        percent: null,
        medianSec: null,
      },
      { week: "2027-01-04", answers: 4, correct: 3, percent: 75, medianSec: 2 },
      {
        week: "2027-01-11",
        answers: 1,
        correct: 1,
        percent: 100,
        medianSec: 1.5,
      },
    ]);
  });

  it("다른 영역의 답과 답이 아닌 줄은 세지 않는다", () => {
    const other = answer(
      "2027-01-12T08:00",
      "L1:w:meaning:01-1#0",
      false,
      900,
      "ilmuta",
    );
    expect(answerTotals([other], "kana")).toEqual({
      answers: 0,
      correct: 0,
      percent: null,
    });
    expect(answerTotals([other], "ilmuta")).toEqual({
      answers: 1,
      correct: 0,
      percent: 0,
    });
  });
});

describe("약점 묶음", () => {
  const events = [
    // 단어·듣기: 3번 중 1번
    answer("2027-01-12T08:00", "L1:w:listen:01-1#0", false, 1, "ilmuta"),
    answer("2027-01-12T08:00", "L2:w:listen:02-1#1", false, 1, "ilmuta"),
    answer("2027-01-12T08:00", "L2:w:listen:02-1#2", true, 1, "ilmuta"),
    // 문형·빈칸: 3번 중 3번
    answer("2027-01-12T08:00", "L1:p:blank:01-2#0", true, 1, "ilmuta"),
    answer("2027-01-12T08:00", "L1:p:blank:01-2#1", true, 1, "ilmuta"),
    answer("2027-01-12T08:00", "L1:p:blank:01-2#2", true, 1, "ilmuta"),
    // 회화: 2번뿐이라 뺀다
    answer("2027-01-12T08:00", "L1:c:say:a#0", false, 1, "ilmuta"),
    answer("2027-01-12T08:00", "L1:c:say:a#1", false, 1, "ilmuta"),
  ];

  it("정답률 낮은 묶음부터, 답이 3번 안 되는 묶음은 뺀다", () => {
    expect(
      weakSpots(events, "ilmuta", ilmutaQuizGroup).map((s) => [
        s.label,
        s.percent,
        s.answers,
      ]),
    ).toEqual([
      ["단어 · 듣고 고르기", 33, 3],
      ["문형 · 빈칸 채우기", 100, 3],
    ]);
  });

  it("일무따 문제 열쇠를 구역·문제 종류로 묶고, 모르는 열쇠는 세지 않는다", () => {
    expect(ilmutaQuizGroup("L12:c:listen:script#3")).toEqual({
      key: "c:listen",
      label: "회화 · 듣고 고르기",
    });
    expect(ilmutaQuizGroup("kana-read")?.label).toBe("가나로 읽기");
    expect(ilmutaQuizGroup("ilmunta5:p:x")).toBeNull();
  });

  it("드릴 기술 카드(본 횟수·틀린 횟수)도 같은 규칙으로 약한 기술을 고른다", () => {
    const tallies = tallyCards({
      "verb:te:godan": { reps: 10, lapses: 6 },
      "verb:masu:ichidan": { reps: 8, lapses: 1 },
      "adj:past:i": { reps: 2, lapses: 2 }, // 2번뿐이라 뺀다
    });
    expect(
      weakSpotsOf(tallies, (item) => ({ key: item, label: item })).map((s) => [
        s.key,
        s.percent,
      ]),
    ).toEqual([
      ["verb:te:godan", 40],
      ["verb:masu:ichidan", 88],
    ]);
  });
});
