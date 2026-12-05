import { describe, expect, it } from "vitest";
import { heatLevel, heatmapWeeks, streaks, weeklyStacks } from "./calendar";
import { type CategoryMs, emptyCategoryMs } from "./time";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const MIN = 60_000;

function days(entries: Record<string, Partial<CategoryMs>>) {
  return new Map(
    Object.entries(entries).map(([d, c]) => [
      d,
      { ...emptyCategoryMs(), ...c },
    ]),
  );
}

// 2027-01-13 수요일 저녁
const NOW = kst("2027-01-13T21:00");

describe("이어서 공부한 날", () => {
  it("오늘까지 이어진 날을 세고, 1분 안 된 날은 끊긴 것으로 본다", () => {
    const s = streaks(
      days({
        "2027-01-09": { listen: 30 * MIN },
        "2027-01-10": { kana: 30 * 1000 }, // 30초: 공부한 날 아님
        "2027-01-11": { listen: 5 * MIN },
        "2027-01-12": { kana: 5 * MIN },
        "2027-01-13": { ilmuta: 2 * MIN },
      }),
      NOW,
    );
    expect(s).toEqual({ current: 3, longest: 3, days: 4 });
  });

  it("오늘 아직 안 했으면 어제까지 이어진 날을 센다", () => {
    const s = streaks(
      days({
        "2027-01-11": { listen: 5 * MIN },
        "2027-01-12": { listen: 5 * MIN },
      }),
      NOW,
    );
    expect(s.current).toBe(2);
  });

  it("어제도 안 했으면 0이고, 가장 길게 이은 날은 따로 남는다", () => {
    const s = streaks(
      days({
        "2027-01-02": { listen: 5 * MIN },
        "2027-01-03": { listen: 5 * MIN },
        "2027-01-04": { listen: 5 * MIN },
        "2027-01-11": { listen: 5 * MIN },
      }),
      NOW,
    );
    expect(s).toEqual({ current: 0, longest: 3, days: 4 });
  });

  it("기록이 없으면 모두 0", () => {
    expect(streaks(new Map(), NOW)).toEqual({
      current: 0,
      longest: 0,
      days: 0,
    });
  });
});

describe("공부한 날 달력", () => {
  it("칸 색은 1분·10분·30분·60분에서 한 단계씩 진해진다", () => {
    expect(
      [0, 59_999, MIN, 10 * MIN, 30 * MIN, 60 * MIN].map(heatLevel),
    ).toEqual([0, 0, 1, 2, 3, 4]);
  });

  it("마지막 주는 오늘이 든 주(월~일)이고, 오늘 뒤 날은 비워 둔다", () => {
    const grid = heatmapWeeks(
      days({ "2027-01-13": { listen: 45 * MIN } }),
      NOW,
      3,
    );
    expect(grid).toHaveLength(3);
    expect(grid[0][0].day).toBe("2026-12-28");
    const last = grid[2];
    expect(last.map((c) => c.day)).toEqual([
      "2027-01-11",
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
      "2027-01-17",
    ]);
    expect(last[2]).toEqual({
      day: "2027-01-13",
      ms: 45 * MIN,
      level: 3,
      future: false,
    });
    expect(last[3].future).toBe(true);
  });
});

describe("주별 시간", () => {
  it("갈래별로 주마다 더하고, 기록 없는 주도 0으로 칸을 둔다", () => {
    const stacks = weeklyStacks(
      days({
        "2027-01-04": { listen: 10 * MIN, kana: 5 * MIN },
        "2027-01-10": { listen: 20 * MIN },
        "2027-01-13": { ilmuta: 7 * MIN },
        "2026-11-02": { listen: 99 * MIN }, // 범위 밖
      }),
      NOW,
      3,
    );
    expect(stacks.map((s) => [s.week, s.total])).toEqual([
      ["2026-12-28", 0],
      ["2027-01-04", 35 * MIN],
      ["2027-01-11", 7 * MIN],
    ]);
    expect(stacks[1].byCat.listen).toBe(30 * MIN);
    expect(stacks[1].byCat.kana).toBe(5 * MIN);
  });
});
