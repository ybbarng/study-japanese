import { describe, expect, it } from "vitest";
import {
  combineHistories,
  fullCount,
  groupSessions,
  type ListenRow,
  listenHistory,
} from "./history";

const T0 = Date.UTC(2027, 0, 4, 23, 0); // 2027-01-05 08:00 KST 출근길
const MIN = 60_000;
const LEN = 600; // 강의 10분

const row = (
  atMin: number,
  listenedSec: number,
  completed = false,
): ListenRow => ({ startedAt: T0 + atMin * MIN, listenedSec, completed });

describe("회차 하나로 끝까지 들은 횟수", () => {
  it("길이의 90%를 들으면 1번이다", () => {
    expect(fullCount(540, false, LEN)).toBe(1);
  });

  it("길이의 90%에 조금 못 미치면 0번이다", () => {
    expect(fullCount(539.9, false, LEN)).toBe(0);
  });

  it("반복 재생으로 길이의 1.9배를 들으면 1번이다", () => {
    expect(fullCount(1140, false, LEN)).toBe(1);
  });

  it("길이의 두 배를 들으면 2번이다", () => {
    expect(fullCount(1200, false, LEN)).toBe(2);
  });

  it("끝까지 들은 줄이 있으면 합이 짧아도 1번이다", () => {
    expect(fullCount(300, true, LEN)).toBe(1);
  });

  it("길이를 모르면 끝까지 들은 줄이 있을 때만 1번이다", () => {
    expect([fullCount(5000, false, null), fullCount(5000, true, null)]).toEqual(
      [0, 1],
    );
  });
});

describe("줄을 회차로 묶기", () => {
  it("멈추고 앱을 숨겼다가 30분 안에 이어 들은 두 줄은 한 회차이고, 합이 90%를 넘으면 끝까지 들은 것이다", () => {
    const [only, ...rest] = groupSessions([row(0, 300), row(20, 250)], LEN);
    expect(rest).toEqual([]);
    expect(only.session).toEqual({
      startedAt: T0,
      endedAt: T0 + 20 * MIN + 250_000,
      listenedSec: 550,
      full: 1,
      parts: 2,
    });
  });

  it("앞 줄이 끝나고 30분 넘게 지나 다시 들으면 새 회차다", () => {
    // 앞 줄 끝(넉넉히): 0분 + 300초 × 1.5 = 7.5분. 그 뒤 30분이 지난 38분에 시작
    const sessions = groupSessions([row(0, 300), row(38, 250)], LEN);
    expect(sessions.map((s) => s.session.listenedSec)).toEqual([300, 250]);
  });

  it("느린 배속을 생각해 앞 줄 끝을 넉넉히 잡아, 37분에 시작한 줄은 아직 같은 회차다", () => {
    const sessions = groupSessions([row(0, 300), row(37, 250)], LEN);
    expect(sessions.map((s) => s.session.parts)).toEqual([2]);
  });

  it("앞 회차를 이미 끝까지 들었으면 곧바로 다시 들어도 새 회차다", () => {
    const sessions = groupSessions(
      [row(0, 600, true), row(11, 600, true)],
      LEN,
    );
    expect(sessions.map((s) => s.session.full)).toEqual([1, 1]);
  });

  it("예전 재생기처럼 이어 들은 줄의 시작 시각이 앞 줄과 같아도 한 회차로 묶는다", () => {
    const sessions = groupSessions([row(0, 200), row(0, 400)], LEN);
    expect(
      sessions.map((s) => [s.session.listenedSec, s.session.full]),
    ).toEqual([[600, 1]]);
  });

  it("들어온 차례와 상관없이 시작 시각 순으로 묶는다", () => {
    const sessions = groupSessions([row(120, 600), row(0, 600)], LEN);
    expect(sessions.map((s) => s.session.startedAt)).toEqual([
      T0,
      T0 + 120 * MIN,
    ]);
  });
});

describe("항목 하나의 재생 기록", () => {
  it("잠깐 재생(30초 미만, 끝까지 아님)은 회차와 횟수에서 빼고 따로 센다", () => {
    const h = listenHistory([row(0, 12), row(60, 600, true)], LEN);
    expect([h.full, h.sessions, h.brief]).toEqual([1, 1, 1]);
  });

  it("들은 초가 1초 미만인 줄은 잠깐 재생으로도 세지 않는다", () => {
    expect(listenHistory([row(0, 0.4)], LEN).brief).toBe(0);
  });

  it("30초 넘게 듣다 멈춘 회차는 회차로 세지만 끝까지 들은 횟수는 늘지 않는다", () => {
    const h = listenHistory([row(0, 200)], LEN);
    expect([h.full, h.sessions, h.brief]).toEqual([0, 1, 0]);
  });

  it("짧은 예문을 끝까지 들은 것은 30초가 안 돼도 끝까지 들은 회차다", () => {
    const h = listenHistory([row(0, 4.8, true)], 5);
    expect([h.full, h.sessions, h.brief]).toEqual([1, 1, 0]);
  });

  it("끝까지 들은 횟수는 회차마다 센 것을 더한다(반복 재생 2번 + 이어 들은 1번)", () => {
    const h = listenHistory(
      [row(0, 1200, true), row(24 * 60, 300), row(24 * 60 + 10, 260)],
      LEN,
    );
    expect(h.full).toBe(3);
  });

  it("누적 들은 시간은 잠깐 재생까지 더하고, 길이로 나눠 몇 회분인지 보인다", () => {
    const h = listenHistory([row(0, 15), row(60, 885)], LEN);
    expect([h.listenedSec, h.equivalent]).toEqual([900, 1.5]);
  });

  it("처음 끝까지 들은 시각은 합쳐서 끝까지가 된 회차의 마지막 줄이 끝난 때다", () => {
    const h = listenHistory([row(0, 300), row(20, 250)], LEN);
    expect(h.firstFullAt).toBe(T0 + 20 * MIN + 250_000);
  });

  it("최근 회차는 새것부터 정한 개수만큼 자른다", () => {
    const rows = [0, 1, 2, 3].map((d) => row(d * 24 * 60, 600, true));
    const h = listenHistory(rows, LEN, 2);
    expect(h.recent.map((s) => s.startedAt)).toEqual([
      T0 + 3 * 24 * 60 * MIN,
      T0 + 2 * 24 * 60 * MIN,
    ]);
  });

  it("기록이 없으면 횟수 0, 마지막 시각 null", () => {
    const h = listenHistory([], LEN);
    expect([h.full, h.sessions, h.brief, h.lastAt, h.equivalent]).toEqual([
      0,
      0,
      0,
      null,
      0,
    ]);
  });
});

describe("여러 트랙 모으기(일문따 과)", () => {
  it("횟수는 더하고, 환산 회분은 길이 합으로 나누고, 최근 회차에 트랙 이름을 붙여 새것부터 놓는다", () => {
    const a = listenHistory([row(0, 600, true)], 600);
    const b = listenHistory([row(60, 300, true)], 300);
    const h = combineHistories([
      { label: "강의 1", history: a },
      { label: "강의 2", history: b },
    ]);
    expect([h.full, h.durationSec, h.equivalent]).toEqual([2, 900, 1]);
    expect(h.recent.map((s) => s.label)).toEqual(["강의 2", "강의 1"]);
  });
});
