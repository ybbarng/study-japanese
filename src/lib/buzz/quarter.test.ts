import { describe, expect, it } from "vitest";
import { PLANS } from "@/lib/today/schedule";
import {
  buzzQuarter,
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

  it("12월에 미리 끝낸 강은 빠름이고 분기 판정은 그만큼 앞섬", () => {
    const q = buzzQuarter(
      Q1,
      done([[5, "2026-12-20T10:00"]]),
      kst("2026-12-21T09:00"),
    );
    expect(q.headline).toBe("일정보다 1강 앞섬");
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

  it("1월 20일: 어제까지 몫 11강을 다 못 하면 그 달 판정이 늦음, 지난 강은 지연", () => {
    const q = buzzQuarter(
      Q1,
      done([
        [1, "2027-01-01T10:00"],
        [2, "2027-01-03T10:00"],
      ]),
      kst("2027-01-20T09:00"),
    );
    const jan = q.months[0];
    expect(jan.headline).toBe("일정보다 9강 늦음");
    expect(jan.units[2].pace).toEqual({ kind: "late", days: 15 });
    expect(jan.units.filter((u) => u.next).map((u) => u.no)).toEqual([3]);
  });

  it("아직 오지 않은 달은 그 달 첫날 시작, 다 끝낸 달은 모두 끝냄", () => {
    const all = done(
      Array.from(
        { length: 18 },
        (_, i) => [i + 1, "2027-01-25T10:00"] as [number, string],
      ),
    );
    const q = buzzQuarter(Q1, all, kst("2027-01-26T09:00"));
    expect(q.months.map((m) => m.headline)).toEqual([
      "모두 끝냄",
      "2월 1일 시작",
      "3월 1일 시작",
    ]);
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
    // 4월 범위를 다 지난 5월 1일: 4월에서 끝낸 1과를 뺀 나머지가 늦음
    expect(q.months[0].headline).toBe(`일정보다 ${apr.to - apr.from}과 늦음`);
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
