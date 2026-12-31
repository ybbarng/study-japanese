// 이어서 듣기: 실제 강의에서 지금 문장이 뒤로 튀지 않는지, 몇 번째 파일인지 보이는지, 다음 파일로 저절로
// 넘어가는지, 강이 끝나면 끝났다고 알리는지. 지도: .claude/skills/verify-app/maps/steady.md
// 판정 줄에는 교재 글을 넣지 않는다(항목·개수만).

import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { transcriptCues } from "@/lib/context/cues";
import { loadContextTranscript } from "@/lib/context/server";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import { followTimeline } from "@/lib/player/follow";
import { loadIlmuta } from "@/lib/textbook/load";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { login } from "./lecture";
import { openAt, seekPaused } from "./subtitle-fit";

const FLOW = "steady";

/** 60강 문형 예문에서 지금 문장이 앞 문장으로 되돌아간 곳. 문형 오디오는 차례대로 읽으므로 없어야 한다 */
function patternJumps(): { items: number; back: string[] } {
  const dir = path.join(DATA_ROOT, "content");
  const back: string[] = [];
  let items = 0;
  for (const lesson of loadIlmuta(dir)?.lessons ?? [])
    for (const e of lesson.examples.filter((x) => x.kind === "patterns")) {
      const t = loadContextTranscript("ilmuta", e.id, () => true, dir);
      if (!t || e.sentences.length === 0) continue;
      items++;
      const line = followTimeline(transcriptCues(t), e.sentences);
      const n = line.filter((x, i) => i > 0 && x.index < line[i - 1].index);
      if (n.length > 0) back.push(`${e.id} ${n.length}번`);
    }
  return { items, back };
}

const play = (page: Page) =>
  page
    .locator("[data-inline-player]")
    .locator("visible=true")
    .getByRole("button", { name: "재생", exact: true })
    .click();

export async function steadyFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  lesson: number;
  password: string;
}) {
  const { browser, contextOptions, ev, view, lesson, password } = opts;
  const { items, back } = patternJumps();
  ev.check({
    flow: FLOW,
    view,
    name: "문형 예문에서 지금 문장이 앞으로 되돌아가지 않음(60강)",
    ok: items > 0 && back.length === 0,
    detail: `예문 ${items}개, 되돌아간 곳 ${back.join(", ") || "없음"}`,
  });

  const found = loadIlmuta(path.join(DATA_ROOT, "content"))?.lessons.find(
    (l) => l.no === lesson,
  );
  if (!found) throw new Error(`${lesson}강을 찾지 못함`);
  const queue = lessonQueue(found);
  const secs = queue[0].part?.secs ?? [];
  const last = queue.length - 1;

  const run = async (name: string, body: (page: Page) => Promise<void>) => {
    const ctx = await browser.newContext(contextOptions);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15_000);
    await page.addInitScript("globalThis.__name ??= (f) => f");
    try {
      await login(page, password, "/");
      await page.route("**/api/**", (r) =>
        r.request().method() === "GET" ? r.continue() : r.abort(),
      );
      await body(page);
    } catch (e) {
      ev.check({
        flow: FLOW,
        view,
        name,
        ok: false,
        detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
        shot: await ev
          .shot(page, `${view}-steady-error`)
          .catch(() => undefined),
      });
    } finally {
      await ctx.close();
    }
  };
  const player = (page: Page) =>
    page.locator("[data-inline-player]").locator("visible=true");
  const partText = async (page: Page) =>
    (await player(page).locator("[data-part-progress]").textContent()) ?? "";

  const next = "강의가 끝나면 다음 파일로 저절로 이어짐";
  await run(next, async (page) => {
    await openAt(page, { book: "ilmuta", lesson, queue, index: 0, at: 5 });
    const before = await partText(page);
    // 다음 파일을 다 받아 두면, 넘어가는 순간 통신이 안 되어도 이어져야 한다
    const got = page.waitForResponse(
      (r) => decodeURI(r.url()).endsWith(decodeURI(queue[1].src)) && r.ok(),
    );
    await seekPaused(page, secs[0] - 6);
    await play(page);
    await (await got).finished();
    await page.context().route("**/media/**", (r) => r.abort());
    await page.waitForFunction(
      (src) => {
        const a = document.querySelector("audio");
        return a?.dataset.src === src && !a.paused && a.currentTime > 0.5;
      },
      queue[1].src,
      { timeout: 15_000 },
    );
    const after = await partText(page);
    ev.check({
      flow: FLOW,
      view,
      name: next,
      ok: before.includes("1번째") && after.includes("2번째"),
      detail: `${before.replace(/\s+/g, " ")} → ${after.replace(/\s+/g, " ")}`,
      shot: await ev.shot(page, `${view}-steady-next`),
    });
  });

  const end = "마지막 파일이 끝나면 강이 끝났다고 알리고 다음 강을 권함";
  await run(end, async (page) => {
    await openAt(page, { book: "ilmuta", lesson, queue, index: last, at: 5 });
    await seekPaused(page, secs[last] - 2);
    await play(page);
    const notice = player(page).locator("[data-finished]");
    await notice.waitFor();
    const text = ((await notice.textContent()) ?? "").replace(/\s+/g, " ");
    ev.check({
      flow: FLOW,
      view,
      name: end,
      ok:
        text.includes(`${lesson}강 듣기 끝`) &&
        (lesson === 60 || text.includes(`다음: ${lesson + 1}강`)),
      detail: text,
      shot: await ev.shot(page, `${view}-steady-end`),
    });
  });
}
