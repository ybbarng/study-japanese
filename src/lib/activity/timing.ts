import type { ActivityArea } from "./schema";

// 활동 기록의 시간 재기(순수 로직). 화면 부품은 이것을 감싸 쓴다.

/** 앞 답(또는 화면에 들어온 때)부터 이보다 오래 걸린 답은 걸린 시간을 비운다(자리를 뜬 것으로 본다) */
export const ANSWER_GAP_MAX_MS = 60_000;

/**
 * 문제 답의 걸린 시간: 앞 답(또는 표시한 때)부터 이 답까지. 문제마다 표시 시각을 받지 않고도
 * 이어 푸는 문제의 응답 속도를 잰다. 처음 답·1분 넘게 걸린 답은 null
 */
export function createAnswerClock(maxMs = ANSWER_GAP_MAX_MS) {
  let last: number | null = null;
  return {
    /** 새 화면·새 문제 묶음이 시작됐다 */
    mark(now: number) {
      last = now;
    },
    /** 답했다: 걸린 ms(모르면 null)를 돌려주고 다음 답의 기준을 이 시각으로 */
    take(now: number): number | null {
      const ms = last === null ? null : now - last;
      last = now;
      return ms !== null && ms >= 0 && ms <= maxMs ? ms : null;
    },
  };
}

/** 이보다 짧게 보인 화면·단계는 남기지 않는다(지나가며 누른 것) */
export const MIN_DWELL_MS = 2000;

export interface DwellSegment {
  /** 보이기 시작한 시각 */
  at: number;
  ms: number;
}

/**
 * 보이는 동안만 재는 머문 시간. 숨기거나(visibilitychange) 대상이 바뀌면 이어 보인 한 구간을 돌려준다.
 * 구간마다 한 줄이라 서버에서 [at, at + ms]를 그대로 시간대·날짜에 나눌 수 있다
 */
export function createDwell(now: number, visible: boolean) {
  let start: number | null = visible ? now : null;
  const end = (t: number): DwellSegment | null => {
    if (start === null) return null;
    const seg = { at: start, ms: t - start };
    start = null;
    return seg.ms >= MIN_DWELL_MS ? seg : null;
  };
  return {
    hide: end,
    show(t: number) {
      if (start === null) start = t;
    },
    /** 대상이 바뀌었다: 앞 대상의 구간을 끝내고, 보이는 중이면 새 구간을 바로 시작 */
    restart(t: number): DwellSegment | null {
      const visibleNow = start !== null;
      const seg = end(t);
      if (visibleNow) start = t;
      return seg;
    },
  };
}

/** 주소가 어느 공부 영역인지. 공부 화면이 아니면(첫 화면·통계·설정) null */
export function areaOfPath(pathname: string): ActivityArea | null {
  const top = pathname.split("/")[1] ?? "";
  if (top === "kana") return "kana";
  if (top === "ilmuta") return "ilmuta";
  if (top === "ilmunta") return "ilmunta";
  if (top === "songs") return "song";
  return null;
}
