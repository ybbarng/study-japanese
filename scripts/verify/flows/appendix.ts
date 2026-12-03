// 특별 부록 화면 확인: 부록 오디오가 재생되어 위치가 늘어나는지, "지금 줄" 칸이 재생을 따라가는지,
// 줄·표 칸을 누르면 그 자리로 가는지, 45강 강의의 그 시각에 부록 숫자 화면으로 가는 길이 뜨고 돌아오는지,
// 51·52강 강의의 그 시각에 あげる·くれる 정리로 가는 길이 뜨는지.
// 지도: .claude/skills/verify-app/maps/appendix.md

import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { loadIlmutaAppendix } from "@/lib/appendix/load";
import type { AppendixItem } from "@/lib/appendix/schema";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { nearStart, sampleAppendixLines, showsLine } from "../judge";
import { login } from "./lecture";

const ITEM = "A03-4";

const audio = (page: Page) =>
  page.evaluate(() => {
    const a = document.querySelector("audio");
    return a
      ? {
          t: a.currentTime,
          paused: a.paused,
          src: decodeURIComponent(a.currentSrc.split("/").pop() ?? ""),
        }
      : null;
  });

const seek = (page: Page, sec: number) =>
  page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, sec);

const textOf = (loc: Locator) =>
  loc.evaluate((el) => el.textContent ?? "").catch(() => "");

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitUntil(fn: () => Promise<boolean>, ms: number) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await fn()) return true;
    await sleep(250);
  }
  return false;
}

const playing = async (page: Page, file: string) => {
  const a = await audio(page);
  return !!a && !a.paused && a.t > 0 && a.src.startsWith(file);
};

export async function appendixFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "appendix";
  const tag = `${view}-appendix`;
  const data = loadIlmutaAppendix(path.join(DATA_ROOT, "content"));
  const item = data?.items.find((i) => i.id === ITEM);
  if (!item) {
    ev.check({
      flow,
      view,
      name: "부록 글 파일",
      ok: false,
      detail: `content/textbook/ilmuta-appendix.json에 ${ITEM}이 없다`,
    });
    return;
  }

  // 1. 목록을 거쳐 항목 화면에 가서 재생
  await login(page, password, "/ilmuta/appendix");
  await page
    .getByRole("link", { name: new RegExp(escapeRe(item.title)) })
    .click();
  await page.waitForURL(/\/ilmuta\/appendix\/a03-4$/);
  await page.getByRole("button", { name: /부록 오디오 듣기/ }).click();
  const started = await waitUntil(() => playing(page, ITEM), 20_000);
  const a0 = await audio(page);
  ev.check({
    flow,
    view,
    name: "부록 재생 시작",
    ok: started,
    detail: started
      ? `재생 중, 파일 ${a0?.src}`
      : `20초 안에 재생되지 않음(${JSON.stringify(a0)})`,
    shot: await ev.shot(page, `${tag}-1-start`),
  });
  if (!started || !a0) return;

  // 2. 재생 위치가 늘어나는가
  await sleep(4000);
  const a1 = await audio(page);
  ev.check({
    flow,
    view,
    name: "재생 위치가 늘어남",
    ok: !!a1 && a1.t - a0.t >= 2,
    detail: `4초 기다리는 동안 ${a0.t.toFixed(1)}초 → ${a1?.t.toFixed(1)}초`,
  });

  const now = page.getByRole("region", { name: "지금 줄" });
  await followChecks({ page, ev, view, item, now, tag });
  await tapChecks({ page, ev, view, item, now, tag });
  await page.evaluate(() => document.querySelector("audio")?.pause());

  // 부록 항목마다 화면이 열리고 화면 전체가 옆으로 넘치지 않는가(넓은 표는 표 안에서만 민다)
  const wide: string[] = [];
  for (const it of data?.items ?? []) {
    await page.goto(`/ilmuta/appendix/${it.id.toLowerCase()}`);
    const over = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    const lines = await page.locator("[data-line]").count();
    if (over > 1 || lines !== it.lines.length)
      wide.push(`${it.id}(넘침 ${over}px, 줄 ${lines}/${it.lines.length})`);
    if (it.id === "A03-7" || it.id === "A03-2")
      await ev.shot(page, `${tag}-6-${it.id}`);
  }
  ev.check({
    flow,
    view,
    name: "부록 항목 화면이 모두 열리고 옆으로 넘치지 않음",
    ok: wide.length === 0,
    detail:
      wide.length === 0
        ? `${data?.items.length}개 항목 모두 줄 수가 맞고 넘침 없음`
        : wide.join(", "),
  });
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 옮긴 자리의 줄이 지금 줄 칸에 뜨고, 흘려 들으면 다음 줄로 넘어가는가 */
async function followChecks(o: {
  page: Page;
  ev: Evidence;
  view: string;
  item: AppendixItem;
  now: Locator;
  tag: string;
}) {
  const { page, ev, view, item, now, tag } = o;
  const flow = "appendix";
  const samples = sampleAppendixLines(item.lines, 3);
  for (const [k, i] of samples.entries()) {
    const line = item.lines[i];
    await seek(page, line.start + 0.4);
    await sleep(1000);
    const shown = await textOf(now);
    const ok = showsLine(shown, line);
    ev.log("appendix-sample", { at: line.start, shown, line: i });
    ev.check({
      flow,
      view,
      name: `옮긴 자리의 줄이 지금 줄 칸에 보임(${k + 1}/${samples.length})`,
      ok,
      detail: `${line.start.toFixed(1)}초 줄(${i + 1}번째)로 옮겨 ${ok ? "그 줄이 보임" : "그 줄이 보이지 않음(events.jsonl)"}`,
      shot: await ev.shot(page, `${tag}-2-line-${k + 1}`),
    });
  }
  const i = samples[1] ?? samples[0];
  if (i === undefined) return;
  const [x, y] = [item.lines[i], item.lines[i + 1]];
  await seek(page, Math.max(x.start, x.end - 0.8));
  const reached = await waitUntil(
    async () => ((await audio(page))?.t ?? 0) > y.start + 0.6,
    10_000,
  );
  const shown = await textOf(now);
  const ok = reached && showsLine(shown, y);
  ev.check({
    flow,
    view,
    name: "흘려 들으면 다음 줄로 넘어감",
    ok,
    detail: `${x.start.toFixed(1)}초 줄 끝에서 흘려 ${ok ? "다음 줄이 보임" : "다음 줄이 보이지 않음"}`,
    shot: await ev.shot(page, `${tag}-3-follow`),
  });
}

/** 목록의 줄과 표 칸을 누르면 그 자리로 옮기고 지금 줄이 바뀌는가 */
async function tapChecks(o: {
  page: Page;
  ev: Evidence;
  view: string;
  item: AppendixItem;
  now: Locator;
  tag: string;
}) {
  const { page, ev, view, item, now, tag } = o;
  const flow = "appendix";
  const target = item.lines.findLastIndex(
    (l) => !l.heading && l.n !== undefined,
  );
  const line = item.lines[target];
  const list = page.getByRole("region", { name: "부록 줄 목록" });
  const btn = list.locator(`[data-line="${target}"] button`);
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  await sleep(800);
  const t = (await audio(page))?.t ?? 0;
  const ok = nearStart(t, line) && showsLine(await textOf(now), line);
  ev.check({
    flow,
    view,
    name: "목록 줄을 누르면 그 자리부터",
    ok,
    detail: `${target + 1}번째 줄(${line.start.toFixed(1)}초)을 눌러 ${t.toFixed(1)}초${ok ? ", 지금 줄도 그 줄" : ""}`,
    shot: await ev.shot(page, `${tag}-4-tap-line`),
  });

  // 표 칸: 첫 표의 셋째 칸
  const cell = page.locator("[data-grid-line]").nth(2);
  const cellLine = Number(await cell.getAttribute("data-grid-line"));
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  await sleep(800);
  const t2 = (await audio(page))?.t ?? 0;
  const cl = item.lines[cellLine];
  const ok2 =
    !!cl &&
    nearStart(t2, cl) &&
    (await cell.getAttribute("aria-current")) === "true";
  ev.check({
    flow,
    view,
    name: "표 칸을 누르면 그 소리로",
    ok: ok2,
    detail: `${cellLine + 1}번째 줄 칸을 눌러 ${t2.toFixed(1)}초${ok2 ? ", 칸 강조됨" : ""}`,
    shot: await ev.shot(page, `${tag}-5-tap-cell`),
  });
}

/** 강의를 틀고 그 시각으로 옮겨 "지금 하는 말" 칸에 뜬 길을 찾는다 */
async function asideAt(page: Page, lesson: number, sec: number) {
  await page.goto(`/ilmuta/${lesson}?step=lecture`);
  // 강의 구역의 재생 카드("이 강 강의"). 재생기에 다른 오디오가 올라 있으면 재생기 쪽 "강의 듣기" 단추가 없다
  await page
    .locator("#step-lecture")
    .getByRole("button", { name: /이 강 강의/ })
    .click();
  const file = `L${String(lesson).padStart(2, "0")}`;
  await waitUntil(() => playing(page, file), 20_000);
  await seek(page, sec);
  await sleep(1200);
  return page.locator("[data-lecture-aside]").locator("visible=true").first();
}

export async function lectureAsideFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "lecture-aside";
  const tag = `${view}-lecture-aside`;
  await login(page, password, "/ilmuta/45");

  // 45강 409초: 부록 숫자 화면으로 가고, 돌아오기 단추로 강의 416초로
  const link45 = await asideAt(page, 45, 409);
  const seen45 = await link45.isVisible().catch(() => false);
  const shot45 = await ev.shot(page, `${tag}-45-link`);
  if (seen45) await link45.click();
  const went = seen45
    ? await page
        .waitForURL(/\/ilmuta\/appendix\/a03-4\?from=45&t=416$/, {
          timeout: 10_000,
        })
        .then(() => true)
        .catch(() => false)
    : false;
  ev.check({
    flow,
    view,
    name: "45강 409초에 부록 숫자 화면으로 가는 길",
    ok: went,
    detail: seen45
      ? went
        ? "길이 보이고 눌러 부록 숫자 화면에 감"
        : `길을 눌렀으나 주소가 ${page.url()}`
      : "지금 하는 말 칸에 길이 보이지 않음",
    shot: shot45,
  });
  if (went) {
    const back = page
      .getByRole("button", { name: /45강 강의로 돌아가기/ })
      .locator("visible=true")
      .first();
    await back.click();
    const ok = await waitUntil(async () => {
      const a = await audio(page);
      return (
        /\/ilmuta\/45/.test(page.url()) &&
        !!a &&
        a.src.startsWith("L45") &&
        a.t >= 415 &&
        a.t < 430
      );
    }, 15_000);
    const a = await audio(page);
    ev.check({
      flow,
      view,
      name: "부록에서 45강 강의 그 자리로 돌아옴",
      ok,
      detail: `주소 ${new URL(page.url()).pathname}, 파일 ${a?.src}, ${a?.t.toFixed(1)}초`,
      shot: await ev.shot(page, `${tag}-45-back`),
    });
  }

  // 51강 340초·52강 240초: あげる·くれる 정리로
  for (const [lesson, sec] of [
    [51, 340],
    [52, 240],
  ] as const) {
    const link = await asideAt(page, lesson, sec);
    const seen = await link.isVisible().catch(() => false);
    if (seen) await link.click();
    const note = page.locator("#give-receive");
    // 정리 제목이 위에 붙은 재생기 밑에 가리지 않고 보여야 한다(폰 위 재생기는 길 단추를 품어 높다)
    const titleTop = () =>
      page.evaluate(() => {
        const t = document.getElementById("give-receive-title");
        if (!t) return null;
        let cover = 0;
        for (const el of document.querySelectorAll<HTMLElement>(
          "[data-player-bar]",
        )) {
          const r = el.getBoundingClientRect();
          if (
            r.height > 0 &&
            getComputedStyle(el).position === "sticky" &&
            r.top <= 1
          )
            cover = Math.max(cover, r.bottom);
        }
        const r = t.getBoundingClientRect();
        return { top: r.top, cover, vh: window.innerHeight };
      });
    const inView = seen
      ? await waitUntil(async () => {
          const p = await titleTop();
          return !!p && p.top >= p.cover - 1 && p.top < p.vh * 0.6;
        }, 6000)
      : false;
    const text = await textOf(note);
    const ok = inView && text.includes("あげる") && text.includes("くれる");
    const p = await titleTop();
    const where = p
      ? `제목 위 ${p.top.toFixed(0)}px, 위 재생기 아래 끝 ${p.cover.toFixed(0)}px`
      : "제목 없음";
    ev.check({
      flow,
      view,
      name: `${lesson}강 ${sec}초에 あげる·くれる 정리가 보임`,
      ok,
      detail: seen
        ? inView
          ? `길을 눌러 정리 제목이 위 재생기 아래에 보임(${where})`
          : `길을 눌렀으나 정리 제목이 가리거나 화면 밖(${where})`
        : "지금 하는 말 칸에 길이 보이지 않음",
      shot: await ev.shot(page, `${tag}-${lesson}-note`),
    });
  }
  await page.evaluate(() => document.querySelector("audio")?.pause());
}
