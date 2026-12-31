// 자막이 잘리지 않는지: 실제 자막에서 가장 긴 순간으로 옮겨, "지금 하는 말" 칸의 글자가 하나하나
// 화면에 다 그려졌는지 잰다. 지도: .claude/skills/verify-app/maps/subtitle-fit.md
// 줄임표로 잘려도 textContent에는 글이 다 있어, 글 내용이 아니라 글자가 그려진 자리(Range)를 본다.
// 판정 줄에는 교재 글을 넣지 않는다(항목·시각·글자 수만).

import { readdirSync } from "node:fs";
import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { transcriptCues } from "@/lib/context/cues";
import { loadContextTranscript } from "@/lib/context/server";
import { loadIlmunta } from "@/lib/ilmunta/load";
import { lessonTracks } from "@/lib/ilmunta/tracks";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import type { Track } from "@/lib/player/queue";
import { loadIlmuta } from "@/lib/textbook/load";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { type LectureBook, normalize } from "../judge";
import { type LongMoment, longestMoments } from "../longest-cues";
import { login } from "./lecture";

/** 폰은 작은 폰(360)과 쓰는 폰(412). 주소 막대가 보일 때의 높이로 본다 */
const SIZES: Record<string, { width: number; height: number }[]> = {
  phone: [
    { width: 360, height: 640 },
    { width: 412, height: 700 },
  ],
  desktop: [{ width: 1440, height: 900 }],
};

/** 폰 재생기의 세 모양. PC는 강 화면 하나 */
const MODES = {
  phone: ["펼친 재생기", "접힌 재생기", "전체 화면"],
  desktop: ["PC 화면"],
} as const;

interface Case extends LongMoment {
  book: LectureBook;
  lesson: number;
  queue: Track[];
  index: number;
}

/** 실제 자막 전체에서 책마다, 강의와 예문 따로 가장 긴 순간들 */
function longestCases(book: LectureBook): Case[] {
  const dir = path.join(DATA_ROOT, "content");
  const queues = new Map<number, Track[]>(
    book === "ilmuta"
      ? loadIlmuta(dir)?.lessons.map((l) => [l.no, lessonQueue(l)])
      : loadIlmunta(dir)?.lessons.map((l) => [l.no, lessonTracks(l)]),
  );
  const where = new Map(
    [...queues].flatMap(([lesson, queue]) =>
      queue.map((t, index) => [t.item, { lesson, queue, index }] as const),
    ),
  );
  const items = readdirSync(path.join(dir, "transcripts", book))
    .map((f) => f.replace(/\.json$/, ""))
    .filter((item) => where.has(item))
    .flatMap((item) => {
      const t = loadContextTranscript(book, item, () => true, dir);
      return t ? [{ item, cues: transcriptCues(t) }] : [];
    });
  const lecture = items.filter((i) => i.item.startsWith("L"));
  const example = items.filter((i) => !i.item.startsWith("L"));
  return [...longestMoments(lecture), ...longestMoments(example)].flatMap(
    (m) => {
      const at = where.get(m.item);
      return at ? [{ ...m, book, ...at }] : [];
    },
  );
}

interface Fit {
  /** 칸이 보이는지 */
  shown: boolean;
  /** 칸의 글(읽는 법 빼고) */
  text: string;
  /** 다 그려지지 않은 글자 조각 수와 까닭 */
  cut: string[];
}

/** 칸 속 자막 글자가 부모 칸·화면·위에 얹힌 것에 가리지 않고 다 그려졌는지 */
const measure = (page: Page) =>
  page.evaluate((): Fit => {
    const seen = (el: Element) => el.getClientRects().length > 0;
    const scope =
      document.querySelector('[role="dialog"][aria-label="재생 화면"]') ??
      document;
    const region = [
      ...scope.querySelectorAll('section[aria-label="지금 하는 말"]'),
    ].find(seen);
    if (!region) return { shown: false, text: "", cut: [] };
    const cut = new Set<string>();
    let text = "";
    for (const cue of region.querySelectorAll(
      "[data-held-cue], [data-current-cue]",
    )) {
      // PC 칸은 낱말 칩·반복 단추까지 한데 싸므로 그 안의 자막 글(다시 듣기 단추)만 본다
      const line = cue.querySelector(":scope > button") ?? cue;
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const parent = n.parentElement;
        if (!parent) continue;
        if (!parent.closest("rt, rp")) text += n.textContent ?? "";
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.width < 1 || r.height < 1) continue;
          if (
            r.top < -1 ||
            r.bottom > innerHeight + 1 ||
            r.left < -1 ||
            r.right > innerWidth + 1
          )
            cut.add("화면 밖");
          for (
            let e: Element | null = parent;
            e && e !== document.body;
            e = e.parentElement
          ) {
            const s = getComputedStyle(e);
            const b = e.getBoundingClientRect();
            if (
              s.overflowX !== "visible" &&
              (r.right > b.right + 1 || r.left < b.left - 1)
            )
              cut.add("옆이 잘림(줄임표)");
            // 줄 높이보다 큰 글자 칸 여유는 잘림이 아니다: 글자 가운데가 칸 밖이면 잘린 줄
            const mid = (r.top + r.bottom) / 2;
            if (s.overflowY !== "visible" && (mid > b.bottom || mid < b.top))
              cut.add("위아래가 잘림");
          }
          const top = document.elementFromPoint(
            (r.left + r.right) / 2,
            (r.top + r.bottom) / 2,
          );
          if (top && !region.contains(top) && !top.contains(region))
            cut.add("다른 것에 가림");
        }
      }
    }
    return { shown: true, text, cut: [...cut] };
  });

const audioAt = (page: Page) =>
  page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0);

/** 옮긴 자리의 글이 칸에 뜰 때까지 기다린다. 끝내 안 뜨면 마지막에 잰 것을 돌려준다 */
async function measureWhenShown(page: Page, texts: string[]) {
  const want = texts.map(normalize);
  const has = (f: Fit) => {
    const got = normalize(f.text);
    return f.shown && want.every((w) => got.includes(w));
  };
  const deadline = Date.now() + 5000;
  let fit = await measure(page);
  while (!has(fit) && Date.now() < deadline) {
    await page.waitForTimeout(100);
    fit = await measure(page);
  }
  return { fit, complete: has(fit) };
}

/** 강 화면을 그 곡이 올라 있는 재생기로 열고, 한 번 튼 뒤 그 자리에 멈춰 세운다 */
export async function openAt(
  page: Page,
  c: Pick<Case, "book" | "lesson" | "queue" | "index" | "at">,
) {
  await page.addInitScript(
    (state) => {
      localStorage.setItem("sj-player", JSON.stringify({ state, version: 0 }));
    },
    {
      queue: c.queue,
      index: c.index,
      rate: 1,
      repeat: "off",
      shadowGap: false,
    },
  );
  await page.goto(
    c.book === "ilmuta"
      ? `/ilmuta/${c.lesson}?step=lecture`
      : `/ilmunta/${c.lesson}`,
  );
  await page
    .locator("[data-inline-player]")
    .locator("visible=true")
    .getByRole("button", { name: "재생", exact: true })
    .click();
  await page.waitForFunction(
    () => (document.querySelector("audio")?.currentTime ?? 0) > 0,
    undefined,
    { timeout: 15_000 },
  );
  await seekPaused(page, c.at);
}

export const seekPaused = (page: Page, sec: number) =>
  page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (!a) return;
    a.pause();
    a.currentTime = s;
  }, sec);

/**
 * 재생기가 접히거나 펴질 때까지 사람처럼 이어서 굴린다. 접고 편 직후 0.35초의 움직임은
 * 화면이 넘기므로(inline-player.tsx) 한 번 굴려서는 바뀌지 않을 수 있다
 */
const scrollUntil = (page: Page, collapsed: boolean) =>
  page.waitForFunction(
    (want) => {
      const now = !!document.querySelector(
        "[data-inline-player][data-collapsed]",
      );
      if (now !== want) {
        // 손가락으로 굴린다는 신호. 없으면 화면이 소리를 따라 저절로 굴러간 것으로 읽고 펴지 않는다
        dispatchEvent(new Event("touchmove"));
        scrollBy({ top: want ? 40 : -40, behavior: "instant" });
      }
      return now === want;
    },
    collapsed,
    { polling: 100 },
  );

async function enter(page: Page, mode: string) {
  if (mode === "펼친 재생기") {
    // 읽다가 조금 위로 올리면 재생기가 화면 위에 붙은 채 펴진다
    await enter(page, "접힌 재생기");
    await scrollUntil(page, false);
  }
  if (mode === "접힌 재생기") {
    await page.evaluate(() => scrollTo({ top: 600, behavior: "instant" }));
    await scrollUntil(page, true);
  }
  if (mode === "전체 화면") {
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.getByRole("button", { name: "재생 화면 펼치기" }).click();
    await page.getByRole("dialog", { name: "재생 화면" }).waitFor();
  }
}

/**
 * 접힌 재생기로 교재를 읽는 동안, 자막이 바뀌어도 아래 글이 움직이지 않는지. 이어지는 줄 `n`개를
 * 하나씩 옮기며 위 재생기가 문서에서 차지하는 높이를 잰다(그 높이가 바뀌면 아래 글이 그만큼 밀린다)
 */
async function shiftWhileReading(page: Page, starts: number[]) {
  const heights: number[] = [];
  for (const s of starts) {
    await seekPaused(page, s + 0.3);
    await page.waitForFunction(
      (t) =>
        Math.abs((document.querySelector("audio")?.currentTime ?? 0) - t) < 0.1,
      s + 0.3,
    );
    await page.waitForTimeout(120);
    heights.push(
      await page.evaluate(
        () =>
          document.querySelector<HTMLElement>(
            "[data-inline-player][data-collapsed]",
          )?.offsetHeight ?? 0,
      ),
    );
  }
  // 못 찾은 것을 0으로 세면 "변화 없음"으로 헛통과한다
  if (heights.length === 0 || heights.includes(0))
    throw new Error("접힌 재생기를 찾지 못해 높이를 재지 못함");
  return Math.max(...heights) - Math.min(...heights);
}

export async function subtitleFitFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  books: LectureBook[];
  password: string;
}) {
  const { browser, contextOptions, ev, view, books, password } = opts;
  const flow = "subtitle-fit";
  const modes = MODES[view as keyof typeof MODES];

  const first = await browser.newContext(contextOptions);
  await login(await first.newPage(), password, "/");
  const storageState = await first.storageState();
  await first.close();

  const jobs = books.flatMap((book) =>
    longestCases(book).flatMap((c) => SIZES[view].map((size) => ({ c, size }))),
  );

  const run = async ({ c, size }: (typeof jobs)[number]) => {
    const ctx = await browser.newContext({
      ...contextOptions,
      storageState,
      viewport: size,
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10_000);
    // tsx가 화면으로 넘기는 함수에 끼우는 __name이 화면에는 없다(overlap-scan.ts와 같은 까닭)
    await page.addInitScript("globalThis.__name ??= (f) => f");
    // 여기서 들은 자리·기록을 시험 서버에 남기지 않는다(다른 흐름의 판정을 흔든다)
    await page.route("**/api/**", (route) =>
      route.request().method() === "GET" ? route.continue() : route.abort(),
    );
    const name = `${c.book} ${c.item} ${c.why} · 폭 ${size.width}`;
    try {
      await openAt(page, c);
      for (const mode of modes) {
        await enter(page, mode);
        const { fit, complete } = await measureWhenShown(page, c.texts);
        const letters = c.texts.reduce((n, t) => n + [...t].length, 0);
        ev.check({
          flow,
          view,
          name: `자막이 끝까지 보임: ${name} · ${mode}`,
          ok: complete && fit.cut.length === 0,
          detail: `${c.at.toFixed(1)}초(재생 위치 ${(await audioAt(page)).toFixed(1)}초), 자막 ${letters}자, ${
            !fit.shown
              ? "칸이 보이지 않음"
              : !complete
                ? "칸 글이 그 자리 자막과 다름"
                : fit.cut.length
                  ? fit.cut.join("·")
                  : "잘린 글자 없음"
          }`,
          shot: await ev.shot(
            page,
            `${view}-fit-${c.item}-${Math.round(c.at)}-${size.width}-${modes.indexOf(mode as never) + 1}`,
          ),
        });
        if (mode === "접힌 재생기") {
          const t = loadContextTranscript(
            c.book,
            c.item,
            () => true,
            path.join(DATA_ROOT, "content"),
          );
          const starts = (t ? transcriptCues(t) : []).map((q) => q.start);
          const here = starts.findLastIndex((s) => s <= c.at);
          const i = Math.max(0, here - 6);
          const near = starts.filter((_, k) => k >= i && k < i + 12);
          const shift = await shiftWhileReading(page, near);
          ev.check({
            flow,
            view,
            name: `자막이 바뀌어도 읽던 글이 밀리지 않음: ${name}`,
            ok: shift <= 1,
            detail: `이어지는 줄 ${near.length}개 동안 접힌 재생기 높이 변화 ${shift}px`,
          });
          await seekPaused(page, c.at);
        }
      }
    } catch (e) {
      ev.check({
        flow,
        view,
        name: `조작이 끝까지 감: ${name}`,
        ok: false,
        detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
        shot: await ev
          .shot(page, `${view}-fit-${c.item}-${size.width}-error`)
          .catch(() => undefined),
      });
    } finally {
      await ctx.close();
    }
  };
  // 서로 다른 칸이라 넷씩 함께 돌린다
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let j = queue.shift(); j; j = queue.shift()) await run(j);
    }),
  );
}
