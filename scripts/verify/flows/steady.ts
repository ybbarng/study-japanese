// 이어서 듣기: 실제 강의에서 지금 문장이 뒤로 튀지 않는지, 몇 번째 파일인지 보이는지, 다음 파일로 저절로
// 넘어가는지, 강이 끝나면 끝났다고 알리는지. 지도: .claude/skills/verify-app/maps/steady.md
// 판정 줄에는 교재 글을 넣지 않는다(항목·개수만).

import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { transcriptCues } from "@/lib/context/cues";
import { loadContextTranscript } from "@/lib/context/server";
import { conversationScripts } from "@/lib/ilmuta/conversation";
import { headNote, noteTrack, sentenceNote } from "@/lib/ilmuta/note-marks";
import { groupByPattern } from "@/lib/ilmuta/patterns";
import { examplesOf } from "@/lib/ilmuta/steps";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import { loadIlmuta } from "@/lib/textbook/load";
import type { Example, IlmutaLesson } from "@/lib/textbook/schema";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { login } from "./lecture";
import { openAt, seekPaused } from "./subtitle-fit";

const FLOW = "steady";

/** 강의가 읽어 가는 교재 글의 차례: 단어들, 이어서 문형마다 머리와 그 예문 */
function lectureOrder(lesson: IlmutaLesson): string[] {
  return [
    ...examplesOf(lesson, "words").flatMap((e) =>
      e.sentences.map((_, i) => sentenceNote(e.id, i)),
    ),
    ...examplesOf(lesson, "patterns").flatMap((e) =>
      groupByPattern(e).flatMap((g) => [
        ...(g.head ? [headNote(e.id, g.head.no)] : []),
        ...g.sentences.map((s) => sentenceNote(e.id, e.sentences.indexOf(s))),
      ]),
    ),
  ];
}

/**
 * 60강의 강의·단어·문형·회화에서 짚는 글이 앞 글로 되돌아간 곳과 글을 거의 짚지 못한 음성.
 * 회화는 같은 대본을 되풀이하므로 한 바퀴 안에서만 본다
 */
function noteJumps(): { items: number; back: string[]; thin: string[] } {
  const dir = path.join(DATA_ROOT, "content");
  const back: string[] = [];
  const thin: string[] = [];
  let items = 0;
  for (const lesson of loadIlmuta(dir)?.lessons ?? [])
    for (const { item } of lessonQueue(lesson)) {
      const t = loadContextTranscript("ilmuta", item, () => true, dir);
      const e = lesson.examples.find((x) => x.id === item);
      const order = e
        ? e.sentences.map((_, i) => sentenceNote(talkId(lesson, e), i))
        : lectureOrder(lesson);
      const read = e
        ? /^(words|patterns|conversation)/.test(e.kind)
        : lesson.no > 0;
      if (!t || !read || order.length === 0) continue;
      items++;
      const { marks, parts } = noteTrack(lesson, item, transcriptCues(t));
      const starts = parts.length > 0 ? parts.map((p) => p.start) : [0];
      let jumps = 0;
      const seen = new Set<string>();
      let before = { part: -1, at: -1 };
      for (const m of marks) {
        const at = m.target ? order.indexOf(m.target) : -1;
        if (at < 0) continue;
        seen.add(order[at]);
        const part = starts.findLastIndex((s) => s <= m.start + 0.001);
        if (part === before.part && at < before.at) jumps++;
        before = { part, at };
      }
      if (jumps > 0) back.push(`${item} ${jumps}번`);
      if (seen.size < order.length * 0.8)
        thin.push(`${item} ${seen.size}/${order.length}`);
    }
  return { items, back, thin };
}

/** 회화 Basic·Advanced는 같은 말풍선을 쓰므로 그 대본의 첫 예문 이름으로 짚는다 */
function talkId(lesson: IlmutaLesson, e: Example): string {
  return (
    conversationScripts(lesson).find((s) => s.examples.includes(e))?.examples[0]
      .id ?? e.id
  );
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
  const { items, back, thin } = noteJumps();
  ev.check({
    flow: FLOW,
    view,
    name: "강의·단어·문형·회화에서 짚는 글이 위로 되돌아가지 않음(60강, 회화는 바퀴마다)",
    ok: items > 0 && back.length === 0,
    detail: `음성 ${items}개, 되돌아간 곳 ${back.join(", ") || "없음"}`,
  });
  ev.check({
    flow: FLOW,
    view,
    name: "음성마다 교재 글의 80% 이상을 짚음(60강)",
    ok: items > 0 && thin.length === 0,
    detail: `음성 ${items}개, 모자란 음성 ${thin.join(", ") || "없음"}`,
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

  if (lesson === 60) return;
  const following = "강을 끝내고 다음 강을 열어 재생하면 그 강 첫 파일이 나옴";
  await run(following, async (page) => {
    await openAt(page, { book: "ilmuta", lesson, queue, index: last, at: 5 });
    await seekPaused(page, secs[last] - 2);
    await play(page);
    const notice = player(page).locator("[data-finished]");
    await notice.getByRole("link", { name: /^다음/ }).click();
    await page.waitForURL(`**/ilmuta/${lesson + 1}`);
    await play(page);
    const src = await page
      .waitForFunction(() => {
        const a = document.querySelector("audio");
        return a && !a.paused && a.currentTime > 0.5 ? a.dataset.src : null;
      })
      .then((h) => h.jsonValue());
    const part = (await partText(page)).replace(/\s+/g, " ");
    const title = (await player(page).textContent()) ?? "";
    ev.check({
      flow: FLOW,
      view,
      name: following,
      ok:
        !queue.some((t) => t.src === src) &&
        title.includes(`${lesson + 1}강 강의`) &&
        part.includes("중 1번째"),
      detail: part,
      shot: await ev.shot(page, `${view}-steady-following`),
    });
  });
}
