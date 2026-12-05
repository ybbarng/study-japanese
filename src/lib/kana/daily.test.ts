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

  it("레슨을 다 끝낸 뒤에는 주간 점검·복습·짝·듣고 쓰기·빠르게 쓰기·낱말·강의 낱말 읽기를 차례로 이끈다", () => {
    expect(ids(afterLessons())).toEqual([
      "check",
      "review",
      "pairs",
      "dictation",
      "drill",
      "words",
      "lecture",
    ]);
    expect(todayFlow(afterLessons(), T0)[4]).toMatchObject({
      id: "drill",
      href: "/kana/drill?flow=1",
    });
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
    for (const s of [
      "review",
      "pairs",
      "dictation",
      "drill",
      "words",
      "lecture",
    ])
      d = markDone(d, s, T0);
    expect(nextFlowStep(todayFlow(d, T0))).toBeNull();
  });

  it("과정 기간에는 그날 레슨 하나만 이끈다(섞어 복습·게임·낱말 읽기는 레슨 안에 있다)", () => {
    const d = afterLessons(4);
    expect(todayFlow(d, T0)).toMatchObject([
      { id: "lesson", href: "/kana/lesson/d05", done: false },
    ]);
  });

  it("과정 기간이어도 며칠 걸러 복습이 8자 넘게 쌓였으면 복습을 먼저 둔다", () => {
    let d = afterLessons(4);
    const wrong = [
      "hira:a",
      "hira:i",
      "hira:u",
      "hira:e",
      "hira:o",
      "hira:ka",
      "hira:ki",
      "hira:ku",
    ] as const;
    for (const id of wrong) d = answer(d, id, false, T0 - DAY);
    expect(ids(d)).toEqual(["review", "lesson"]);
  });

  it("점검일 레슨은 점검이라고 알린다", () => {
    const d = afterLessons(6);
    expect(todayFlow(d, T0)[0]).toMatchObject({
      href: "/kana/lesson/d07",
      sub: expect.stringContaining("점검"),
    });
  });

  it("히라가나 기본을 마친 날에는 레슨 뒤에 첫 읽기를 둔다", () => {
    const base = afterLessons(10);
    const lessons = Object.fromEntries(
      Object.entries(base.lessons).filter(([id]) => !id.startsWith("read-")),
    );
    expect(ids({ ...base, lessons })).toEqual(["lesson", "bridge"]);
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
