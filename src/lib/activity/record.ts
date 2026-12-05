import { isAdminClient } from "@/lib/auth/client";
import { createOutbox } from "@/lib/sync/outbox";
import {
  type ActivityArea,
  type ActivityEvent,
  MAX_ACTIVITY_MS,
} from "./schema";
import { createAnswerClock } from "./timing";

// 활동 기록을 남긴다(화면·상태 저장소가 부른다). 관리자(암호로 로그인한 사람)의 기록만 남기고,
// 방문자 활동은 남기지 않는다(들은 기록과 같은 규칙). 잦은 기록(게임 답)은 대기열에 모았다가
// 몇 초 뒤 한 번에 보내고, 앱을 숨기거나 다시 연결되면 바로 보낸다(ActivityTracker).

const outbox = createOutbox<ActivityEvent>({
  key: "sj-activity-queue",
  url: "/api/activity",
  max: 3000,
  batch: 500,
});

/** 기록을 모아 보내기까지 기다리는 시간 */
const FLUSH_DELAY_MS = 4000;
let timer: ReturnType<typeof setTimeout> | null = null;

export type ActivityInput = Pick<ActivityEvent, "kind" | "area" | "item"> &
  Partial<Pick<ActivityEvent, "at" | "ms" | "ok" | "data">>;

export function recordActivity(input: ActivityInput): void {
  if (!isAdminClient()) return;
  const ms =
    input.ms == null
      ? null
      : Math.min(MAX_ACTIVITY_MS, Math.max(0, Math.round(input.ms)));
  outbox.enqueue({
    clientId: crypto.randomUUID(),
    at: Math.round(input.at ?? Date.now()),
    kind: input.kind,
    area: input.area,
    item: input.item.slice(0, 64),
    ms,
    ok: input.ok ?? null,
    data: input.data ?? null,
  });
  if (timer === null)
    timer = setTimeout(() => {
      timer = null;
      void outbox.flush();
    }, FLUSH_DELAY_MS);
}

/** 모아 둔 기록을 바로 보낸다(앱을 숨길 때·다시 연결될 때) */
export function flushActivity(): Promise<void> {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  return outbox.flush();
}

// 영역마다 답 걸린 시간을 재는 시계. 화면에 들어오면 다시 맞춘다(markAnswerClocks)
const clocks = new Map<ActivityArea, ReturnType<typeof createAnswerClock>>();
let lastMarkAt: number | null = null;

function clockOf(area: ActivityArea) {
  let c = clocks.get(area);
  if (!c) {
    c = createAnswerClock();
    if (lastMarkAt !== null) c.mark(lastMarkAt);
    clocks.set(area, c);
  }
  return c;
}

/** 화면이 바뀌거나 다시 보였다: 다음 답은 이때부터 잰다 */
export function markAnswerClocks(now = Date.now()): void {
  lastMarkAt = now;
  for (const c of clocks.values()) c.mark(now);
}

/** 문제 하나의 답을 남긴다(걸린 시간은 그 영역의 앞 답부터) */
export function recordAnswer(
  area: ActivityArea,
  item: string,
  ok: boolean,
  data: ActivityEvent["data"] = null,
  now = Date.now(),
): void {
  const ms = clockOf(area).take(now);
  recordActivity({ kind: "answer", area, item, ok, ms, data, at: now });
}
