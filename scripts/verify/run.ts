/**
 * 앱 확인: 로컬에 실제 교재로 앱을 띄워 사람처럼 조작하고 그림·로그 증거를 남긴다.
 *
 *   pnpm verify:app [--flows lecture,steady,notes,subtitle-fit,pictures,kana-write,kana-offline,kana-retention,kana-drill,appendix,schedule,buzz,listen-history,resume,stats,overlap] [--book ilmuta,ilmunta] [--lesson 1] [--all-lessons(notes만)]
 *                   [--views phone,desktop] [--no-build] [--min-picture-rate 0.5]
 *
 * 왜: "끝났다"고 했다가 학습자 화면에서 틀린 일이 되풀이됐다(운영 오디오 404, 그림이 낱말 30%에만).
 * 가짜 교재 E2E와 GET만 하는 `pnpm check:prod`가 못 보는 화면 동작(재생 위치가 늘어나는지,
 * 자막이 따라가는지, 써 보기 채점, 그림 붙은 비율)을 실제 교재·실제 브라우저로 본다.
 *
 * 쓰는 법과 기능 지도: .claude/skills/verify-app/SKILL.md
 * 증거: .claude/screenshots/verify/<시각>/ (git 밖) — report.md, summary.json, *.png, events.jsonl, server.log
 * 끝 코드: 실패 판정이 있거나 정리 뒤 증거가 사라졌으면 1.
 * 화면에 찍는 줄에는 교재 글을 넣지 않는다(시각·개수·안내 문구만). 칸 글은 events.jsonl에만.
 */
import { parseArgs } from "node:util";
import {
  type Browser,
  type BrowserContext,
  chromium,
  devices,
} from "@playwright/test";
import { Evidence } from "./evidence";
import { appendixFlow, lectureAsideFlow } from "./flows/appendix";
import { buzzEarlyFlow, buzzFlow } from "./flows/buzz";
import { kanaDrillFlow } from "./flows/kana-drill";
import { kanaOfflineFlow } from "./flows/kana-offline";
import { kanaRetentionFlow } from "./flows/kana-retention";
import { kanaWriteFlow } from "./flows/kana-write";
import { lectureFlow, picturesFlow } from "./flows/lecture";
import { listenHistoryFlow } from "./flows/listen-history";
import { notesFlow } from "./flows/notes";
import { overlapFlow } from "./flows/overlap";
import { resumeFlow } from "./flows/resume";
import { scheduleFlow } from "./flows/schedule";
import { statsFlow } from "./flows/stats";
import { steadyFlow } from "./flows/steady";
import { subtitleFitFlow } from "./flows/subtitle-fit";
import {
  assertLocal,
  build,
  type Instance,
  preflight,
  start,
  stop,
} from "./instance";
import type { LectureBook } from "./judge";

const { values } = parseArgs({
  options: {
    flows: {
      type: "string",
      default:
        "lecture,steady,notes,subtitle-fit,pictures,kana-write,kana-offline,kana-retention,kana-drill,appendix,schedule,buzz,listen-history,resume,stats,overlap",
    },
    lesson: { type: "string", default: "1" },
    "all-lessons": { type: "boolean", default: false },
    book: { type: "string", default: "ilmuta,ilmunta" },
    views: { type: "string", default: "phone,desktop" },
    "no-build": { type: "boolean", default: false },
    "min-picture-rate": { type: "string", default: "0.5" },
  },
});
const flows = new Set(values.flows.split(","));
const views = values.views.split(",");
const lesson = Number(values.lesson);
const books = values.book.split(",") as LectureBook[];
for (const b of books)
  if (b !== "ilmuta" && b !== "ilmunta")
    throw new Error(`모르는 책: ${b}(ilmuta·ilmunta)`);
const minRate = Number(values["min-picture-rate"]);

const VIEWPORTS = {
  // 평일엔 안드로이드 폰(412px), 주말엔 PC(1440px)
  phone: { ...devices["Pixel 7"] },
  desktop: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1440, height: 900 },
  },
} as const;

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const ev = new Evidence(stamp);
let inst: Instance | null = null;
let browser: Browser | null = null;
let preflightLines: string[] = [];
let cleanupLines: string[] = [];

async function cleanup() {
  await browser?.close().catch(() => {});
  browser = null;
  if (inst) cleanupLines = await stop(inst);
  inst = null;
}

for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, async () => {
    await cleanup();
    process.exit(130);
  });

async function main() {
  console.log(`증거 폴더: ${ev.dir}`);
  preflightLines = preflight({ needBuild: values["no-build"] });
  if (!values["no-build"]) {
    console.log("빌드 중(pnpm build)…");
    await build(ev.file("build.log"));
  }
  inst = await start(ev.file("server.log"));
  assertLocal(inst.baseUrl);
  console.log(
    `띄움: ${inst.baseUrl} (프로세스 묶음 ${inst.pid}, 임시 DB ${inst.dataDir})`,
  );
  preflightLines.push(
    `띄움: ${inst.baseUrl}, 프로세스 묶음 ${inst.pid}, 임시 DB ${inst.dataDir}`,
  );

  browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  });
  const base = inst.baseUrl;
  // 로컬 밖으로 나가는 요청은 막고 기록한다(운영 서버·바깥 서비스를 부르지 않는다)
  const blockOutside = (ctx: BrowserContext) =>
    ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (
        u.protocol === "data:" ||
        u.protocol === "blob:" ||
        u.host === new URL(base).host
      )
        return route.continue();
      ev.log("blocked", { url: u.origin + u.pathname });
      return route.abort();
    });
  for (const view of views) {
    const vp = VIEWPORTS[view as keyof typeof VIEWPORTS];
    if (!vp) throw new Error(`모르는 화면: ${view}`);
    const ctx = await browser.newContext({
      ...vp,
      baseURL: base,
      locale: "ko-KR",
      timezoneId: "Asia/Seoul",
    });
    await blockOutside(ctx);
    const page = await ctx.newPage();
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning")
        ev.log("console", {
          view,
          type: m.type(),
          text: m.text().slice(0, 300),
        });
    });
    page.on("pageerror", (e) =>
      ev.log("pageerror", { view, text: String(e).slice(0, 300) }),
    );
    page.on("response", (r) => {
      const p = new URL(r.url()).pathname;
      if (p.startsWith("/media/") || p.startsWith("/api/") || r.status() >= 400)
        ev.log("response", {
          view,
          status: r.status(),
          path: decodeURIComponent(p),
        });
    });

    const step = async (name: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (e) {
        ev.check({
          flow: name,
          view,
          name: "조작이 끝까지 감",
          ok: false,
          detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
          shot: await ev
            .shot(page, `${view}-${name}-error`)
            .catch(() => undefined),
        });
      }
    };
    if (flows.has("lecture"))
      for (const book of books)
        await step(book === "ilmuta" ? "lecture" : "lecture-ilmunta", () =>
          lectureFlow({
            page,
            ev,
            view,
            book,
            lesson,
            password: inst?.password ?? "",
          }),
        );
    if (flows.has("steady"))
      await step("steady", () =>
        steadyFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          lesson: Number(values.lesson),
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("notes"))
      await step("notes", () =>
        notesFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          books,
          lesson,
          all: values["all-lessons"],
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("subtitle-fit"))
      // 자막 잘림: 가장 긴 자막마다 새 칸에서
      await step("subtitle-fit", () =>
        subtitleFitFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          books,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("appendix")) {
      await step("appendix", () =>
        appendixFlow({ page, ev, view, password: inst?.password ?? "" }),
      );
      await step("lecture-aside", () =>
        lectureAsideFlow({ page, ev, view, password: inst?.password ?? "" }),
      );
    }
    if (flows.has("pictures") && view === "desktop" && books.includes("ilmuta"))
      await step("pictures", () =>
        picturesFlow({ page, ev, view, lesson, minRate }),
      );
    if (flows.has("kana-write")) {
      // 써 보기는 로그인하지 않은 방문자로(쿠키 없는 새 칸)
      const anon = await browser.newContext({
        ...vp,
        baseURL: base,
        locale: "ko-KR",
        timezoneId: "Asia/Seoul",
      });
      const p2 = await anon.newPage();
      await step("kana-write", () => kanaWriteFlow({ page: p2, ev, view }));
      await anon.close();
    }
    if (flows.has("schedule"))
      await step("schedule", () =>
        scheduleFlow({
          page,
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("buzz"))
      await step("buzz", () =>
        buzzFlow({ page, ev, view, password: inst?.password ?? "" }),
      );
    if (flows.has("listen-history"))
      await step("listen-history", () =>
        listenHistoryFlow({
          page,
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("resume"))
      // 이어 듣기: 다른 기기는 같은 로그인의 새 칸, 방문자는 쿠키 없는 새 칸
      await step("resume", () =>
        resumeFlow({
          page,
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("stats"))
      // 통계는 다른 흐름이 넣은 들은 기록도 보이므로 그 흐름들 뒤에
      await step("stats", () =>
        statsFlow({
          page,
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("overlap"))
      await step("overlap", () =>
        overlapFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
          password: inst?.password ?? "",
        }),
      );
    if (flows.has("kana-retention"))
      // 기억 유지도 방문자로, 볼 것마다 기록을 넣은 새 칸에서
      await step("kana-retention", () =>
        kanaRetentionFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
        }),
      );
    if (flows.has("kana-drill"))
      // 빠르게 쓰기도 방문자로, 볼 것마다 기록을 넣은 새 칸에서
      await step("kana-drill", () =>
        kanaDrillFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
        }),
      );
    if (flows.has("kana-offline"))
      // 가나 받아 두기도 방문자로, 칸마다 새로(받은 것이 없는 칸에서 시작)
      await step("kana-offline", () =>
        kanaOfflineFlow({
          browser: browser as Browser,
          contextOptions: {
            ...vp,
            baseURL: base,
            locale: "ko-KR",
            timezoneId: "Asia/Seoul",
          },
          ev,
          view,
        }),
      );
    await ctx.close();
  }

  // 버즈챌린지 일찍 시작: 1~60강을 모두 들은 기록을 넣어 강 화면·재생 기록 흐름을 흔들므로 모든 흐름 뒤에 화면마다
  if (flows.has("buzz"))
    for (const view of views) {
      const vp = VIEWPORTS[view as keyof typeof VIEWPORTS];
      const ctx = await browser.newContext({
        ...vp,
        baseURL: base,
        locale: "ko-KR",
        timezoneId: "Asia/Seoul",
      });
      await blockOutside(ctx);
      const page = await ctx.newPage();
      try {
        await buzzEarlyFlow({
          page,
          ev,
          view,
          password: inst?.password ?? "",
        });
      } catch (e) {
        ev.check({
          flow: "buzz",
          view,
          name: "일찍 시작 조작이 끝까지 감",
          ok: false,
          detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
          shot: await ev
            .shot(page, `${view}-buzz-early-error`)
            .catch(() => undefined),
        });
      }
      await ctx.close();
    }
}

async function run() {
  let fatal: unknown = null;
  try {
    await main();
  } catch (e) {
    fatal = e;
    ev.check({
      flow: "instance",
      view: "-",
      name: "띄우기·점검",
      ok: false,
      detail: String(e).split("\n")[0].slice(0, 300),
    });
  }
  await cleanup();
  ev.write({
    cleanup: cleanupLines,
    preflight: preflightLines,
    baseUrl: preflightLines
      .find((l) => l.startsWith("띄움"))
      ?.split(",")[0]
      .slice(4),
  });
  for (const l of cleanupLines) console.log(l);
  // 정리가 증거를 지웠으면 실패로 본다
  const lost = ev.verifyKept();
  for (const l of lost) console.log(`실패 증거 사라짐: ${l}`);
  const failed = ev.checks.filter((c) => !c.ok).length;
  console.log(
    `\n판정 ${ev.checks.length}개, 실패 ${failed}개. 보고서: ${ev.file("report.md")}`,
  );
  if (
    fatal ||
    failed > 0 ||
    lost.length > 0 ||
    cleanupLines.some((l) => l.startsWith("남음"))
  )
    process.exit(1);
}

void run();
