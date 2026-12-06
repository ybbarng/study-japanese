import { ADMIN_HINT_COOKIE, hasAdminHint } from "./hint";
import { safeNextPath } from "./safe-next";

// 로그인이 풀린 것을 화면이 알아채는 곳. 서명 키가 바뀌거나 세션이 끝나면 서버는 쓰기 요청에 401을 주는데,
// 화면용 표시 쿠키(sj_admin)는 남아 있어 여전히 로그인된 것처럼 보인다. 쓰기 요청을 보내는 곳은 받은 상태 코드를
// 여기 알리고(reportAuthStatus), 401이면 표시 쿠키를 지우고 안내를 띄운다(SessionLostNotice).
// 기록(대기열·상태 문서)은 지우지 않는다. 다시 로그인하면 화면이 처음 뜰 때 남은 기록을 보낸다.

const LOST_KEY = "sj-session-lost";

/** 표시 쿠키를 지우는 document.cookie 값. 로그인 때와 같은 Path여야 지워진다 */
export function clearAdminHintCookie(secure: boolean): string {
  return `${ADMIN_HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/** 다시 로그인하고 지금 화면으로 돌아오는 주소 */
export function loginAgainHref(pathAndSearch: string): string {
  return `/login?next=${encodeURIComponent(safeNextPath(pathAndSearch))}`;
}

export interface SessionWatch {
  /**
   * 쓰기 요청이 받은 상태 코드를 알린다. 로그인된 줄 알고 보낸 요청이 401을 받았으면 로그인이 풀린 것으로 보고
   * true를 돌려준다. 429·503 같은 다른 실패는 로그인과 무관하다
   */
  report(status: number): boolean;
  isLost(): boolean;
  subscribe(listener: () => void): () => void;
}

export function createSessionWatch(env: {
  hasHint(): boolean;
  clearHint(): void;
  /**
   * 로그인이 풀렸다는 표시를 화면 이동 너머로 남기는 곳(브라우저에서는 localStorage).
   * 401을 받은 화면이 표시 쿠키를 지운 직후 다른 화면으로 넘어가면, 새 화면은 표시 쿠키가 없어
   * 처음부터 방문자인 것과 구별하지 못한다. 그래서 다시 로그인할 때까지 이 표시로 안내를 이어 띄운다
   */
  remembered: { get(): boolean; set(on: boolean): void };
}): SessionWatch {
  let lost = false;
  const listeners = new Set<() => void>();
  const isLost = () => {
    if (lost) return true;
    if (!env.remembered.get()) return false;
    // 표시 쿠키가 다시 있으면 그사이 다시 로그인한 것이다
    if (env.hasHint()) {
      env.remembered.set(false);
      return false;
    }
    lost = true;
    return true;
  };
  return {
    report(status) {
      if (status !== 401) return false;
      if (isLost()) return true;
      // 표시가 없으면 처음부터 방문자다. 방문자가 받은 401은 로그인이 풀린 것이 아니다
      if (!env.hasHint()) return false;
      lost = true;
      env.clearHint();
      env.remembered.set(true);
      for (const l of listeners) l();
      return true;
    },
    isLost,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** 이 브라우저의 감시자(한 화면에 하나라 안내가 여러 번 쌓이지 않는다) */
export const sessionWatch = createSessionWatch({
  hasHint: () =>
    typeof document !== "undefined" && hasAdminHint(document.cookie),
  clearHint: () => {
    // biome-ignore lint/suspicious/noDocumentCookie: 화면용 표시 쿠키만 지운다(로그인 쿠키는 httpOnly)
    document.cookie = clearAdminHintCookie(location.protocol === "https:");
  },
  remembered: {
    get: () => {
      try {
        return localStorage.getItem(LOST_KEY) === "1";
      } catch {
        return false;
      }
    },
    set: (on) => {
      try {
        if (on) localStorage.setItem(LOST_KEY, "1");
        else localStorage.removeItem(LOST_KEY);
      } catch {
        // 저장소를 못 쓰면 이 화면에서만 안내한다
      }
    },
  },
});

/** 쓰기 요청을 보낸 곳이 받은 상태 코드를 알린다. 로그인이 풀렸으면 true */
export function reportAuthStatus(status: number): boolean {
  return sessionWatch.report(status);
}
