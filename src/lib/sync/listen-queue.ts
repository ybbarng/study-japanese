import type { ListenEvent } from "@/lib/store/listen";
import { createOutbox, type KeyValueStorage } from "./outbox";

// 들은 기록을 폰에 모았다가 서버로 보낸다(대기열 방식은 outbox.ts).

export type { KeyValueStorage } from "./outbox";

const outbox = createOutbox<ListenEvent>({
  key: "sj-listen-queue",
  url: "/api/listen",
  max: 2000,
  batch: 500,
});

export function readQueue(storage?: KeyValueStorage | null): ListenEvent[] {
  return outbox.read(storage);
}

export function enqueue(event: ListenEvent, storage?: KeyValueStorage | null) {
  outbox.enqueue(event, storage);
}

export function removeSent(
  sentIds: Set<string>,
  storage?: KeyValueStorage | null,
) {
  outbox.removeSent(sentIds, storage);
}

/** 대기열을 보낸다. 실패하면 남겨 두고 다음 기회(온라인 복귀·화면 전환)에 다시 보낸다. */
export function flushQueue(
  fetchImpl?: typeof fetch,
  storage?: KeyValueStorage | null,
): Promise<void> {
  return outbox.flush(fetchImpl, storage);
}
