// 재생 기록: 들은 기록 줄(listen_events)을 "청취 한 번(회차)"으로 묶고 끝까지 들은 횟수를 센다.
// 재생 시작 수를 세지 않는 까닭: 잠깐 눌렀다 넘긴 것까지 1이 된다. 중간 지점 통과를 세지 않는 까닭:
// 앞으로 감기만 해도 넘는다. 그래서 실제로 들은 초(건너뛴 구간 제외)를 회차로 모아 길이와 견준다.

/** 들은 기록 한 줄(재생기가 트랙을 바꾸거나 끝나거나 멈춘 채 앱을 숨길 때 하나씩 보낸다) */
export interface ListenRow {
  startedAt: number;
  listenedSec: number;
  /** 그 줄 하나로 길이의 90% 넘게 들었다 */
  completed: boolean;
}

export const LISTEN_RULES = {
  /** 앞 줄이 끝난 뒤 이 안에 다시 이어 들으면 같은 회차로 본다 */
  mergeGapMs: 30 * 60 * 1000,
  /**
   * 줄의 끝 시각을 넉넉히 잡는 배수. 들은 초는 소리 기준이라 느린 배속(0.75)으로 들으면 실제 시간이 더 걸린다
   */
  wallFactor: 1.5,
  /** 끝까지 듣지 않고 이보다 짧으면 "잠깐 재생"(회차로 세지 않는다) */
  briefSec: 30,
  /** 이보다 짧으면 버린다(끝까지 들은 짧은 예문은 남긴다) */
  dropSec: 1,
  /** 길이의 이만큼 넘게 들으면 끝까지 들은 것으로 본다(재생기 isCompleted와 같은 기준) */
  fullRatio: 0.9,
} as const;

/** 회차 하나 */
export interface ListenSession {
  startedAt: number;
  /** 마지막 줄이 끝난 시각(시작 + 들은 초). 끝까지 들은 회차면 이 강을 끝낸 시각이다 */
  endedAt: number;
  listenedSec: number;
  /** 이 회차로 끝까지 들은 횟수(0이면 끝까지 듣지 않음) */
  full: number;
  /** 묶인 줄 수(멈췄다 이어 들으면 2 이상) */
  parts: number;
  /** 여러 트랙을 한 목록에 모을 때 어느 트랙인지(일문따 과의 강의 1/5 등) */
  label?: string;
}

/** 한 항목(또는 여러 항목을 모은 것)의 재생 기록 */
export interface ListenHistory {
  /** 오디오 길이(초). 모르면 null(그때는 줄의 completed만 본다) */
  durationSec: number | null;
  /** 끝까지 들은 횟수(주 숫자) */
  full: number;
  /** 회차 수(잠깐 재생 제외) */
  sessions: number;
  /** 잠깐 재생 수 */
  brief: number;
  /** 누적 들은 초(잠깐 재생 포함) */
  listenedSec: number;
  /** 누적 들은 시간을 길이로 나눈 것(몇 회분). 길이를 모르면 null */
  equivalent: number | null;
  /** 처음 끝까지 들은 회차가 끝난 시각 */
  firstFullAt: number | null;
  /** 마지막으로 재생을 시작한 시각(잠깐 재생 포함) */
  lastAt: number | null;
  /** 최근 회차(새것부터, 잠깐 재생 제외) */
  recent: ListenSession[];
}

export const RECENT_LIMIT = 10;

function knownDuration(durationSec: number | null | undefined): number | null {
  return durationSec != null && durationSec > 0 ? durationSec : null;
}

/**
 * 회차 하나로 끝까지 들은 횟수. 들은 초 합이 길이의 90% 이상이거나 끝까지 들은 줄이 있으면 1 이상이고,
 * 반복 재생으로 길이보다 길게 들었으면 floor(합/길이)만큼 센다
 */
export function fullCount(
  listenedSec: number,
  hasCompletedRow: boolean,
  durationSec: number | null | undefined,
): number {
  const d = knownDuration(durationSec);
  const reached =
    hasCompletedRow ||
    (d !== null && listenedSec >= d * LISTEN_RULES.fullRatio);
  if (!reached) return 0;
  return d === null ? 1 : Math.max(1, Math.floor(listenedSec / d));
}

interface Building {
  session: ListenSession;
  completed: boolean;
  /** 이 회차의 줄이 넉넉히 잡아 끝났을 시각 */
  wallEnd: number;
}

/** 같은 항목의 줄을 회차로 묶는다(잠깐 재생·버릴 것까지 모두, 시작 순). */
export function groupSessions(
  rows: readonly ListenRow[],
  durationSec?: number | null,
): { session: ListenSession; completed: boolean }[] {
  const sorted = rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.startedAt - b.r.startedAt || a.i - b.i)
    .map((x) => x.r);
  const out: Building[] = [];
  for (const row of sorted) {
    const cur = out.at(-1);
    const rowEnd = row.startedAt + row.listenedSec * 1000;
    const canJoin =
      cur !== undefined &&
      cur.session.full === 0 &&
      row.startedAt - cur.wallEnd <= LISTEN_RULES.mergeGapMs;
    if (cur && canJoin) {
      cur.session.listenedSec += row.listenedSec;
      cur.session.parts += 1;
      cur.session.endedAt = Math.max(cur.session.endedAt, rowEnd);
      cur.completed ||= row.completed;
      cur.session.full = fullCount(
        cur.session.listenedSec,
        cur.completed,
        durationSec,
      );
    } else {
      out.push({
        session: {
          startedAt: row.startedAt,
          endedAt: rowEnd,
          listenedSec: row.listenedSec,
          full: fullCount(row.listenedSec, row.completed, durationSec),
          parts: 1,
        },
        completed: row.completed,
        wallEnd: 0,
      });
    }
    const last = out.at(-1) as Building;
    last.wallEnd = Math.max(
      last.wallEnd,
      row.startedAt + row.listenedSec * 1000 * LISTEN_RULES.wallFactor,
    );
  }
  return out.map(({ session, completed }) => ({ session, completed }));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 한 항목의 줄로 재생 기록을 만든다 */
export function listenHistory(
  rows: readonly ListenRow[],
  durationSec?: number | null,
  limit = RECENT_LIMIT,
): ListenHistory {
  const d = knownDuration(durationSec);
  const counted: ListenSession[] = [];
  let brief = 0;
  for (const { session, completed } of groupSessions(rows, d)) {
    if (session.listenedSec < LISTEN_RULES.dropSec && !completed) continue;
    if (session.full === 0 && session.listenedSec < LISTEN_RULES.briefSec) {
      brief += 1;
      continue;
    }
    counted.push({ ...session, listenedSec: round1(session.listenedSec) });
  }
  const listenedSec = round1(rows.reduce((s, r) => s + r.listenedSec, 0));
  const firstFull = counted.find((s) => s.full > 0);
  return {
    durationSec: d,
    full: counted.reduce((s, x) => s + x.full, 0),
    sessions: counted.length,
    brief,
    listenedSec,
    equivalent: d === null ? null : listenedSec / d,
    firstFullAt: firstFull?.endedAt ?? null,
    lastAt: rows.length > 0 ? Math.max(...rows.map((r) => r.startedAt)) : null,
    recent: counted.toReversed().slice(0, limit),
  };
}

/**
 * 여러 트랙의 기록을 한 칸에 모은다(일문따 과 하나의 강의들). 횟수·시간은 더하고, 환산 회분은 길이 합으로 나누고,
 * 최근 회차는 트랙 이름을 붙여 새것부터 다시 자른다
 */
export function combineHistories(
  parts: readonly { label: string; history: ListenHistory }[],
  limit = RECENT_LIMIT,
): ListenHistory {
  const sum = (f: (h: ListenHistory) => number) =>
    parts.reduce((s, p) => s + f(p.history), 0);
  const durations = parts.map((p) => p.history.durationSec);
  const durationSec = durations.every((x) => x !== null)
    ? durations.reduce<number>((s, x) => s + (x ?? 0), 0)
    : null;
  const listenedSec = round1(sum((h) => h.listenedSec));
  const times = (pick: (h: ListenHistory) => number | null) =>
    parts.map((p) => pick(p.history)).filter((x): x is number => x !== null);
  const firstFull = times((h) => h.firstFullAt);
  const last = times((h) => h.lastAt);
  return {
    durationSec: durationSec && durationSec > 0 ? durationSec : null,
    full: sum((h) => h.full),
    sessions: sum((h) => h.sessions),
    brief: sum((h) => h.brief),
    listenedSec,
    equivalent:
      durationSec && durationSec > 0 ? listenedSec / durationSec : null,
    firstFullAt: firstFull.length > 0 ? Math.min(...firstFull) : null,
    lastAt: last.length > 0 ? Math.max(...last) : null,
    recent: parts
      .flatMap((p) => p.history.recent.map((s) => ({ ...s, label: p.label })))
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, limit),
  };
}

export function emptyHistory(durationSec?: number | null): ListenHistory {
  return listenHistory([], durationSec);
}
