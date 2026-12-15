// 아래쪽 겹침 확인: 떠 있는 것(재생 막대·붙박이 줄)이 단추·글을 가리는 화면이 없는지 본다.
// 지도: .claude/skills/verify-app/maps/overlap.md
// 재생 막대가 있을 때·없을 때, 보통 높이와 낮은 높이에서 주요 화면과 가나 하루 레슨 두 날을 끝까지 돈다.
// 판정 줄에는 가려진 글을 넣지 않는다(교재 글일 수 있다. events.jsonl에만).

import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import {
  kanaThrough,
  runLessonDay,
  seedKana,
} from "../../../e2e/helpers/kana-day";
import type { Evidence } from "../evidence";
import { type Overlap, watchOverlaps } from "../overlap-scan";
import { login } from "./lecture";

const ROUTES = [
  "/",
  "/kana",
  "/kana/write",
  "/kana/drill",
  "/kana/pairs",
  "/kana/dictation",
  "/kana/review",
  "/kana/check",
  "/kana/read/read-h",
  "/kana/game/words",
  "/kana/game/match",
  "/kana/game/rush",
  "/ilmuta",
  "/ilmuta/1",
  "/ilmuta/appendix",
  "/ilmunta",
  "/ilmunta/1",
  "/ilmunta/drill",
  "/ilmunta/test/4",
  "/songs",
  "/ime",
  "/stats",
  "/settings",
  "/buzz",
];
/** 시작 단추를 누르면 다른 화면이 되는 곳 */
const HAS_START = /^\/kana\/(drill|pairs|dictation|review|check|read|game)/;

/**
 * 화면 높이와, 내리기 전에도 겹침을 잴 화면 길이(overlap-scan `oneScreen`). 보통 높이에서는 거의 한 화면짜리인
 * 가나 화면의 단추가 내리지 않아도 보여야 한다. 주소 막대·창 장식으로 줄어든 낮은 높이에서는 다 담을 수 없어
 * 끝까지 내리면 보이는지만 본다.
 */
const HEIGHTS: Record<string, { height: number; oneScreen: number }[]> = {
  phone: [
    { height: 839, oneScreen: 160 },
    { height: 700, oneScreen: 0 },
  ],
  desktop: [
    { height: 900, oneScreen: 160 },
    { height: 740, oneScreen: 0 },
  ],
};

/** 재생 막대를 띄워 두는 곡(소리는 없어도 된다) */
const TRACK = {
  book: "ilmuta",
  item: "L01",
  kind: "lecture",
  src: "/media/none.mp3",
  title: "1강 강의",
  subtitle: "일무따",
};

export async function overlapFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { browser, contextOptions, ev, view, password } = opts;
  const flow = "overlap";

  for (const { height, oneScreen } of HEIGHTS[view] ?? [])
    for (const bar of [false, true]) {
      const tag = `${view}-overlap-${height}${bar ? "-bar" : ""}`;
      const found: Overlap[] = [];
      let shot: string | undefined;

      /** 겹침을 재는 새 칸 */
      const inPage = async (
        doneDays: number,
        fn: (p: Page) => Promise<void>,
      ) => {
        const ctx = await browser.newContext({
          ...contextOptions,
          viewport: {
            width: contextOptions.viewport?.width ?? 1440,
            height,
          },
        });
        const page = await ctx.newPage();
        if (bar)
          await page.addInitScript((t) => {
            localStorage.setItem(
              "sj-player",
              JSON.stringify({
                state: {
                  queue: [t],
                  index: 0,
                  rate: 1,
                  repeat: "off",
                  shadowGap: false,
                },
                version: 0,
              }),
            );
          }, TRACK);
        await watchOverlaps(page, oneScreen, async (o) => {
          found.push(o);
          ev.log("overlap", { tag, ...o });
          if (found.length <= 8) {
            const s = await ev
              .shot(page, `${tag}-found-${found.length}`)
              .catch(() => undefined);
            shot ??= s;
          }
        });
        // 여기서 넣은 가나 진도를 시험 서버에 올리지 않는다. 다음 화면(PC)의 다른 흐름이 빈 진도에서 시작한다
        await page.route("**/api/state/**", (route) =>
          route.request().method() === "GET" ? route.continue() : route.abort(),
        );
        await seedKana(page, kanaThrough(doneDays));
        try {
          await fn(page);
        } finally {
          await ctx.close();
        }
      };

      await inPage(12, async (page) => {
        await login(page, password, "/");
        for (const r of ROUTES) {
          await page.goto(r);
          await page.waitForTimeout(900);
          await page.evaluate(() => scrollTo(0, 1e6));
          await page.waitForTimeout(700);
          if (!HAS_START.test(r)) continue;
          const go = page
            .locator("main button")
            .filter({ hasText: /시작|읽기|쓰기/ })
            .last();
          if (!(await go.count())) continue;
          await go.click({ timeout: 5_000 }).catch(() => {});
          await page.waitForTimeout(800);
        }
      });

      const stuck: string[] = [];
      for (const day of [1, 10])
        await inPage(day - 1, async (page) => {
          await page.clock.install();
          await page.goto(`/kana/lesson/d${String(day).padStart(2, "0")}`);
          // 가장 빠듯한 화면(쓰기 칸·단추·출처·단계 줄)은 겹치지 않아도 그림을 남겨 눈으로 본다
          const watchWrite = page
            .getByLabel(/쓰기 칸$/)
            .waitFor({ timeout: 60_000 })
            .then(() => ev.shot(page, `${tag}-d${day}-write`))
            .catch(() => {});
          await runLessonDay(page, `${day}일째 끝!`).catch((e: unknown) => {
            stuck.push(`${day}일째(${String(e).split("\n")[0].slice(0, 80)})`);
          });
          await watchWrite;
        });

      const where = [...new Set(found.map((o) => `${o.path} ← ${o.by}`))];
      ev.check({
        flow,
        view,
        name: `떠 있는 것이 단추·글을 가리지 않음(높이 ${height}, 재생 막대 ${bar ? "있음" : "없음"})`,
        ok: found.length === 0 && stuck.length === 0,
        detail: `화면 ${ROUTES.length}개와 레슨 1·10일째 · 겹침 ${found.length}건${where.length ? `: ${where.slice(0, 5).join(", ")}` : ""}${stuck.length ? ` · 멈춘 레슨 ${stuck.join(", ")}` : ""}`,
        shot,
      });
    }
}
