// 서버로 보낼 기록을 폰에 모았다가 보내는 대기열. 걷는 중 통신이 끊겨도 빠지지 않게
// localStorage에 쌓고, 서버가 받은 것만 지운다(서버는 clientId로 중복을 막는다).
// 들은 기록(listen-queue)과 활동 기록(activity)이 같은 방식을 쓴다.

import { reportAuthStatus } from "@/lib/auth/session-lost";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function safeStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export interface Outbox<T extends { clientId: string }> {
  read(storage?: KeyValueStorage | null): T[];
  enqueue(item: T, storage?: KeyValueStorage | null): void;
  removeSent(sentIds: Set<string>, storage?: KeyValueStorage | null): void;
  /** 대기열을 보낸다. 실패하면 남겨 두고 다음 기회(온라인 복귀·화면 전환)에 다시 보낸다. */
  flush(
    fetchImpl?: typeof fetch,
    storage?: KeyValueStorage | null,
  ): Promise<void>;
}

export function createOutbox<T extends { clientId: string }>(opts: {
  /** localStorage 열쇠 */
  key: string;
  /** 받는 API(POST { events }) */
  url: string;
  /** 쌓아 둘 최대 수(넘으면 오래된 것부터 버린다) */
  max: number;
  /** 한 번에 보낼 수(API 상한과 같게) */
  batch: number;
}): Outbox<T> {
  const read = (storage: KeyValueStorage | null = safeStorage()): T[] => {
    if (!storage) return [];
    try {
      const parsed = JSON.parse(storage.getItem(opts.key) ?? "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const write = (items: T[], storage: KeyValueStorage | null) => {
    if (!storage) return;
    try {
      storage.setItem(opts.key, JSON.stringify(items.slice(-opts.max)));
    } catch {
      // 저장 공간이 꽉 찼으면 이번 기록만 잃는다
    }
  };

  const enqueue = (item: T, storage: KeyValueStorage | null = safeStorage()) =>
    write([...read(storage), item], storage);

  const removeSent = (
    sentIds: Set<string>,
    storage: KeyValueStorage | null = safeStorage(),
  ) =>
    write(
      read(storage).filter((e) => !sentIds.has(e.clientId)),
      storage,
    );

  const sendOnce = async (
    fetchImpl: typeof fetch,
    storage: KeyValueStorage | null,
  ) => {
    const items = read(storage);
    if (items.length === 0) return;
    try {
      const batch = items.slice(0, opts.batch);
      const res = await fetchImpl(opts.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      });
      if (res.ok) removeSent(new Set(batch.map((e) => e.clientId)), storage);
      // 401이면 로그인이 풀렸다. 대기열은 그대로 두고 다시 로그인하면 보낸다
      else reportAuthStatus(res.status);
    } catch {
      // 오프라인
    }
  };

  let flushing: Promise<void> | null = null;
  let again = false;

  const flush = (
    fetchImpl: typeof fetch = fetch,
    storage: KeyValueStorage | null = safeStorage(),
  ): Promise<void> => {
    // 보내는 중에 또 불리면(예: 끊긴 채 시작한 요청이 아직 실패하기 전에 다시 연결됨) 그 요청에 묻지 않고
    // 끝난 뒤 한 번 더 보낸다. 묻으면 그 요청이 실패해 다음 기회(화면 전환)까지 기록이 서버에 안 간다
    if (flushing) {
      again = true;
      return flushing;
    }
    flushing = (async () => {
      do {
        again = false;
        await sendOnce(fetchImpl, storage);
      } while (again);
    })().finally(() => {
      flushing = null;
    });
    return flushing;
  };

  return { read, enqueue, removeSent, flush };
}
