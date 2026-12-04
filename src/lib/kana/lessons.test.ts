import { describe, expect, it } from "vitest";
import { orderViolations, unit, unitLoad } from "./course";
import { ALL_CARD_IDS, getSound } from "./data";
import {
  COURSE_ORDER,
  LESSONS,
  learnedThrough,
  lessonCards,
  nextLesson,
} from "./lessons";
import { isReadableWith, requirementsOf } from "./text";

const fresh = LESSONS.filter((l) => l.kind === "new");

describe("가나 과정 짜임", () => {
  it("레슨 id는 d01부터 날 차례대로 매겨지고 겹치지 않는다", () => {
    expect(LESSONS.map((l) => l.id)).toEqual(
      LESSONS.map((_, i) => `d${String(i + 1).padStart(2, "0")}`),
    );
  });

  it("1월 안에 끝난다(일무따 1월분과 같은 달)", () => {
    expect(LESSONS.length).toBeLessThanOrEqual(31);
    expect(LESSONS.at(-1)).toMatchObject({ kind: "check", final: true });
  });

  it("7일을 넘기지 않고 새 글자 없는 점검일이 온다", () => {
    let since = 0;
    for (const l of LESSONS) {
      since = l.kind === "check" ? 0 : since + 1;
      expect(since, l.id).toBeLessThan(7);
    }
  });

  it("모든 카드를 정확히 한 날에 배운다", () => {
    const taught = LESSONS.flatMap(lessonCards);
    expect(new Set(taught).size).toBe(taught.length);
    expect([...taught].sort()).toEqual([...ALL_CARD_IDS].sort());
  });

  it("점검일에는 새 글자가 없고, 새 글자 날에는 있다", () => {
    for (const l of LESSONS)
      expect(l.sounds.length > 0, l.id).toBe(l.kind === "new");
  });

  it("하루 짐이 기본 글자 여덟 자 남짓을 넘지 않는다(탁음·요음은 가볍게 센다)", () => {
    for (const l of fresh) {
      const load = l.units.reduce((n, u) => n + unitLoad(unit(u)), 0);
      expect(load, l.id).toBeLessThanOrEqual(8.5);
    }
  });

  it("탁음은 바탕 행 뒤, 요음은 바탕 글자 뒤에 배운다", () => {
    expect(orderViolations(COURSE_ORDER)).toEqual([]);
  });

  it("레슨의 소리는 그 글자 종류에 글자가 있다", () => {
    for (const l of LESSONS)
      for (const s of l.sounds) expect(getSound(s)[l.script]).toBeTruthy();
  });

  it("히라가나 날이 모두 가타카나 날보다 앞선다(1월 강의 낱말은 거의 히라가나)", () => {
    const scripts = fresh.map((l) => (l.script === "hira" ? "h" : "k"));
    expect(scripts.join("")).toMatch(/^h+k+$/);
  });

  it("날마다 듣는 일무따 강은 0강에서 18강까지 늘어 간다", () => {
    const lectures = LESSONS.map((l) => l.lecture);
    expect(lectures[0]).toBe(0);
    expect(lectures).toEqual([...lectures].sort((a, b) => a - b));
    expect(Math.max(...lectures)).toBeLessThanOrEqual(18);
  });
});

describe("레슨 낱말", () => {
  it("새 글자 날마다 낱말이 다섯 개 이상 있고 낱말끼리 겹치지 않는다", () => {
    for (const l of fresh) {
      expect(l.words.length, l.id).toBeGreaterThanOrEqual(5);
      const kana = l.words.map((w) => w.kana);
      expect(new Set(kana).size, l.id).toBe(kana.length);
    }
  });

  it("낱말은 그날까지 배운 글자·표시만으로 되어 있다", () => {
    const unreadable: string[] = [];
    for (const l of LESSONS) {
      const { cards, marks } = learnedThrough(l.id);
      for (const w of l.words) {
        if (!isReadableWith(w.kana, cards, marks[l.script]))
          unreadable.push(`${l.id} ${w.kana}`);
      }
    }
    expect(unreadable).toEqual([]);
  });

  it("새 글자 날마다 그날 배운 글자가 낱말에 하나 이상 나온다", () => {
    for (const l of fresh) {
      const mine = new Set(lessonCards(l));
      const used = l.words.flatMap((w) => requirementsOf(w.kana).cards);
      expect(
        used.some((c) => mine.has(c)),
        l.id,
      ).toBe(true);
    }
  });

  it("다음 레슨은 끝내지 않은 것 중 첫 번째이고, 다 끝내면 없다", () => {
    expect(nextLesson(new Set())?.id).toBe("d01");
    expect(nextLesson(new Set(["d01", "d02"]))?.id).toBe("d03");
    expect(nextLesson(new Set(LESSONS.map((l) => l.id)))).toBeNull();
  });
});
