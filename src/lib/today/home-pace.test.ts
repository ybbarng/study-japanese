import { describe, expect, it } from "vitest";
import { LESSONS } from "@/lib/kana/lessons";
import { homePaceItems } from "./home-pace";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const allKana = (iso: string) =>
  Object.fromEntries(LESSONS.map((l) => [l.id, kst(iso)]));

describe("첫 화면 기대 일정 줄", () => {
  it("시작 전에 끝낸 것이 없으면 줄을 두지 않는다", () => {
    expect(
      homePaceItems({
        ilmutaDoneAt: [],
        kanaLessons: {},
        nowMs: kst("2026-12-20T09:00"),
      }),
    ).toEqual([]);
  });

  it("시작 전에 일무따 3강만 끝냈으면 일무따 줄만 앞섬으로", () => {
    const items = homePaceItems({
      ilmutaDoneAt: [[3, kst("2026-12-20T10:00")]],
      kanaLessons: {},
      nowMs: kst("2026-12-21T09:00"),
    });
    expect(items.map((i) => [i.label, i.headline, i.detail])).toEqual([
      ["일무따", "일정보다 1강 앞섬", "다음 0강 1/1 (금)"],
    ]);
  });

  it("2월 10일: 가나 다 끝냄(계획 기간 지남)은 빼고 일무따는 늦음과 오늘 할 강", () => {
    const items = homePaceItems({
      ilmutaDoneAt: [[3, kst("2027-01-05T10:00")]],
      kanaLessons: allKana("2027-01-10T09:00"),
      nowMs: kst("2027-02-10T09:00"),
    });
    // 어제까지 몫: 1월 0~18강 19개 + 2월 19~24강 6개 = 25, 끝낸 것 1
    expect(items.map((i) => [i.label, i.headline, i.detail])).toEqual([
      ["일무따", "일정보다 24강 늦음", "오늘 할 강 25강"],
    ]);
  });

  it("1월 3일 아침: 가나·일무따 둘 다 늦음이면 가나 먼저 두 줄", () => {
    const items = homePaceItems({
      ilmutaDoneAt: [],
      kanaLessons: {},
      nowMs: kst("2027-01-03T08:00"),
    });
    expect(items.map((i) => [i.label, i.headline])).toEqual([
      ["가나 레슨", "일정보다 2개 늦음"],
      ["일무따", "일정보다 2강 늦음"],
    ]);
  });

  it("교재가 없으면 일무따 줄은 없다", () => {
    const items = homePaceItems({
      ilmutaDoneAt: null,
      kanaLessons: {},
      nowMs: kst("2027-01-03T08:00"),
    });
    expect(items.map((i) => i.label)).toEqual(["가나 레슨"]);
  });
});
