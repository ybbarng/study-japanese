import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/today/schedule";
import {
  buzzQuarter,
  entryQuarter,
  pickMonth,
  plannedDates,
  QUARTERS,
  quarterById,
  quarterOfNow,
} from "./quarter";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const md = (ms: number) => {
  const d = new Date(ms + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
};
const [Q1, Q2] = QUARTERS;
const done = (entries: [number, string][]) =>
  new Map(entries.map(([no, iso]) => [no, kst(iso)]));

describe("quarterOfNow", () => {
  it("12월과 3월 31일 밤은 1분기, 4월 1일 0시부터 2분기", () => {
    expect(quarterOfNow(kst("2026-12-05T09:00"))).toBe("2027-q1");
    expect(quarterOfNow(kst("2027-03-31T23:59"))).toBe("2027-q1");
    expect(quarterOfNow(kst("2027-04-01T00:00"))).toBe("2027-q2");
  });
});

describe("quarterById", () => {
  it("모르는 주소면 null", () => {
    expect(quarterById("2027-q2")?.bookName).toBe("일문따");
    expect(quarterById("2027-q3")).toBeNull();
  });
});

describe("plannedDates", () => {
  it("1분기는 0강을 빼고 1~60강, 2분기는 1~56과(끝 과는 6월 30일)", () => {
    const q1 = plannedDates(Q1.plan);
    expect([q1.size, q1.has(0), md(q1.get(60) ?? 0)]).toEqual([
      60,
      false,
      "3/31",
    ]);
    const q2 = plannedDates(Q2.plan);
    expect([q2.size, md(q2.get(1) ?? 0), md(q2.get(56) ?? 0)]).toEqual([
      56,
      "4/1",
      "6/30",
    ]);
  });
});

describe("pickMonth", () => {
  it("주소의 달이 그 분기 달이면 그 달", () => {
    expect(pickMonth(Q1.plan, kst("2027-01-15T09:00"), "2")).toBe(2);
  });
  it("주소의 달이 분기 밖이면 오늘이 든 달", () => {
    expect(pickMonth(Q1.plan, kst("2027-03-02T09:00"), "5")).toBe(3);
  });
  it("분기 전이면 첫 달, 분기 뒤면 끝 달", () => {
    expect(pickMonth(Q1.plan, kst("2026-12-20T09:00"))).toBe(1);
    expect(pickMonth(Q2.plan, kst("2027-02-10T09:00"))).toBe(4);
    expect(pickMonth(Q1.plan, kst("2027-05-10T09:00"))).toBe(3);
  });
});

describe("buzzQuarter 달마다 끝낸 수", () => {
  it("1월은 1~18강(0강 끝낸 기록은 세지 않는다), 2월은 19~38강, 3월은 39~60강", () => {
    const q = buzzQuarter(
      Q1,
      done([
        [0, "2027-01-01T09:00"],
        [1, "2027-01-01T10:00"],
        [18, "2027-01-30T10:00"],
        [19, "2027-01-31T22:00"],
      ]),
      kst("2027-02-01T09:00"),
    );
    expect(
      q.months.map((m) => [m.month, m.from, m.to, m.done, m.total]),
    ).toEqual([
      [1, 1, 18, 2, 18],
      [2, 19, 38, 1, 20],
      [3, 39, 60, 0, 22],
    ]);
    expect([q.done, q.total]).toEqual([3, 60]);
  });

  it("12월에 미리 끝낸 강은 빠름이고 1월 목표에 들어 속도가 그만큼 여유", () => {
    const q = buzzQuarter(
      Q1,
      done([[5, "2026-12-20T10:00"]]),
      kst("2026-12-21T09:00"),
    );
    const jan = q.months[0].goal;
    expect([jan.done, jan.status.kind === "open" && jan.status.pace]).toEqual([
      1,
      { kind: "ahead", units: 1 },
    ]);
    expect(q.months[0].units[4].pace).toEqual({ kind: "early", days: 19 });
  });

  it("지금보다 뒤에 끝낸 기록은 아직 안 끝낸 것으로 본다", () => {
    const q = buzzQuarter(
      Q1,
      done([[1, "2027-01-10T10:00"]]),
      kst("2027-01-05T09:00"),
    );
    expect([q.done, q.months[0].units[0].doneAt]).toEqual([0, null]);
  });

  it("지금보다 뒤에 끝낸 기록은 분기·달 목표·사각형·그림 어디서도 세지 않는다", () => {
    // 3월 10일로 보는데 3월 20일에 끝낸 기록 셋과 1월 2일 기록 하나
    const q = buzzQuarter(
      Q1,
      done([
        [1, "2027-01-02T10:00"],
        [2, "2027-03-20T10:00"],
        [39, "2027-03-20T10:00"],
        [40, "2027-03-20T10:00"],
      ]),
      kst("2027-03-10T09:00"),
    );
    expect([
      q.done,
      q.goal.done,
      q.months.map((m) => m.goal.done),
      q.months[2].done,
      q.months[2].units[0].state,
      q.chart.actual.at(-1)?.n,
    ]).toEqual([1, 1, [1, 1, 1], 0, "behind", 1]);
  });

  it("1월 20일: 기대 일정보다 9강 뒤져도 마감 전이라 실패가 아니라 남은 날·하루 몫, 지난 강은 속도보다 늦음", () => {
    const q = buzzQuarter(
      Q1,
      done([
        [1, "2027-01-01T10:00"],
        [2, "2027-01-03T10:00"],
      ]),
      kst("2027-01-20T09:00"),
    );
    const jan = q.months[0];
    // 남은 16강을 1/20~1/31 열이틀에: 1.33… → 1.4
    expect(jan.goal.status).toEqual({
      kind: "open",
      remaining: 16,
      daysLeft: 12,
      pace: { kind: "behind", units: 9, perDay: 1.4 },
    });
    expect(jan.units[2].state).toBe("behind");
    expect(jan.units.filter((u) => u.next).map((u) => u.no)).toEqual([3]);
  });

  it("1월 범위를 다 끝낸 1월 26일: 1월은 달성, 2·3월은 마감 전이고 3강 여유", () => {
    const all = done(
      Array.from(
        { length: 18 },
        (_, i) => [i + 1, "2027-01-25T10:00"] as [number, string],
      ),
    );
    const q = buzzQuarter(Q1, all, kst("2027-01-26T09:00"));
    expect(q.months.map((m) => m.goal.status.kind)).toEqual([
      "achieved",
      "open",
      "open",
    ]);
    const feb = q.months[1].goal.status;
    expect(feb.kind === "open" && feb.pace).toEqual({
      kind: "ahead",
      units: 3,
    });
  });

  it("1월에 미리 끝낸 2월 범위 강도 2월 누적 목표(1~38강)에 든다", () => {
    const q = buzzQuarter(
      Q1,
      done([
        [1, "2027-01-02T10:00"],
        [25, "2027-01-10T10:00"],
      ]),
      kst("2027-01-15T09:00"),
    );
    expect(
      q.months.map((m) => [m.goal.to, m.goal.done, m.goal.total, m.done]),
    ).toEqual([
      [18, 1, 18, 1],
      [38, 2, 38, 1],
      [60, 2, 60, 0],
    ]);
  });

  it("2월에 고르면 1월 범위에 안 끝낸 강 수와 그 달을 알린다", () => {
    const q = buzzQuarter(
      Q1,
      done([[1, "2027-01-02T10:00"]]),
      kst("2027-02-10T09:00"),
    );
    expect(q.months.map((m) => m.carry)).toEqual([
      null,
      { count: 17, month: 1 },
      { count: 17 + 20, month: 1 },
    ]);
  });

  it("마감 지난 1월 칸은 마감 지남, 1월 목표는 미달로 남는다", () => {
    const q = buzzQuarter(
      Q1,
      done([[1, "2027-01-02T10:00"]]),
      kst("2027-02-01T00:00"),
    );
    expect([
      q.months[0].goal.status,
      q.months[0].units[1].state,
      q.months[1].units[0].state,
    ]).toEqual([{ kind: "missed", remaining: 17 }, "missed", "upcoming"]);
  });

  it("가까운 마감: 1월 15일엔 1월, 1월 목표를 달성하면 2월, 분기 밖이면 이번 달이 없다", () => {
    const jan15 = buzzQuarter(Q1, new Map(), kst("2027-01-15T09:00"));
    expect([jan15.nextDeadline?.month, jan15.currentMonth]).toEqual([1, 1]);
    const all = done(
      Array.from(
        { length: 18 },
        (_, i) => [i + 1, "2027-01-10T10:00"] as [number, string],
      ),
    );
    const done18 = buzzQuarter(Q1, all, kst("2027-01-15T09:00"));
    expect(done18.nextDeadline?.month).toBe(2);
    const dec = buzzQuarter(Q1, new Map(), kst("2026-12-20T09:00"));
    expect([dec.nextDeadline?.month, dec.currentMonth]).toEqual([1, null]);
  });

  it("2분기는 일문따 계획(PLANS.ilmunta)의 달 범위로 같은 함수가 센다", () => {
    const [apr, may, jun] = PLANS.ilmunta.months;
    const q = buzzQuarter(
      Q2,
      done([
        [apr.from, "2027-04-01T20:00"],
        [may.from, "2027-04-30T20:00"],
      ]),
      kst("2027-05-01T09:00"),
    );
    expect(q.months.map((m) => [m.month, m.from, m.to, m.done])).toEqual([
      [4, apr.from, apr.to, 1],
      [5, may.from, may.to, 1],
      [6, jun.from, jun.to, 0],
    ]);
    // 4월 마감이 지난 5월 1일: 4월 목표는 1과만 끝내 미달. 4월에 미리 끝낸 5월 첫 과는 5월 목표에 든다
    expect(q.months[0].goal.status).toEqual({
      kind: "missed",
      remaining: apr.to - apr.from,
    });
    expect(q.months[1].goal.done).toBe(2);
  });

  it("2분기 전(3월)에 미리 끝낸 일문따 과는 4월 목표에 들고 진행 그림의 '미리' 구간에 쌓인다", () => {
    const q = buzzQuarter(
      Q2,
      done([[1, "2027-03-20T10:00"]]),
      kst("2027-03-25T09:00"),
    );
    expect(q.months[0].goal.done).toBe(1);
    expect(q.months[0].units[0].state).toBe("done");
    expect(q.chart.fromMs).toBeLessThan(q.chart.startMs);
    expect(q.chart.actual.slice(1, 3).map((p) => [md(p.t), p.n])).toEqual([
      ["3/20", 0],
      ["3/20", 1],
    ]);
  });
});

describe("entryQuarter", () => {
  const allQ1 = (iso: string) =>
    done(
      Array.from({ length: 60 }, (_, i) => [i + 1, iso] as [number, string]),
    );
  it("1분기 60강을 다 끝냈으면 3월이라도 2분기로 보낸다", () => {
    expect(
      entryQuarter(kst("2027-03-15T09:00"), allQ1("2027-03-10T10:00")),
    ).toBe("2027-q2");
  });
  it("하나라도 남았거나 지금 뒤에 끝낸 기록이면 1분기", () => {
    const missing = allQ1("2027-03-10T10:00");
    missing.delete(37);
    expect(entryQuarter(kst("2027-03-15T09:00"), missing)).toBe("2027-q1");
    expect(
      entryQuarter(kst("2027-03-05T09:00"), allQ1("2027-03-10T10:00")),
    ).toBe("2027-q1");
  });
  it("4월부터는 기록과 상관없이 2분기", () => {
    expect(entryQuarter(kst("2027-04-01T00:00"), new Map())).toBe("2027-q2");
  });
});

describe("buzzQuarter 분기 진행 그림", () => {
  it("달 경계는 2월 1일·3월 1일, 목표점은 18·38·60(평년 2월 28일 끝)", () => {
    const { chart } = buzzQuarter(Q1, new Map(), kst("2027-01-15T09:00"));
    expect(chart.boundaries.map(md)).toEqual(["2/1", "3/1"]);
    expect(chart.goals.map((g) => [g.month, md(g.t), g.n])).toEqual([
      [1, "2/1", 18],
      [2, "3/1", 38],
      [3, "4/1", 60],
    ]);
  });

  it("기대 선은 0에서 시작해 끝날 다음 날 0시에 60에 닿는다", () => {
    const { chart } = buzzQuarter(Q1, new Map(), kst("2027-01-15T09:00"));
    expect(chart.expected[0]).toEqual({ t: kst("2027-01-01T00:00"), n: 0 });
    expect(chart.expected.at(-1)).toEqual({
      t: kst("2027-04-01T00:00"),
      n: 60,
    });
  });

  it("실제 선은 끝낸 시각마다 한 칸 오르고 지금 시각까지 이어진다", () => {
    const { chart } = buzzQuarter(
      Q1,
      done([
        [2, "2027-01-04T10:00"],
        [1, "2027-01-02T10:00"],
      ]),
      kst("2027-01-15T09:00"),
    );
    expect(chart.actual.map((p) => [md(p.t), p.n])).toEqual([
      ["1/1", 0],
      ["1/2", 0],
      ["1/2", 1],
      ["1/4", 1],
      ["1/4", 2],
      ["1/15", 2],
    ]);
    expect(chart.nowMs).toBe(kst("2027-01-15T09:00"));
  });

  it("12월에 끝낸 강이 있으면 가로축이 분기 전 2주부터, 오늘이 그 안에 있다", () => {
    const { chart } = buzzQuarter(
      Q1,
      done([[5, "2026-12-20T10:00"]]),
      kst("2026-12-21T09:00"),
    );
    expect(md(chart.fromMs)).toBe("12/18");
    expect(chart.actual.slice(1, 3).map((p) => [md(p.t), p.n])).toEqual([
      ["12/20", 0],
      ["12/20", 1],
    ]);
    expect(chart.nowMs).toBe(kst("2026-12-21T09:00"));
  });

  it("분기 전 끝낸 것이 없고 시작까지 한 달 넘게 남았으면 오늘은 그림 밖", () => {
    const { chart } = buzzQuarter(Q2, new Map(), kst("2027-01-15T09:00"));
    expect([chart.fromMs, chart.nowMs]).toEqual([
      kst("2027-04-01T00:00"),
      null,
    ]);
  });
});
