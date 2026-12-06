"use client";

import { useSyncExternalStore } from "react";
import { loginAgainHref, sessionWatch } from "@/lib/auth/session-lost";

const serverSnapshot = () => false;

/**
 * 쓰기 요청이 401을 받아 로그인이 풀렸을 때 화면 위에 한 번 띄우는 안내(src/lib/auth/session-lost.ts).
 * 기록은 이 기기에 남아 있으니, 다시 로그인하면 화면이 처음 뜰 때 서버로 보낸다
 */
export function SessionLostNotice() {
  const lost = useSyncExternalStore(
    sessionWatch.subscribe,
    sessionWatch.isLost,
    serverSnapshot,
  );
  if (!lost) return null;
  // 로그인 화면은 새로 불러와야(페이지 전체 이동) 다시 로그인한 뒤 남은 기록을 보내는 흐름이 처음부터 돈다
  const href = loginAgainHref(
    window.location.pathname + window.location.search,
  );
  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <div className="flex w-full max-w-2xl flex-col gap-3 rounded-2xl border border-accent bg-bg-raised p-4 text-sm text-ink shadow-lg sm:flex-row sm:items-center">
        <p className="flex-1">
          로그인이 풀렸어요. 다시 로그인하면 이 기기에 남은 기록이 서버로
          올라가요.
        </p>
        <a
          href={href}
          className="shrink-0 rounded-xl bg-accent px-4 py-2 text-center font-medium text-white active:opacity-80"
        >
          다시 로그인
        </a>
      </div>
    </div>
  );
}
