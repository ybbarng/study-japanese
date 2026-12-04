import { describe, expect, it } from "vitest";
import { BRIDGES } from "@/lib/bridge/bridges";
import { afterStep, nextFlowStep, todayFlow } from "./daily";
import { LESSONS, lessonCards } from "./lessons";
import { DAY, newCard } from "./srs";
import {
  answer,
  emptyKanaData,
  type KanaData,
  markDone,
  recordCheck,
} from "./state";
import { weekKey } from "./weekly";

// 2027-02-03(수) 09:00 서울: 레슨을 다 끝낸 뒤 1분기
const T0 = Date.UTC(2027, 1, 3, 0, 0, 0);

/** 레슨을 `upto`개 끝내고(어제까지) 그 글자를 모두 배운 상태. 다리 읽기도 끝냈다 */
function afterLessons(upto = LESSONS.length): KanaData {
  const done = LESSONS.slice(0, upto);
  const cards = Object.fromEntries(
    done
      .flatMap(lessonCards)
      .map((id) => [
        id,
        { ...newCard(T0 - 20 * DAY), box: 4, due: T0 + 5 * DAY },
      ]),
  );
  const lessons = Object.fromEntries([
    ...done.map((l) => [l.id, T0 - 10 * DAY]),
    ...BRIDGES.map((b) => [b.id, T0 - 10 * DAY]),
  ]);
  return { ...emptyKanaData(), cards, lessons };
}

const ids = (d: KanaData, now = T0) => todayFlow(d, now).map((s) => s.id);

describe("todayFlow", () => {
  it("처음에는 첫 레슨 하나만 권한다", () => {
    expect(ids(emptyKanaData())).toEqual(["lesson"]);
  });

  it("레슨을 다 끝낸 뒤에는 주간 점검·복습·짝·듣고 쓰기·낱말·강의 낱말 읽기를 차례로 이끈다", () => {
    expect(ids(afterLessons())).toEqual([
      "check",
      "review",
      "pairs",
      "dictation",
      "words",
      "lecture",
    ]);
  });

  it("이번 주에 점검을 했으면 다른 날에는 점검을 빼고, 점검한 날에는 끝낸 것으로 보인다", () => {
    const d = recordCheck(
      afterLessons(),
      { total: 20, correct: 17, ms: 50_000, missed: [] },
      weekKey(T0),
      T0,
    );
    expect(todayFlow(d, T0)[0]).toMatchObject({ id: "check", done: true });
    expect(ids(d, T0 + DAY)[0]).toBe("review");
  });

  it("끝낸 단계는 done이 되고 다음 할 것은 그다음 단계다", () => {
    let d = afterLessons();
    d = recordCheck(
      d,
      { total: 20, correct: 20, ms: 40_000, missed: [] },
      weekKey(T0),
      T0,
    );
    d = markDone(d, "review", T0);
    expect(nextFlowStep(todayFlow(d, T0))?.id).toBe("pairs");
    expect(afterStep(d, T0, "pairs")?.id).toBe("dictation");
  });

  it("다 하면 다음 할 것이 없다", () => {
    let d = afterLessons();
    d = recordCheck(
      d,
      { total: 20, correct: 20, ms: 40_000, missed: [] },
      weekKey(T0),
      T0,
    );
    for (const s of ["review", "pairs", "dictation", "words", "lecture"])
      d = markDone(d, s, T0);
    expect(nextFlowStep(todayFlow(d, T0))).toBeNull();
  });

  it("레슨 기간에는 복습 → 레슨 뒤에 짝 연습과 듣고 쓰기를 날마다 하나씩 번갈아 낸다", () => {
    const d = afterLessons(4);
    const day1 = ids(d, T0);
    const day2 = ids(d, T0 + DAY);
    expect(day1.slice(0, 3)).toEqual(["check", "review", "lesson"]);
    const extra = (x: string[]) =>
      x.filter((s) => s === "pairs" || s === "dictation");
    expect(extra(day1)).toHaveLength(1);
    expect(extra(day2)).toHaveLength(1);
    expect(extra(day1)).not.toEqual(extra(day2));
    expect(day1).not.toContain("words");
  });

  it("레슨 기간이어도 실제로 헷갈린 짝이 있으면 그날 짝 연습을 넣는다", () => {
    let d = afterLessons(4);
    d = answer(d, "hira:sa", false, T0, "hira:chi");
    expect(ids(d, T0)).toContain("pairs");
    expect(ids(d, T0 + DAY)).toContain("pairs");
  });

  it("오늘 레슨을 끝냈으면 레슨 단계는 끝낸 것으로 보인다", () => {
    const d = {
      ...afterLessons(4),
      lessons: { ...afterLessons(4).lessons, d05: T0 },
    };
    expect(todayFlow(d, T0).find((s) => s.id === "lesson")).toMatchObject({
      done: true,
      href: "/kana/lesson/d05",
    });
  });
});
