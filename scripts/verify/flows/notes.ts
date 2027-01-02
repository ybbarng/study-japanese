// 음성 하나를 처음부터 끝까지 줄마다 옮겨 가며, 화면이 짚는 교재 글·지금 하는 말·자막 목록이 그 자리와 맞는지,
// 화면이 위로 되감기지 않는지 본다. --all-lessons면 두 책의 모든 강·과. 지도: .claude/skills/verify-app/maps/notes.md
// 판정 줄에는 교재 글을 넣지 않는다(항목·시각·개수만).

import path from "node:path";
import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import {
  type ContextCue,
  cueIndexAt,
  transcriptCues,
} from "@/lib/context/cues";
import { loadContextTranscript } from "@/lib/context/server";
import { shownText } from "@/lib/context/spoken-part";
import { loadIlmunta } from "@/lib/ilmunta/load";
import { lessonTracks } from "@/lib/ilmunta/tracks";
import { noteTrack } from "@/lib/ilmuta/note-marks";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import { indexAt } from "@/lib/player/follow";
import type { Track } from "@/lib/player/queue";
import { loadIlmuta } from "@/lib/textbook/load";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { type LectureBook, normalize } from "../judge";
import { login } from "./lecture";
import { openAt } from "./subtitle-fit";

const FLOW = "notes";
/** 한꺼번에 여는 화면 수 */
const PAGES = 6;

/** 재생 위치 하나에서 화면이 보여야 할 것 */
interface Moment {
  at: number;
  /** 짚을 교재 글(data-note). null이면 아무것도 짚지 않는다 */
  note: string | null;
  /** 회화의 몇째 바퀴(없으면 -1) */
  part: number;
  /** 지금 자막 줄 차례와 글 */
  cue: number;
  texts: string[];
}

/** 이 줄이 떴을 때 칸에 있어야 할 글. 문장 여럿이면 사이에 뜻이 끼므로 문장마다 */
function textsOf(cue: ContextCue): string[] {
  return cue.card?.whole && cue.card.sentences.length > 1
    ? cue.card.sentences.map((s) => s.ja)
    : [shownText(cue)];
}

interface Job {
  book: LectureBook;
  lesson: number;
  queue: Track[];
  index: number;
  kind: string;
  moments: Moment[];
}

interface Wrong {
  at: number;
  why: string;
}

function jobsOf(book: LectureBook, only: number | null): Job[] {
  const dir = path.join(DATA_ROOT, "content");
  const jobs: Job[] = [];
  const add = (
    lesson: number,
    queue: Track[],
    notes: (
      item: string,
      cues: ReturnType<typeof transcriptCues>,
    ) => ReturnType<typeof noteTrack>,
    kindOf: (item: string) => string,
  ) =>
    queue.forEach((t, index) => {
      const transcript = loadContextTranscript(book, t.item, () => true, dir);
      if (!transcript) return;
      const cues = transcriptCues(transcript);
      const { marks, parts } = notes(t.item, cues);
      // 표시나 자막이 바뀌는 때마다 그 0.15초 뒤. 바로 이어 또 바뀌는 자리는 다음 것으로 본다
      const starts = [...marks, ...cues]
        .map((x) => x.start)
        .toSorted((a, b) => a - b);
      const moments = starts.flatMap((s, i): Moment[] => {
        if (i + 1 < starts.length && starts[i + 1] - s < 0.35) return [];
        const at = s + 0.15;
        const cue = cueIndexAt(cues, at);
        return [
          {
            at,
            note: marks[indexAt(marks, at)]?.target ?? null,
            part: indexAt(parts, at),
            cue,
            texts: cue < 0 ? [] : textsOf(cues[cue]).map(normalize),
          },
        ];
      });
      jobs.push({
        book,
        lesson,
        queue,
        index,
        kind: kindOf(t.item),
        moments,
      });
    });
  if (book === "ilmuta")
    for (const l of loadIlmuta(dir)?.lessons ?? []) {
      if (only !== null && l.no !== only) continue;
      add(
        l.no,
        lessonQueue(l),
        (item, cues) => noteTrack(l, item, cues),
        (item) => l.examples.find((e) => e.id === item)?.kind ?? "lecture",
      );
    }
  else
    for (const l of loadIlmunta(dir)?.lessons ?? []) {
      if (only !== null && l.no !== only) continue;
      add(
        l.no,
        lessonTracks(l),
        () => ({ marks: [], parts: [] }),
        (item) => (item.startsWith("L") ? "lecture" : "example"),
      );
    }
  return jobs;
}

/** 음성 하나를 보는 가장 긴 시간. 가장 긴 강의도 1분쯤이다 */
const WALK_MAX_MS = 240_000;

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error(`${ms / 1000}초 넘게 멎음`)), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** 화면 안에서 줄마다 옮기며 본다(줄마다 밖에서 부르면 몇 배 느리다) */
const walk = (page: Page, moments: Moment[]) =>
  page.evaluate(async (list): Promise<Wrong[]> => {
    const a = document.querySelector("audio");
    if (!a) return [{ at: 0, why: "재생기가 없음" }];
    // 부드러운 굴리기는 끝나기를 기다려야 하므로 곧바로 옮기게 바꾼다(어디로 굴리는지는 같다)
    const original = window.scrollTo.bind(window);
    window.scrollTo = ((o: ScrollToOptions) =>
      original({ ...o, behavior: "instant" })) as typeof window.scrollTo;
    const plain = (s: string) =>
      s.replace(/[\s　、。，．,.!?！？「」『』（）()…・~〜ー-]/g, "");
    const seen = (el: Element) => el.getClientRects().length > 0;
    const textOf = (el: Element) => {
      const copy = el.cloneNode(true) as Element;
      for (const rt of copy.querySelectorAll("rt, rp")) rt.remove();
      return plain(copy.textContent ?? "");
    };
    const frames = (n: number) =>
      new Promise<void>((done) => {
        const step = (k: number) =>
          k === 0 ? done() : requestAnimationFrame(() => step(k - 1));
        step(n);
      });
    const look = (m: Moment): string | null => {
      const marked = [...document.querySelectorAll("[data-note]")]
        .filter(
          (e) =>
            e.matches('[aria-current="true"]') ||
            e.querySelector('[aria-current="true"]'),
        )
        .map((e) => e.getAttribute("data-note"));
      if (marked.join() !== (m.note ?? ""))
        return `짚은 글 ${marked.join() || "없음"}, 맞는 글 ${m.note ?? "없음"}`;
      const rows = [
        ...document.querySelectorAll('[data-cue] > [aria-current="true"]'),
      ].filter(seen);
      const row = rows[0]?.parentElement?.getAttribute("data-cue");
      if (row !== undefined && Number(row) !== m.cue)
        return `자막 목록 ${row}번째, 맞는 줄 ${m.cue}번째`;
      if (m.cue >= 0) {
        const regions = [
          ...document.querySelectorAll('section[aria-label="지금 하는 말"]'),
        ].filter(seen);
        if (regions.length === 0) return "지금 하는 말 칸이 없음";
        if (!regions.some((r) => m.texts.every((t) => textOf(r).includes(t))))
          return `지금 하는 말이 그 자리 자막과 다름(재생 위치 ${a.currentTime.toFixed(2)}초, 옮기는 중 ${a.seeking}, 준비 ${a.readyState}, 보인 글 ${regions.map(textOf).join("|").slice(0, 80) || "없음"})`;
      }
      return null;
    };
    const wrong: Wrong[] = [];
    let before: { y: number; part: number; note: string | null } | null = null;
    for (const m of list) {
      // 옮긴 자리가 끝내 열리지 않으면 이 음성을 끝에 다시 본다(끝없이 기다리면 확인 전체가 멎는다)
      const go = (at: number) =>
        new Promise<"seeked" | "error">((r, fail) => {
          a.addEventListener("seeked", () => r("seeked"), { once: true });
          a.addEventListener("error", () => r("error"), { once: true });
          setTimeout(() => fail(new Error(`${m.at}초로 옮기지 못함`)), 20_000);
          a.currentTime = at;
        });
      // 크롬이 풀지 못하는 프레임이면 재생기처럼 조금 비켜 다시 연다(lib/player/broken-spot.ts)
      if ((await go(m.at)) === "error" && a.error?.code === 3) {
        a.load();
        await go(m.at + 0.1);
      }
      let why: string | null = "";
      for (let t = 0; t < 40 && why !== null; t++) {
        await frames(1);
        why = look(m);
      }
      await frames(1);
      if (why) wrong.push({ at: m.at, why });
      const el = m.note
        ? document.querySelector(`[data-note="${m.note}"]`)
        : null;
      const staged = [
        ...document.querySelectorAll("[data-lecture-stage]"),
      ].some(seen);
      if (el && !staged) {
        const hidden = () => {
          const r = el.getBoundingClientRect();
          const mid = (r.top + Math.min(r.bottom, r.top + 200)) / 2;
          if (mid < 0 || mid > innerHeight) return "짚은 글이 화면 밖";
          const top = document.elementFromPoint((r.left + r.right) / 2, mid);
          return top?.closest("[data-player-bar]")
            ? "짚은 글이 재생기에 가림"
            : null;
        };
        // 재생기가 접히며 글이 밀린 자리는 화면이 멎은 뒤 바로잡는다(use-follow-scroll.ts SETTLE_MS)
        if (!before) await new Promise((r) => setTimeout(r, 1600));
        for (let t = 0; t < 120 && hidden(); t++) await frames(1);
        const why = hidden();
        if (why) wrong.push({ at: m.at, why });
        if (before && before.part === m.part && scrollY < before.y - 40)
          wrong.push({
            at: m.at,
            why: `같은 바퀴에서 화면이 위로 ${Math.round(before.y - scrollY)}px(${before.note} → ${m.note})`,
          });
        before = { y: scrollY, part: m.part, note: m.note };
      }
    }
    return wrong;
  }, moments);

export async function notesFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  books: LectureBook[];
  lesson: number;
  all: boolean;
  password: string;
}) {
  const { browser, contextOptions, ev, view, books, password } = opts;
  const first = await browser.newContext(contextOptions);
  await login(await first.newPage(), password, "/");
  const storageState = await first.storageState();
  await first.close();

  const jobs = books.flatMap((b) => jobsOf(b, opts.all ? null : opts.lesson));
  const groups = new Map<
    string,
    { files: number; moments: number; wrong: string[]; shot?: string }
  >();
  /** 화면을 여러 개 여느라 늦어 중간에 멈춘 음성. 끝에 하나씩 다시 본다 */
  const late: Job[] = [];
  const run = async (job: Job, again = false) => {
    const item = job.queue[job.index].item;
    const name = `${job.book} ${job.kind}`;
    const group: {
      files: number;
      moments: number;
      wrong: string[];
      shot?: string;
    } = groups.get(name) ?? { files: 0, moments: 0, wrong: [] };
    groups.set(name, group);
    // 종류마다 첫 음성 하나는 눈으로도 본다
    const shoot = group.files === 0 && job.moments.length > 0;
    if (!again) {
      group.files++;
      group.moments += job.moments.length;
    }
    const ctx = await browser.newContext({ ...contextOptions, storageState });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    await page.addInitScript("globalThis.__name ??= (f) => f");
    // 여기서 들은 자리·기록을 시험 서버에 남기지 않는다
    await page.route("**/api/**", (r) =>
      r.request().method() === "GET" ? r.continue() : r.abort(),
    );
    try {
      await openAt(page, { ...job, at: 0.1 });
      const wrong = await within(WALK_MAX_MS, walk(page, job.moments));
      if (shoot) {
        // 3/5쯤(회화는 따라 말하기 바퀴)
        await walk(page, [job.moments[Math.floor(job.moments.length * 0.6)]]);
        group.shot = await ev.shot(page, `${view}-notes-${job.book}-${item}`);
      }
      if (wrong.length > 0) {
        group.wrong.push(
          `${item} ${wrong.length}곳(${wrong[0].at.toFixed(1)}초 ${wrong[0].why})`,
        );
        ev.log("notes-wrong", { view, item, wrong });
      }
    } catch (e) {
      if (!again) late.push(job);
      else
        group.wrong.push(
          `${item} 중간에 멈춤: ${String(e).split("\n")[0].slice(0, 160)}`,
        );
    } finally {
      await ctx.close();
    }
  };
  const queue = [...jobs];
  await Promise.all(
    Array.from({ length: PAGES }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        await run(job);
        const seen = jobs.length - queue.length;
        if (seen % 50 === 0) console.log(`${view} ${seen}/${jobs.length}`);
      }
    }),
  );
  if (late.length > 0) console.log(`${view} 다시 볼 음성 ${late.length}개`);
  for (const job of late) await run(job, true);
  for (const [name, g] of groups)
    ev.check({
      flow: FLOW,
      view,
      name: `짚는 글·자막이 소리와 맞고 화면이 되감기지 않음: ${name}`,
      shot: g.shot,
      ok: g.wrong.length === 0 && g.moments > 0,
      detail: `음성 ${g.files}개의 ${g.moments}자리, 어긋난 음성 ${g.wrong.length}개${g.wrong.length ? `: ${g.wrong.slice(0, 12).join(" / ")}` : ""}`,
    });
}
