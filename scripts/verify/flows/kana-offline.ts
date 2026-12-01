// 가나 화면 받아 두기 확인: 가나 화면을 열면 저절로 받아 두고, 통신이 끊겨도 가나 홈·레슨·복습·써 보기가
// 열리고 소리가 나는지. 받지 않았으면 강과 같은 꼴의 안내가 뜨는지. 받은 크기도 잰다.
// 지도: .claude/skills/verify-app/maps/kana-offline.md
// 로그인하지 않은 방문자로 쓴다(받은 것·진도는 이 브라우저에만 남고 서버에 쓰지 않는다).

import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { LESSONS } from "@/lib/kana/lessons";
import { KANA_AUDIO } from "@/lib/offline/kana-pack";
import { traceGuide } from "../../../e2e/helpers/strokes";
import type { Evidence } from "../evidence";

const SAVE_TIMEOUT_MS = 60_000;

/**
 * 캐시·파일 갈래(빌드 파일은 js·css·woff2로 나눔)마다 파일 수와 바이트.
 * 새 칸이라 가나를 받으며 담긴 것만 있다
 */
function cacheSizes(page: Page) {
  return page.evaluate(async () => {
    const out: Record<string, { files: number; bytes: number }> = {};
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        if (!res) continue;
        const ext = new URL(req.url).pathname.match(/\.(js|css|woff2)$/)?.[1];
        const key = name === "sj-static-v1" && ext ? `${name} ${ext}` : name;
        out[key] ??= { files: 0, bytes: 0 };
        out[key].files += 1;
        out[key].bytes += (await res.blob()).size;
      }
    }
    return out;
  });
}

const kb = (n: number) => `${Math.round(n / 1024)}KB`;

export async function kanaOfflineFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
}) {
  const { browser, contextOptions, ev, view } = opts;
  const flow = "kana-offline";
  const tag = `${view}-kana-offline`;

  // 1. 가나 화면을 열면 저절로 받아 둔다
  const ctx = await browser.newContext(contextOptions);
  const page = await ctx.newPage();
  try {
    await page.goto("/kana");
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, {
      timeout: 20_000,
    });
    const started = Date.now();
    const saved = await page
      .waitForFunction(
        () =>
          JSON.parse(localStorage.getItem("sj-offline") ?? "{}").state?.kana
            ?.savedAt > 0,
        undefined,
        { timeout: SAVE_TIMEOUT_MS },
      )
      .then(
        () => true,
        () => false,
      );
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    const sizes = await cacheSizes(page);
    const total = Object.values(sizes).reduce((n, s) => n + s.bytes, 0);
    ev.log("kana-offline-sizes", { view, sizes, total });
    await page.goto("/offline");
    const row = page.getByRole("region", { name: "가나 화면 받아 두기" });
    // 줄은 먼저 "…"로 뜨고 캐시를 센 뒤 크기로 바뀐다
    await row
      .filter({ hasText: /받아 둠 · 화면·소리 \d|일부만|받지 않음|멈춤|못했/ })
      .waitFor({ timeout: 10_000 })
      .catch(() => {});
    const rowText = ((await row.textContent().catch(() => "")) ?? "").trim();
    ev.check({
      flow,
      view,
      name: "가나 화면을 열면 저절로 받아 둠",
      ok: saved && /받아 둠 · 화면·소리 \d/.test(rowText),
      detail: `${seconds}초, 목록 줄: ${rowText}. 캐시 합계 ${kb(total)} (${Object.entries(
        sizes,
      )
        .map(([k, s]) => `${k} ${s.files}개 ${kb(s.bytes)}`)
        .join(", ")})`,
      shot: await ev.shot(page, `${tag}-1-saved-list`),
    });
    if (!saved) return;

    // 2. 끊는다. 브라우저 HTTP 캐시가 대신 내주지 않게 비운다
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await ctx.setOffline(true);
    const failed: string[] = [];
    page.on("requestfailed", (r) => {
      const p = new URL(r.url()).pathname;
      if (p.startsWith("/_next/") || p.startsWith("/media/")) failed.push(p);
    });

    const opens = async (url: string, name: string, shot: string) => {
      const res = await page.goto(url);
      await page.waitForTimeout(500);
      const fallback = await page.locator("[data-offline-fallback]").count();
      ev.check({
        flow,
        view,
        name,
        ok: res?.status() === 200 && fallback === 0,
        detail: `상태 ${res?.status()}, 안내 화면 ${fallback ? "뜸" : "없음"}`,
        shot: await ev.shot(page, `${tag}-${shot}`),
      });
    };
    await opens("/kana", "끊겨도 가나 홈이 열림", "2-home");
    await opens(
      `/kana/lesson/${LESSONS[0].id}`,
      "끊겨도 첫 레슨이 열림",
      "3-lesson",
    );
    await opens(
      `/kana/lesson/${LESSONS[LESSONS.length - 1].id}`,
      "끊겨도 마지막 레슨이 열림",
      "4-lesson-last",
    );
    await opens("/kana/review", "끊겨도 복습이 열림", "5-review");

    // 써 보기: 획 데이터 덩어리까지 받아 두어 본보기가 그려지고 따라 쓰면 통과
    await page.goto("/kana/write");
    const guide = await page
      .locator("svg[data-stroke-guide] path[data-stroke]")
      .first()
      .waitFor({ state: "attached", timeout: 15_000 })
      .then(
        () => true,
        () => false,
      );
    let feedback = "";
    if (guide) {
      await traceGuide(page, page.getByLabel(/써 보기 칸$/));
      feedback = (
        (await page
          .locator('p[aria-live="polite"]')
          .locator("visible=true")
          .first()
          .textContent()) ?? ""
      ).trim();
    }
    ev.check({
      flow,
      view,
      name: "끊겨도 써 보기 본보기가 그려지고 따라 쓰면 통과",
      ok: guide && feedback.startsWith("다 썼어요"),
      detail: `본보기 ${guide ? "있음" : "없음"}, 안내: ${feedback}`,
      shot: await ev.shot(page, `${tag}-6-write`),
    });
    await page.getByRole("tab", { name: "가타카나" }).click();
    // 히라가나 본보기가 남아 있으면 그것을 잡으므로, 본보기 글자가 ア로 바뀐 것을 기다린다
    const kata = await page
      .locator('svg[data-stroke-guide="ア"] path[data-stroke]')
      .first()
      .waitFor({ state: "attached", timeout: 15_000 })
      .then(
        () => true,
        () => false,
      );
    ev.check({
      flow,
      view,
      name: "끊겨도 가타카나 본보기가 그려짐",
      ok: kata,
      detail: `본보기 ${kata ? "있음" : "없음"}`,
      shot: await ev.shot(page, `${tag}-7-write-kata`),
    });

    // 소리: 71개 모두 service worker가 내주고, 하나를 끝까지 재생한다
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
    const ok200 = statuses.filter((s) => s === 200).length;
    const played = await page.evaluate(
      (src) =>
        new Promise<string>((resolve) => {
          const audio = new Audio(src);
          let at = 0;
          audio.ontimeupdate = () => {
            at = audio.currentTime;
          };
          audio.onended = () => resolve(`끝까지 재생(${at.toFixed(2)}초)`);
          audio.onerror = () => resolve("오류");
          audio.play().catch((e: Error) => resolve(`재생 거부 ${e.name}`));
          setTimeout(
            () => resolve(`10초 안에 안 끝남(${at.toFixed(2)}초)`),
            10_000,
          );
        }),
      KANA_AUDIO[0],
    );
    ev.check({
      flow,
      view,
      name: "끊겨도 가나 소리가 남",
      ok: ok200 === KANA_AUDIO.length && played.startsWith("끝까지"),
      detail: `소리 파일 ${ok200}/${KANA_AUDIO.length}개 받음, 첫 소리: ${played}`,
    });
    ev.check({
      flow,
      view,
      name: "끊긴 동안 빌드 파일·소리 요청 실패 없음",
      ok: failed.length === 0,
      detail: failed.length ? failed.slice(0, 5).join(", ") : "0건",
    });
  } finally {
    await ctx.setOffline(false).catch(() => {});
    await ctx.close();
  }

  // 3. 받지 않은 채 끊기면 강과 같은 꼴의 안내
  const fresh = await browser.newContext(contextOptions);
  const p2 = await fresh.newPage();
  try {
    await p2.goto("/");
    await p2.waitForFunction(() => !!navigator.serviceWorker?.controller, {
      timeout: 20_000,
    });
    await fresh.setOffline(true);
    const res = await p2.goto("/kana/write");
    const heading = (
      (await p2
        .locator("h1")
        .first()
        .textContent()
        .catch(() => "")) ?? ""
    ).trim();
    ev.check({
      flow,
      view,
      name: "받지 않은 채 끊기면 가나 안내가 뜸",
      ok:
        res?.status() === 503 && heading === "가나 화면은 받아 두지 않았습니다",
      detail: `상태 ${res?.status()}, 제목: ${heading}`,
      shot: await ev.shot(p2, `${tag}-8-unsaved`),
    });
  } finally {
    await fresh.setOffline(false).catch(() => {});
    await fresh.close();
  }
}
