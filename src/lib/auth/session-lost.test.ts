import { describe, expect, it } from "vitest";
import {
  clearAdminHintCookie,
  createSessionWatch,
  loginAgainHref,
} from "./session-lost";

/** 표시 쿠키를 가진(또는 안 가진) 브라우저 흉내. 지운 횟수와 알림 횟수를 센다 */
function browserWith(hint: boolean) {
  const env = {
    hint,
    cleared: 0,
    stored: false,
    hasHint: () => env.hint,
    clearHint: () => {
      env.cleared += 1;
      env.hint = false;
    },
    remembered: {
      get: () => env.stored,
      set: (on: boolean) => {
        env.stored = on;
      },
    },
  };
  return env;
}

/** 같은 브라우저에서 화면을 새로 연 것: 쿠키·저장소는 그대로, 화면 안 상태는 새로 */
function openPage(env: ReturnType<typeof browserWith>) {
  return createSessionWatch(env);
}

function watchWith(hint: boolean) {
  const env = browserWith(hint);
  const watch = openPage(env);
  let notified = 0;
  watch.subscribe(() => {
    notified += 1;
  });
  return { env, watch, notified: () => notified };
}

describe("createSessionWatch", () => {
  it("로그인된 줄 알던 브라우저가 401을 받으면 표시 쿠키를 지우고 한 번 알린다", () => {
    const { env, watch, notified } = watchWith(true);
    expect(watch.report(401)).toBe(true);
    expect(watch.isLost()).toBe(true);
    expect(env.cleared).toBe(1);
    expect(notified()).toBe(1);
  });

  it("401을 여러 번 받아도 안내는 한 번만 알린다", () => {
    const { env, watch, notified } = watchWith(true);
    watch.report(401);
    expect(watch.report(401)).toBe(true);
    watch.report(401);
    expect(env.cleared).toBe(1);
    expect(notified()).toBe(1);
  });

  it("처음부터 방문자가 받은 401은 로그인 풀림이 아니다", () => {
    const { env, watch, notified } = watchWith(false);
    expect(watch.report(401)).toBe(false);
    expect(watch.isLost()).toBe(false);
    expect(env.cleared).toBe(0);
    expect(notified()).toBe(0);
  });

  it.each([200, 403, 429, 500, 503])(
    "%i는 로그인 풀림으로 다루지 않는다",
    (status) => {
      const { env, watch } = watchWith(true);
      expect(watch.report(status)).toBe(false);
      expect(watch.isLost()).toBe(false);
      expect(env.cleared).toBe(0);
    },
  );

  it("401을 받은 화면에서 다른 화면으로 넘어가도 다시 로그인할 때까지 로그인 풀림이 이어진다", () => {
    const { env, watch } = watchWith(true);
    watch.report(401);
    const next = openPage(env);
    expect(next.isLost()).toBe(true);
    // 새 화면에서 또 401을 받아도 풀림으로 본다(표시 쿠키가 이미 없어도)
    expect(next.report(401)).toBe(true);
  });

  it("다시 로그인한 뒤 연 화면은 로그인 풀림이 아니고 남겨 둔 표시도 지운다", () => {
    const { env, watch } = watchWith(true);
    watch.report(401);
    env.hint = true; // 로그인 화면이 표시 쿠키를 다시 준다
    expect(openPage(env).isLost()).toBe(false);
    expect(env.stored).toBe(false);
  });

  it("처음부터 방문자인 브라우저는 화면을 새로 열어도 로그인 풀림이 아니다", () => {
    const env = browserWith(false);
    openPage(env).report(401);
    expect(openPage(env).isLost()).toBe(false);
  });

  it("구독을 끊으면 더 알리지 않는다", () => {
    const watch = openPage(browserWith(true));
    let notified = 0;
    const off = watch.subscribe(() => {
      notified += 1;
    });
    off();
    watch.report(401);
    expect(notified).toBe(0);
  });
});

describe("clearAdminHintCookie", () => {
  it("로그인 때와 같은 Path로 표시 쿠키를 바로 끝낸다", () => {
    expect(clearAdminHintCookie(false)).toBe(
      "sj_admin=; Path=/; Max-Age=0; SameSite=Lax",
    );
  });

  it("https에서는 Secure를 붙인다", () => {
    expect(clearAdminHintCookie(true)).toBe(
      "sj_admin=; Path=/; Max-Age=0; SameSite=Lax; Secure",
    );
  });
});

describe("loginAgainHref", () => {
  it("지금 화면 주소를 next로 담는다", () => {
    expect(loginAgainHref("/ilmuta/3?step=writing")).toBe(
      "/login?next=%2Filmuta%2F3%3Fstep%3Dwriting",
    );
  });

  it("다른 사이트로 가는 주소는 첫 화면으로 바꾼다", () => {
    expect(loginAgainHref("//evil.example")).toBe("/login?next=%2F");
  });
});
