import { describe, expect, it } from "vitest";
import {
  kanaSegments,
  monthRemaining,
  monthSegments,
  paceSummary,
  spreadDays,
  unitPace,
} from "./pace";
import { KANA_PLAN, PLANS } from "./schedule";

/** 서울 시각 → ms */
const kst = (iso: string) => Date.parse(`${iso}+09:00`);
/** 서울 날짜 0시 */
const day = (ymd: string) => kst(`${ymd}T00:00`);
/** ms → `M/D` (서울 날짜) */
const md = (ms: number) => {
  const d = new Date(ms + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};

const ilmuta = spreadDays(monthSegments(PLANS.ilmuta));

describe("일무따 기대 날짜", () => {
  it("0강과 1강은 1월 1일, 18강은 1월 마지막 날", () => {
    expect([0, 1, 18].map((no) => md(ilmuta.get(no) ?? 0))).toEqual([
      "1/1",
      "1/1",
      "1/31",
    ]);
  });

  it("1월 1~18강을 31일에 고르게(하루나 이틀 간격)", () => {
    const jan = Array.from({ length: 18 }, (_, i) =>
      md(ilmuta.get(i + 1) ?? 0),
    );
    expect(jan).toEqual([
      "1/1",
      "1/3",
      "1/5",
      "1/6",
      "1/8",
      "1/10",
      "1/12",
      "1/13",
      "1/15",
      "1/17",
      "1/19",
      "1/20",
      "1/22",
      "1/24",
      "1/26",
      "1/27",
      "1/29",
      "1/31",
    ]);
  });

  it("2월은 19강이 2월 1일, 38강이 2월 28일(2027년은 평년)", () => {
    expect([19, 38].map((no) => md(ilmuta.get(no) ?? 0))).toEqual([
      "2/1",
      "2/28",
    ]);
  });

  it("3월은 39강이 3월 1일, 60강이 3월 31일", () => {
    expect([39, 60].map((no) => md(ilmuta.get(no) ?? 0))).toEqual([
      "3/1",
      "3/31",
    ]);
  });

  it("0~60강 61개 모두 날짜가 있고 번호가 커지면 날짜가 앞서지 않는다", () => {
    const days = Array.from({ length: 61 }, (_, no) => ilmuta.get(no));
    expect(days.filter((d) => d === undefined)).toEqual([]);
    const ordered = days.every(
      (d, i) => i === 0 || (d ?? 0) >= (days[i - 1] ?? 0),
    );
    expect(ordered).toBe(true);
  });
});

describe("일문따도 같은 함수로 날짜를 낸다", () => {
  const ilmunta = spreadDays(monthSegments(PLANS.ilmunta));
  it("1과는 4월 1일, 24과는 4월 30일, 56과는 6월 30일이고 0과는 없다", () => {
    expect([1, 24, 56].map((no) => md(ilmunta.get(no) ?? 0))).toEqual([
      "4/1",
      "4/30",
      "6/30",
    ]);
    expect(ilmunta.has(0)).toBe(false);
  });
});

describe("가나 레슨 기대 날짜", () => {
  const lessons = [
    ...["h1", "h2", "h3", "h4", "h5", "h6", "h7", "h8", "h9"].map((id) => ({
      id,
      script: "hira",
    })),
    ...["k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8", "k9"].map((id) => ({
      id,
      script: "kata",
    })),
  ];
  const kana = spreadDays(kanaSegments(KANA_PLAN, lessons));

  it("히라가나 9개는 1/1~1/7, 가타카나 9개는 1/8~1/14에 고르게", () => {
    expect(lessons.map((l) => md(kana.get(l.id) ?? 0))).toEqual([
      "1/1",
      "1/2",
      "1/3",
      "1/3",
      "1/4",
      "1/5",
      "1/6",
      "1/6",
      "1/7",
      "1/8",
      "1/9",
      "1/10",
      "1/10",
      "1/11",
      "1/12",
      "1/13",
      "1/13",
      "1/14",
    ]);
  });
});

describe("spreadDays", () => {
  it("단위가 하나뿐이면 구간 마지막 날에 둔다", () => {
    const m = spreadDays([
      { firstDayMs: day("2027-01-01"), days: 5, units: ["a"] },
    ]);
    expect(md(m.get("a") ?? 0)).toBe("1/5");
  });
});

describe("unitPace: 단위 하나의 상태", () => {
  const planned = day("2027-01-05");

  it("기대 날짜보다 이틀 일찍 끝냈으면 빠름 2일", () => {
    expect(
      unitPace(planned, kst("2027-01-03T21:00"), kst("2027-01-10T09:00")),
    ).toEqual({
      kind: "early",
      days: 2,
    });
  });

  it("시작 전(12월)에 끝낸 것도 기대 날짜 기준으로 빠름", () => {
    expect(
      unitPace(planned, kst("2026-12-20T10:00"), kst("2026-12-21T09:00")),
    ).toEqual({
      kind: "early",
      days: 16,
    });
  });

  it("기대 날짜 당일 밤 11시 59분에 끝냈으면 제날", () => {
    expect(
      unitPace(planned, kst("2027-01-05T23:59"), kst("2027-01-06T09:00")),
    ).toEqual({
      kind: "onTime",
    });
  });

  it("다음 날 0시에 끝냈으면 1일 늦게 끝냄(한국 자정으로 가른다)", () => {
    expect(
      unitPace(planned, kst("2027-01-06T00:00"), kst("2027-01-06T09:00")),
    ).toEqual({
      kind: "doneLate",
      days: 1,
    });
  });

  it("안 끝냈고 기대 날짜가 사흘 지났으면 지연 3일", () => {
    expect(unitPace(planned, null, kst("2027-01-08T00:30"))).toEqual({
      kind: "late",
      days: 3,
    });
  });

  it("안 끝냈고 오늘이 기대 날짜면 오늘, 그 전이면 아직", () => {
    expect(unitPace(planned, null, kst("2027-01-05T23:59")).kind).toBe("today");
    expect(unitPace(planned, null, kst("2027-01-04T23:59")).kind).toBe(
      "upcoming",
    );
  });

  it("시작 전에는 안 끝낸 것이 지연이 되지 않는다", () => {
    expect(
      unitPace(day("2027-01-01"), null, kst("2026-12-31T23:59")).kind,
    ).toBe("upcoming");
  });

  it("끝낸 시각이 지금보다 뒤면(날짜를 넣어 미리 보기) 아직 안 끝낸 것으로 본다", () => {
    expect(
      unitPace(planned, kst("2027-01-10T09:00"), kst("2027-01-07T09:00")),
    ).toEqual({
      kind: "late",
      days: 2,
    });
  });

  it("서버가 UTC로 돌아도 한국 날짜로 센다(UTC 1월 4일 15시 = 한국 1월 5일 0시)", () => {
    expect(
      unitPace(planned, Date.UTC(2027, 0, 4, 15, 0), kst("2027-01-09T00:00")),
    ).toEqual({
      kind: "onTime",
    });
  });
});

describe("paceSummary: 전체 요약", () => {
  const done = (pairs: [number, string][]) =>
    new Map(pairs.map(([no, iso]) => [no, kst(iso)]));

  it("시작 전에 끝낸 것이 없으면 1월 1일 시작", () => {
    const s = paceSummary(ilmuta, new Map(), kst("2026-12-04T12:00"));
    expect(s.standing).toEqual({
      kind: "notStarted",
      firstDayMs: day("2027-01-01"),
    });
    expect([s.done, s.total, s.dueByToday]).toEqual([0, 61, 0]);
  });

  it("시작 전에 두 강을 끝냈으면 2강 앞섬", () => {
    const s = paceSummary(
      ilmuta,
      done([
        [0, "2026-12-10T20:00"],
        [1, "2026-12-11T20:00"],
      ]),
      kst("2026-12-12T09:00"),
    );
    expect(s.standing).toEqual({ kind: "ahead", units: 2 });
  });

  it("1월 1일 아침, 아무것도 안 했으면 일정대로이고 오늘 할 것은 0·1강", () => {
    const s = paceSummary(ilmuta, new Map(), kst("2027-01-01T08:00"));
    expect(s.standing).toEqual({ kind: "onTrack" });
    expect(s.dueToday).toEqual([0, 1]);
  });

  it("1월 2일까지 안 했으면 2강 늦음(어제까지 끝냈어야 할 0·1강)", () => {
    const s = paceSummary(ilmuta, new Map(), kst("2027-01-02T00:00"));
    expect(s.standing).toEqual({ kind: "behind", units: 2 });
    expect(s.overdue).toEqual([0, 1]);
  });

  it("1월 20일에 0~3강만 끝냈으면 어제까지 몫 12강보다 8강 늦음, 다음은 4강(1/6)", () => {
    const s = paceSummary(
      ilmuta,
      done([
        [0, "2027-01-01T09:00"],
        [1, "2027-01-01T10:00"],
        [2, "2027-01-03T09:00"],
        [3, "2027-01-05T09:00"],
      ]),
      kst("2027-01-20T09:00"),
    );
    expect([s.dueBefore, s.dueByToday]).toEqual([12, 13]);
    expect(s.standing).toEqual({ kind: "behind", units: 8 });
    expect(s.dueToday).toEqual([12]);
    expect(s.next).toEqual({ unit: 4, plannedMs: day("2027-01-06") });
  });

  it("오늘 몫까지 다 했으면 일정대로, 하나 더 했으면 1강 앞섬", () => {
    const upTo = (n: number) =>
      new Map(
        Array.from({ length: n + 1 }, (_, no) => [no, kst("2027-01-01T09:00")]),
      );
    const now = kst("2027-01-05T20:00");
    expect(paceSummary(ilmuta, upTo(3), now).standing).toEqual({
      kind: "onTrack",
    });
    expect(paceSummary(ilmuta, upTo(4), now).standing).toEqual({
      kind: "ahead",
      units: 1,
    });
  });

  it("4월에 59강까지 끝냈으면 2강 늦음, 다 끝냈으면 모두 끝냄", () => {
    const upTo = (n: number) =>
      new Map(
        Array.from({ length: n + 1 }, (_, no) => [no, kst("2027-03-01T09:00")]),
      );
    const now = kst("2027-04-02T09:00");
    expect(paceSummary(ilmuta, upTo(58), now).standing).toEqual({
      kind: "behind",
      units: 2,
    });
    expect(paceSummary(ilmuta, upTo(60), now).standing).toEqual({
      kind: "complete",
    });
  });

  it("계획 밖 번호를 끝낸 기록은 세지 않는다", () => {
    const s = paceSummary(
      ilmuta,
      done([[99, "2026-12-01T09:00"]]),
      kst("2026-12-02T09:00"),
    );
    expect(s.done).toBe(0);
  });
});

describe("monthRemaining", () => {
  it("1월 31일 밤에 0~17강을 끝냈으면 1월 범위 0~18강 가운데 1강 남음", () => {
    const doneAt = new Map(
      Array.from({ length: 18 }, (_, no) => [no, kst("2027-01-10T09:00")]),
    );
    expect(
      monthRemaining(PLANS.ilmuta, doneAt, kst("2027-01-31T23:00")),
    ).toEqual({
      month: 1,
      from: 0,
      to: 18,
      remaining: 1,
    });
  });

  it("2월 1일 0시부터는 2월 범위 19~38강", () => {
    expect(
      monthRemaining(PLANS.ilmuta, new Map(), kst("2027-02-01T00:00")),
    ).toEqual({
      month: 2,
      from: 19,
      to: 38,
      remaining: 20,
    });
  });

  it("시작 전과 4월에는 일무따 이번 달 범위가 없다", () => {
    expect(
      monthRemaining(PLANS.ilmuta, new Map(), kst("2026-12-31T23:59")),
    ).toBeNull();
    expect(
      monthRemaining(PLANS.ilmuta, new Map(), kst("2027-04-01T00:00")),
    ).toBeNull();
  });
});
