import { describe, expect, it } from "vitest";
import {
  migrateLessons,
  OLD_LESSON_IDS,
  oldLessonCards,
} from "./lesson-migrate";
import { LESSONS, lessonCards } from "./lessons";
import { emptyKanaData, parseKanaData } from "./state";

const T = (h: number) => Date.UTC(2027, 0, 1, h);

describe("migrateLessons", () => {
  it("옛 18레슨이 가르친 카드를 합치면 지금 과정의 카드와 같다(옮길 때 빠지는 글자가 없다)", () => {
    const old = OLD_LESSON_IDS.flatMap(oldLessonCards).sort();
    expect(old).toEqual(LESSONS.flatMap(lessonCards).sort());
  });

  it("옛 h1(あ·か행)만 끝냈으면 あ행·か행 날만 끝낸 것으로 옮긴다", () => {
    expect(migrateLessons({ h1: T(1) })).toEqual({ d01: T(1), d02: T(1) });
  });

  it("두 옛 레슨에 걸친 날(や·ら행)은 둘 다 끝냈을 때만, 늦게 끝낸 시각으로 옮긴다", () => {
    const four = { h1: T(1), h2: T(2), h3: T(3), h4: T(4) };
    const m4 = migrateLessons(four);
    expect(m4.d09).toBeUndefined();
    expect(m4.d08).toBe(T(4)); // ま행은 h4가 가르쳤다
    expect(migrateLessons({ ...four, h5: T(5) }).d09).toBe(T(5));
  });

  it("점검일은 바로 뒤 새 글자 날을 끝냈을 때만 끝낸 것으로 본다", () => {
    const m = migrateLessons({ h1: T(1), h2: T(2), h3: T(3) });
    expect(m.d06).toBe(T(3));
    expect(m.d07).toBeUndefined();
    const m2 = migrateLessons({ h1: T(1), h2: T(2), h3: T(3), h4: T(4) });
    expect(m2.d07).toBe(T(4));
  });

  it("옛 레슨을 모두 끝냈어도 최종 점검은 옮기지 않는다(직접 해 보게)", () => {
    const all = Object.fromEntries(OLD_LESSON_IDS.map((id) => [id, T(1)]));
    const m = migrateLessons(all);
    const last = LESSONS.at(-1)?.id as string;
    expect(m[last]).toBeUndefined();
    expect(Object.keys(m)).toHaveLength(LESSONS.length - 1);
  });

  it("다리 읽기 같은 레슨 밖 기록은 그대로 두고, 이미 옮긴 기록은 바꾸지 않는다", () => {
    const m = migrateLessons({ h1: T(1), "read-h": T(9) });
    expect(m["read-h"]).toBe(T(9));
    expect(migrateLessons(m)).toBe(m);
  });

  it("서버·백업에서 옛 기록을 들여오면 새 id로 옮겨 읽는다", () => {
    const json = JSON.stringify({
      ...emptyKanaData(T(1)),
      lessons: { h1: T(1), h2: T(2) },
    });
    expect(parseKanaData(json).lessons).toEqual({
      d01: T(1),
      d02: T(1),
      d03: T(2),
      d04: T(2),
    });
  });
});
