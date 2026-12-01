import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { LESSONS } from "@/lib/kana/lessons";
import { KANA_AUDIO } from "@/lib/offline/kana-pack";
import { traceGuide } from "./helpers/strokes";

// 가나 화면 받아 두기: 가나 화면을 열면 저절로 받아 두고, 끊겨도 가나 홈·레슨·복습·써 보기가 열리고 소리가 난다.

async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
}

/** 가나 화면을 열고 저절로 받아 두기가 끝날 때까지 기다린다(기기에 받은 기록이 남는다) */
async function openKanaAndWaitSaved(page: Page) {
  await page.goto("/kana");
  await waitForServiceWorker(page);
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("sj-offline") ?? "{}").state?.kana
        ?.savedAt > 0,
    undefined,
    { timeout: 30_000 },
  );
}

async function goOffline(page: Page, context: BrowserContext) {
  // 브라우저 HTTP 캐시가 대신 내주지 않게 비워, 앱이 넣은 Cache Storage에서만 나오는지 본다
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.clearBrowserCache");
  await context.setOffline(true);
}

/** 가나 소리 파일을 끝까지 재생하면 "ended" */
function playKana(page: Page, url: string) {
  return page.evaluate(
    (src) =>
      new Promise<string>((resolve) => {
        const audio = new Audio(src);
        audio.onended = () => resolve("ended");
        audio.onerror = () => resolve("error");
        audio.play().catch((e: Error) => resolve(`rejected ${e.name}`));
      }),
    url,
  );
}

test.afterEach(async ({ context }) => {
  await context.setOffline(false);
});

test("가나 화면을 열면 저절로 받아 두어, 끊겨도 가나 홈·레슨·복습·써 보기가 열리고 소리가 난다", async ({
  page,
  context,
}) => {
  test.slow();
  await openKanaAndWaitSaved(page);
  await goOffline(page, context);

  // 끊긴 것이 service worker에도 걸렸는지: 받아 두지 않은 화면은 안내가 뜬다
  expect((await page.goto("/ilmuta/3"))?.status()).toBe(503);

  const failed: string[] = [];
  page.on("requestfailed", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/_next/") || u.pathname.startsWith("/media/"))
      failed.push(u.pathname);
  });

  await page.goto("/kana");
  await expect(page.locator('a[href="/kana/review"]')).toBeVisible();

  const lesson = LESSONS[0];
  await page.goto(`/kana/lesson/${lesson.id}`);
  await expect(page.locator("body")).toContainText(lesson.title);
  await expect(page.locator("[data-offline-fallback]")).toHaveCount(0);

  await page.goto("/kana/review");
  await expect(page.locator("[data-offline-fallback]")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // 써 보기: 획 데이터(쓸 때 불러오는 덩어리)도 받아 두어 본보기가 그려지고, 따라 쓰면 통과한다
  await page.goto("/kana/write");
  await expect(page.locator("svg[data-stroke-guide]")).toBeVisible();
  await traceGuide(page, page.getByLabel(/써 보기 칸$/));
  await expect(
    page.getByText("다 썼어요! 획순·방향 모두 맞았어요."),
  ).toBeVisible();
  // 가타카나 획 데이터도 받아 두었다
  await page.getByRole("tab", { name: "가타카나" }).click();
  await expect(
    page.locator('svg[data-stroke-guide="ア"] path[data-stroke]').first(),
  ).toBeAttached();

  // 소리: 받아 둔 가나 소리 71개 모두 service worker가 내주고, 실제로 재생된다
  const statuses = await page.evaluate(
    (urls) =>
      Promise.all(
        urls.map((u) =>
          fetch(u).then(
            (r) => r.status,
            () => 0,
          ),
        ),
      ),
    [...KANA_AUDIO],
  );
  expect(statuses.filter((s) => s !== 200)).toEqual([]);
  expect(await playKana(page, KANA_AUDIO[0])).toBe("ended");

  expect(failed).toEqual([]);
});

test("가나 화면을 받아 두지 않고 끊기면 강과 같은 꼴의 안내가 뜬다", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await waitForServiceWorker(page);
  await goOffline(page, context);

  const response = await page.goto("/kana/write");
  expect(response?.status()).toBe(503);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "가나 화면은 받아 두지 않았습니다",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "받아 둔 강 목록" }),
  ).toBeVisible();
});

test("받아 둔 강 목록에 가나 화면과 크기가 보이고, 지우면 소리까지 지워지고 저절로 받기가 꺼지며, 받기로 다시 받는다", async ({
  page,
}) => {
  test.slow();
  await openKanaAndWaitSaved(page);
  await page.goto("/offline");
  const row = page.getByRole("region", { name: "가나 화면 받아 두기" });
  await expect(row).toContainText(/받아 둠 · 화면·소리 \d/);

  await row.getByRole("button", { name: "가나 화면 지우기" }).click();
  await expect(row).toContainText("받지 않음");
  const audioLeft = await page.evaluate(
    (url) =>
      caches.open("sj-audio-v1").then((c) => c.match(url).then((r) => !!r)),
    KANA_AUDIO[0],
  );
  expect(audioLeft).toBe(false);

  // 지우면 저절로 받기가 꺼져, 가나 화면을 다시 열어도 받지 않는다(지운 사람의 뜻을 따른다)
  const auto = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("sj-offline") ?? "{}").state?.kanaAuto,
  );
  expect(auto).toBe(false);

  // 받기를 누르면 다시 받고 저절로 받기도 다시 켜진다
  await row.getByRole("button", { name: "받기" }).click();
  await expect(row).toContainText(/받아 둠 · 화면·소리 \d/, {
    timeout: 30_000,
  });
});
