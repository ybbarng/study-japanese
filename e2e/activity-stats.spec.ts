import { expect, type Page, test } from "@playwright/test";
import type { ActivityEvent } from "@/lib/activity/schema";
import { login } from "./helpers/auth";
import { runLessonDay } from "./helpers/kana-day";
import { answerQuiz } from "./helpers/kana-lesson";

// 활동 기록과 통계 화면: 관리자가 가나 레슨·강 화면 구역을 하면 서버 activity_events에 줄이 쌓이고
// (끊긴 동안 모았다가 다시 보내도 한 번만), 방문자 활동은 남지 않으며, /stats에 그 숫자가 보인다.
// 같은 서버에서 다른 시험이 함께 돌아 줄 수가 늘 수 있으므로, 숫자는 이 시험이 남긴 줄(시각·clientId)로
// 보거나 화면을 열기 앞뒤 서버 값 사이에 드는지로 본다.

const QUEUE = "sj-activity-queue";

function isActivityPost(url: string, method: string) {
  return new URL(url).pathname === "/api/activity" && method === "POST";
}

/** 앱을 숨긴 것처럼 visibilitychange를 보낸다(활동 기록은 숨길 때 머문 구간을 남기고 바로 보낸다) */
async function setVisibility(page: Page, state: "hidden" | "visible") {
  await page.evaluate((s) => {
    Object.defineProperty(document, "visibilityState", {
      value: s,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** 숨겨서 모아 둔 기록을 보내고, 서버가 받을 때까지 기다린다 */
async function hideAndFlush(page: Page) {
  const sent = page.waitForResponse((r) =>
    isActivityPost(r.url(), r.request().method()),
  );
  await setVisibility(page, "hidden");
  const res = await sent;
  expect(res.status()).toBe(200);
  await setVisibility(page, "visible");
}

async function serverEvents(page: Page): Promise<ActivityEvent[]> {
  const res = await page.request.get("/api/export");
  expect(res.status()).toBe(200);
  return ((await res.json()) as { activityEvents: ActivityEvent[] })
    .activityEvents;
}

async function queue(page: Page): Promise<ActivityEvent[]> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "[]"),
    QUEUE,
  );
}

test("관리자가 가나 레슨 하나를 끝내면 시작·단계·답·끝 줄이 쌓이고, 끊긴 동안 모은 줄은 다시 연결될 때 한 번만 들어간다", async ({
  page,
  context,
}) => {
  test.slow();
  const since = Date.now() - 1000;
  // 화면이 뜨는 도중에 끼우면 그 화면이 머문 시각을 0으로 잰다. 로그인하기 전에 끼운다
  await page.clock.install();
  await login(page, "/kana");
  await page.goto("/kana/lesson/d01");
  await runLessonDay(page, "1일째 끝!");
  await hideAndFlush(page);

  const mine = (await serverEvents(page)).filter(
    (e) => e.area === "kana" && e.at >= since,
  );
  const lesson = mine.filter((e) => e.kind === "lesson" && e.item === "d01");
  expect(lesson.map((e) => e.data?.phase).sort()).toEqual(["done", "start"]);
  expect(lesson.find((e) => e.data?.phase === "done")?.ms).toBeGreaterThan(0);
  const answers = mine.filter((e) => e.kind === "answer");
  expect(answers.length).toBeGreaterThanOrEqual(5);
  // 글자 문제는 카드 id, 입력 단계는 "type"(낱말 글은 보내지 않는다)
  expect(answers.every((e) => /^((hira|kata):|type$)/.test(e.item))).toBe(true);
  expect(answers.some((e) => e.item === "type")).toBe(true);
  // 알아보기 단계에 머문 시간
  const quizStep = mine.filter(
    (e) => e.kind === "step" && e.item === "d01:quiz",
  );
  expect(quizStep.length).toBeGreaterThanOrEqual(1);
  expect(quizStep[0].ms).toBeGreaterThanOrEqual(2000);

  // 끊긴 채로 화면에 머문 구간을 남긴다: 보내기가 실패해 폰에 남는다
  await context.setOffline(true);
  await page.clock.runFor(3000);
  await setVisibility(page, "hidden");
  await expect.poll(async () => (await queue(page)).length).toBeGreaterThan(0);
  const waiting = await queue(page);
  await setVisibility(page, "visible");

  // 다시 연결되면 보내고, 받은 것은 폰에서 지운다
  const resent = page.waitForResponse(
    (r) => isActivityPost(r.url(), r.request().method()) && r.status() === 200,
  );
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await resent;
  await expect.poll(async () => (await queue(page)).length).toBe(0);

  const ids = new Set(waiting.map((e) => e.clientId));
  const onServer = (await serverEvents(page)).filter((e) =>
    ids.has(e.clientId),
  );
  expect(onServer).toHaveLength(ids.size);
  // 같은 줄을 또 보내도 더해지지 않는다
  const again = await page.request.post("/api/activity", {
    data: { events: waiting },
  });
  expect(await again.json()).toEqual({ added: 0 });
});

test("관리자가 강 화면 구역을 옮기면 앞 구역에 머문 시간이 쌓이고, 통계 화면 구역 시간과 가나 푼 문제 수에 보인다", async ({
  page,
}) => {
  const since = Date.now() - 1000;
  await login(page, "/ilmuta/3");
  const steps = page.locator('nav[aria-label="학습 단계"] [data-step]');
  const first = await steps.first().getAttribute("data-step");
  // 첫 구역을 2초 넘게 본 뒤 둘째 구역으로 간다
  await page.waitForTimeout(2300);
  await steps.nth(1).click();
  await hideAndFlush(page);

  const step = (await serverEvents(page)).find(
    (e) =>
      e.kind === "step" &&
      e.area === "ilmuta" &&
      e.item === `L3:${first}` &&
      e.at >= since,
  );
  expect(step?.ms).toBeGreaterThanOrEqual(2000);

  // 통계 화면: 서버가 센 가나 답 수가 화면을 연 앞뒤 사이에 든다
  const countKanaAnswers = async () =>
    (await serverEvents(page)).filter(
      (e) => e.kind === "answer" && e.area === "kana",
    ).length;
  const before = await countKanaAnswers();
  await page.goto("/stats");
  const shown = Number(
    await page.locator('[data-stat="kana-answers"]').textContent(),
  );
  const after = await countKanaAnswers();
  expect(shown).toBeGreaterThanOrEqual(before);
  expect(shown).toBeLessThanOrEqual(after);
  // 강 화면 구역 시간 목록에 그 구역이 있다
  const row = page.locator(`[data-step-list="ilmuta"] [data-step="${first}"]`);
  await expect(row).toBeVisible();
  expect(Number(await row.getAttribute("data-step-ms"))).toBeGreaterThanOrEqual(
    step?.ms ?? 0,
  );
});

test("통계 달력: 넣은 날의 화면 시간(45분)이 그날 칸을 셋째 단계로 칠하고, 방문자에게도 보인다", async ({
  page,
  browser,
}) => {
  await login(page, "/");
  // 다른 시험이 기록을 넣지 않는 지난 날(80일 전 낮 12시, 한국 날짜)
  const day = new Date(Date.now() - 80 * 86_400_000 + 9 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  const at = Date.parse(`${day}T12:00:00+09:00`);
  const res = await page.request.post("/api/activity", {
    data: {
      events: [
        {
          clientId: `e2e-heat-${test.info().project.name}`,
          at,
          kind: "screen",
          area: "kana",
          item: "/kana",
          ms: 45 * 60_000,
          ok: null,
          data: null,
        },
      ],
    },
  });
  expect(res.status()).toBe(200);

  const visitor = await browser.newContext();
  try {
    const v = await visitor.newPage();
    await v.goto("/stats");
    const cell = v.locator(`svg:visible rect[data-day="${day}"]`);
    await expect(cell).toHaveCount(1);
    expect(
      Number(await cell.getAttribute("data-level")),
    ).toBeGreaterThanOrEqual(3);
  } finally {
    await visitor.close();
  }
});

test("방문자가 가나 문제를 풀어도 활동 기록을 보내지 않고 폰에도 쌓지 않는다", async ({
  browser,
}) => {
  const visitor = await browser.newContext();
  try {
    const v = await visitor.newPage();
    const posts: string[] = [];
    v.on("request", (r) => {
      if (isActivityPost(r.url(), r.method())) posts.push(r.url());
    });
    await v.clock.install();
    await v.goto("/kana/lesson/d01");
    const main = v.locator("main");
    // 소개를 넘기고 알아보기 문제를 둘 푼다
    for (let i = 0; i < 60; i++) {
      if (
        await main
          .locator("button.h-24:not([disabled]):not([aria-label])")
          .count()
      )
        break;
      const next = main
        .locator("button:not([disabled])")
        .filter({ hasText: /^(다음|연습)/ });
      if (await next.count()) await next.first().click();
      else await v.clock.runFor(100);
    }
    for (let i = 0; i < 2; i++) {
      await answerQuiz(v);
      await v.clock.runFor(700);
    }
    await v.clock.runFor(5000);
    await setVisibility(v, "hidden");
    await v.clock.runFor(1000);
    expect(await queue(v)).toEqual([]);
    expect(posts).toEqual([]);
  } finally {
    await visitor.close();
  }
});
