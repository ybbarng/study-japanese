// 가나 빠르게 쓰기(/kana/drill) 확인: 배운 글자만 범위에 들고, 실제 가나 소리 파일을 받아 내며,
// 자판 60초 판(맞힘·틀림 뒤 다시 치기·결과), 손 쓰기(실제 KanjiVG 획)로 한 문제, 레슨 끝 범위, 가나 홈 입구.
// 지도: .claude/skills/verify-app/maps/kana-drill.md
// 로그인하지 않은 방문자로, 볼 것마다 기록을 넣은 새 칸에서 쓴다(서버에 쓰지 않는다).

import type {
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test";
import { type CardId, getSound, parseCardId } from "@/lib/kana/data";
import { drillPool } from "@/lib/kana/drill";
import { LESSONS } from "@/lib/kana/lessons";
import type { KanaData } from "@/lib/kana/state";
import {
  kanaState,
  kanaThrough,
  seedKana,
} from "../../../e2e/helpers/kana-day";
import { traceGuide } from "../../../e2e/helpers/strokes";
import type { Evidence } from "../evidence";

/** 히라가나 기본을 마친 날(わ행). 범위 판정에 쓴다 */
const DAY = 10;

const romajiOf = (id: CardId) => getSound(parseCardId(id).soundId).input[0];

export async function kanaDrillFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
}) {
  const { browser, contextOptions, ev, view } = opts;
  const flow = "kana-drill";
  const tag = `${view}-kana-drill`;

  const inPage = async (
    name: string,
    seed: KanaData | null,
    fn: (page: Page) => Promise<void>,
  ) => {
    const ctx = await browser.newContext(contextOptions);
    const page = await ctx.newPage();
    try {
      if (seed) await seedKana(page, seed);
      await fn(page);
    } catch (e) {
      ev.check({
        flow,
        view,
        name,
        ok: false,
        detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
        shot: await ev
          .shot(page, `${tag}-error-${name.slice(0, 12)}`)
          .catch(() => undefined),
      });
    } finally {
      await ctx.close();
    }
  };

  const seeded = kanaThrough(DAY);
  const learned = new Set<string>(
    drillPool({ kind: "auto" }, seeded, "keys").cards,
  );

  // 1. 가나 홈 입구 → 고르는 화면, 배운 글자만
  await inPage(
    "가나 홈에서 들어가 배운 글자만 범위에 듦",
    seeded,
    async (page) => {
      await page.goto("/kana");
      const link = page.locator('a[href="/kana/drill"]').first();
      await link.waitFor({ timeout: 20_000 });
      const homeShot = await ev.shot(page, `${tag}-1a-home`);
      await link.click();
      await page.locator("[data-drill-pool]").waitFor();
      const n = Number(
        await page.locator("[data-drill-pool]").getAttribute("data-drill-pool"),
      );
      ev.check({
        flow,
        view,
        name: "가나 홈에서 들어가 배운 글자만 범위에 듦",
        ok: n === learned.size,
        detail: `${DAY}일째까지 끝낸 기록, 범위 ${n}글자(배운 글자 중 낼 수 있는 것 ${learned.size}) (홈 그림 ${homeShot})`,
        shot: await ev.shot(page, `${tag}-1b-setup`),
      });
    },
  );

  // 2. 자판 60초 판: 맞힘 → 틀림 뒤 다시 치기 → 끝
  await inPage("자판 60초 판을 끝까지", seeded, async (page) => {
    const audio: number[] = [];
    page.on("response", (r) => {
      if (new URL(r.url()).pathname.startsWith("/media/kana/"))
        audio.push(r.status());
    });
    await page.clock.install();
    await page.goto("/kana/drill");
    await page.getByRole("button", { name: "자판으로 치기" }).click();
    await page.getByRole("button", { name: "60초 도전" }).click();
    await page.getByRole("button", { name: "시작" }).click();
    const item = page.locator("[data-drill-card]");
    const input = page.getByLabel("빠르게 쓰기 입력 칸");
    const seen: CardId[] = [];
    let flashShot = "";
    for (let i = 0; i < 5; i++) {
      const id = (await item.getAttribute("data-drill-card")) as CardId;
      seen.push(id);
      await input.pressSequentially(romajiOf(id));
      await item.and(page.locator('[data-drill-phase="right"]')).waitFor();
      if (i === 0) flashShot = await ev.shot(page, `${tag}-2a-right`);
      await page.clock.runFor(600);
    }
    // 일부러 틀리기
    const id = (await item.getAttribute("data-drill-card")) as CardId;
    seen.push(id);
    await input.pressSequentially(romajiOf(id) === "ka" ? "ki" : "ka");
    await item.and(page.locator('[data-drill-phase="fix"]')).waitFor();
    const fixShot = await ev.shot(page, `${tag}-2b-fix`);
    await input.pressSequentially(romajiOf(id));
    await item.and(page.locator('[data-drill-phase="fixed"]')).waitFor();
    await page.clock.runFor(800);
    await page.clock.runFor(60_000);
    await page.locator("[data-drill-over]").waitFor();
    const score = (
      await page.locator("[data-drill-score]").textContent()
    )?.trim();
    const st = await kanaState(page);
    const ok200 = audio.filter((s) => s === 200 || s === 206).length;
    ev.check({
      flow,
      view,
      name: "자판 60초 판: 배운 글자만, 틀리면 다시 치고 결과·기록이 남음",
      ok:
        seen.every((c) => learned.has(c)) &&
        score === "5 / 6" &&
        st.cards[id]?.box === 0 &&
        st.bests["drill-keys-timed"] === 5 &&
        st.today.done.includes("drill"),
      detail: `낸 글자 ${seen.length}개 모두 배운 글자 ${seen.every((c) => learned.has(c))}, 결과 ${score}, 틀린 글자 상자 ${st.cards[id]?.box}, 최고 기록 ${st.bests["drill-keys-timed"]} (맞힘 그림 ${flashShot}, 다시 치기 그림 ${fixShot})`,
      shot: await ev.shot(page, `${tag}-2c-over`),
    });
    ev.check({
      flow,
      view,
      name: "실제 가나 소리 파일을 받아 냄",
      ok: ok200 > 0 && audio.every((s) => s === 200 || s === 206),
      detail: `가나 소리 응답 ${audio.length}번, 성공 ${ok200}번, 상태 ${[...new Set(audio)].join("·") || "없음"}`,
    });
  });

  // 3. 손으로 그리기: 실제 획 데이터로 한 문제
  await inPage("손 쓰기 한 문제", seeded, async (page) => {
    await page.goto("/kana/drill");
    await page.getByRole("button", { name: "손으로 그리기" }).click();
    await page.getByRole("button", { name: "20문제" }).click();
    await page.getByRole("button", { name: "시작" }).click();
    const pad: Locator = page.getByLabel("빠르게 쓰기 칸");
    await pad.waitFor({ timeout: 20_000 });
    await page
      .locator("svg[data-stroke-guide] path[data-stroke]")
      .first()
      .waitFor({ state: "attached", timeout: 20_000 });
    const askShot = await ev.shot(page, `${tag}-3a-hand-ask`);
    const id = (await page
      .locator("[data-drill-card]")
      .getAttribute("data-drill-card")) as CardId;
    await traceGuide(page, pad);
    const phase = await page
      .locator("[data-drill-card]")
      .getAttribute("data-drill-phase");
    const st = await kanaState(page);
    ev.check({
      flow,
      view,
      name: "손 쓰기: 본보기 없이 획순대로 쓰면 맞음",
      ok: phase === "right" && learned.has(id) && st.drills.hand[id]?.n === 1,
      detail: `글자 ${id}, 단계 ${phase}, 손 쓰기 기록 ${st.drills.hand[id]?.n ?? 0}번 (문제 그림 ${askShot})`,
      shot: await ev.shot(page, `${tag}-3b-hand-right`),
    });
  });

  // 4. 레슨 끝 "더 해 보기" 주소: 그날 글자와 앞날 글자, 짧은 판
  const lesson = LESSONS[DAY - 1];
  await inPage("레슨 끝 범위", seeded, async (page) => {
    await page.goto(`/kana/drill?lesson=${lesson.id}`);
    await page.locator("[data-drill-pool]").waitFor({ timeout: 20_000 });
    const n = Number(
      await page.locator("[data-drill-pool]").getAttribute("data-drill-pool"),
    );
    const want = drillPool(
      { kind: "lesson", lessonId: lesson.id },
      seeded,
      "keys",
    ).cards.length;
    const fixed = await page.getByText(`${DAY}일째 글자`).count();
    const short = await page.getByRole("button", { name: "8문제" }).count();
    ev.check({
      flow,
      view,
      name: "레슨 끝 더 해 보기는 그날까지 글자로 짧은 판",
      ok: n === want && fixed > 0 && short === 1,
      detail: `${lesson.id} 범위 ${n}글자(기대 ${want}), 범위 설명 ${fixed}, 8문제 단추 ${short}`,
      shot: await ev.shot(page, `${tag}-4-lesson-scope`),
    });
  });
}
