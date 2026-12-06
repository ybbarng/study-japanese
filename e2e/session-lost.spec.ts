import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import type { ActivityEvent } from "@/lib/activity/schema";
import { E2E_PASSWORD, login } from "./helpers/auth";

// 로그인이 풀렸을 때(서명 키가 바뀌었거나 세션이 끝남) 쓰기 요청이 401을 받으면, 화면이 그것을 알아채
// "로그인이 풀렸어요" 안내를 한 번 띄우고, 이 기기에 남은 기록은 지우지 않았다가 다시 로그인하면 올린다.
// 기록은 활동 기록 대기열(sj-activity-queue)로 본다. 사이트 틀이 화면을 열 때마다 그 대기열을 보낸다.
// 다른 시험의 통계와 섞이지 않게 기록 시각을 오래전(2026-01-01)으로 두고 clientId로 찾는다.

const QUEUE = "sj-activity-queue";
const NOTICE = "로그인이 풀렸어요";

function pendingEvent(clientId: string): ActivityEvent {
  return {
    clientId,
    at: Date.UTC(2026, 0, 1),
    kind: "screen",
    area: "kana",
    item: "/kana/session-lost",
    ms: 1000,
    ok: null,
    data: null,
  };
}

function activityPost(page: Page) {
  return page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/activity" &&
      r.request().method() === "POST",
  );
}

async function queuedIds(page: Page): Promise<string[]> {
  return page.evaluate(
    (key) =>
      (
        JSON.parse(localStorage.getItem(key) ?? "[]") as { clientId: string }[]
      ).map((e) => e.clientId),
    QUEUE,
  );
}

async function enqueue(page: Page, event: ActivityEvent) {
  await page.evaluate(
    ([key, e]) => {
      const q = JSON.parse(localStorage.getItem(key) ?? "[]");
      localStorage.setItem(key, JSON.stringify([...q, e]));
    },
    [QUEUE, event] as const,
  );
}

async function cookieValue(context: BrowserContext, name: string) {
  return (await context.cookies()).find((c) => c.name === name)?.value;
}

const BREAKS = {
  "로그인 쿠키를 지운": async (context: BrowserContext) => {
    await context.clearCookies({ name: "sj_session" });
  },
  "로그인 쿠키 서명이 맞지 않는": async (context: BrowserContext) => {
    const session = (await context.cookies()).find(
      (c) => c.name === "sj_session",
    );
    if (!session) throw new Error("로그인 쿠키가 없다");
    // 서명 키가 바뀐 것과 같다: 서버가 이 값을 믿지 않는다
    await context.addCookies([{ ...session, value: `${session.value}x` }]);
  },
} as const;

for (const [n, [how, breakSession]] of Object.entries(BREAKS).entries()) {
  test(`${how} 채 기록을 보내면 401을 알아채 안내를 한 번 띄우고, 다시 로그인하면 남은 기록이 서버로 올라간다`, async ({
    page,
    context,
  }, testInfo) => {
    const id = `e2e-lost-${testInfo.project.name}-${n}`;
    await login(page, "/");
    await breakSession(context);
    await enqueue(page, pendingEvent(id));

    // 화면을 열면 사이트 틀이 대기열을 보내고 401을 받는다
    const rejected = activityPost(page);
    await page.goto("/");
    expect((await rejected).status()).toBe(401);

    const notice = page.getByRole("alert").filter({ hasText: NOTICE });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "다시 로그인하면 이 기기에 남은 기록이 서버로 올라가요",
    );
    expect(await cookieValue(context, "sj_admin")).toBeUndefined();
    expect(await queuedIds(page)).toContain(id);

    // 다시 연결되어 한 번 더 보내도(또 401) 안내는 쌓이지 않는다
    const again = activityPost(page);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    expect((await again).status()).toBe(401);
    await expect(page.getByText(NOTICE)).toHaveCount(1);

    await notice.getByRole("link", { name: "다시 로그인" }).click();
    await expect(page).toHaveURL("/login?next=%2F");
    const accepted = activityPost(page);
    await page.getByPlaceholder("암호").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "들어가기" }).click();
    await page.waitForURL((url) => url.pathname === "/");
    expect((await accepted).status()).toBe(200);

    await expect(page.getByText(NOTICE)).toHaveCount(0);
    await expect.poll(() => queuedIds(page)).not.toContain(id);
    const exported = await page.request.get("/api/export");
    const onServer = (
      (await exported.json()) as { activityEvents: ActivityEvent[] }
    ).activityEvents.filter((e) => e.clientId === id);
    expect(onServer.map((e) => e.item)).toEqual(["/kana/session-lost"]);
  });
}

test("401을 받은 화면에서 다른 화면으로 넘어가도 다시 로그인할 때까지 안내가 남는다", async ({
  page,
  context,
}, testInfo) => {
  await login(page, "/");
  await context.clearCookies({ name: "sj_session" });
  await enqueue(page, pendingEvent(`e2e-lost-move-${testInfo.project.name}`));

  // 지금 화면이 대기열을 보내 401을 받고 안내를 띄운다
  const rejected = activityPost(page);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  expect((await rejected).status()).toBe(401);
  await expect(page.getByText(NOTICE)).toHaveCount(1);
  expect(await cookieValue(context, "sj_admin")).toBeUndefined();

  // 표시 쿠키가 지워진 뒤 연 화면도 방문자로 오해하지 않고 안내를 띄운다
  await page.goto("/kana");
  await expect(page.getByText(NOTICE)).toHaveCount(1);
});

test("처음부터 로그인하지 않은 방문자가 401을 받으면 로그인 풀림 안내를 띄우지 않는다", async ({
  page,
}) => {
  await page.goto("/login");
  await enqueue(page, pendingEvent("e2e-lost-visitor-0001"));
  const rejected = activityPost(page);
  await page.goto("/");
  expect((await rejected).status()).toBe(401);
  // 앞 응답을 화면이 다 처리한 뒤에 보도록 한 번 더 보내고 그 응답까지 기다린다
  const again = activityPost(page);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  expect((await again).status()).toBe(401);
  await expect(page.getByText(NOTICE)).toHaveCount(0);
});
