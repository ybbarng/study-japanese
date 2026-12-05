// 이어 듣기 확인: 실제 교재 강의를 듣다 멈추면 그 자리를 남겨, 다른 기기(같은 로그인, 새 브라우저 칸)에서
// 같은 강을 열면 재생 카드에 "m:ss부터 이어 듣기"가 보이고 그 자리 3초 앞에서 시작하는지, "처음부터"로 0초가
// 되는지, 끝 무렵까지 들은 강의는 처음부터 트는지, 방문자는 자기 브라우저 안에서만 이어 듣는지. 폰·PC 모두.
// 지도: .claude/skills/verify-app/maps/resume.md
// 다른 흐름이 쓰지 않는 강(9강)을 쓰고, 끝날 때 자리를 지워 둔다(같은 인스턴스를 폰→PC로 쓴다).

import type {
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test";
import type { Evidence } from "../evidence";
import { login } from "./lecture";

const LESSON = 9;
const ITEM = "L09";
const PATH = `/ilmuta/${LESSON}?step=lecture`;
/** 멈출 자리(초). 실제 강의는 몇 분이라 처음 10초 뒤·90% 전이다 */
const STOP_SEC = 200;
const VISITOR_STOP_SEC = 120;

type Entry = { book: string; item: string; sec: number; cleared?: true };

const card = (page: Page): Locator =>
  page.getByRole("button", { name: /^이 강 강의/ }).first();

const textOf = (loc: Locator) =>
  loc
    .evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
    .catch(() => "");

const audio = (page: Page) =>
  page.evaluate(() => {
    const a = document.querySelector("audio");
    return a
      ? { t: a.currentTime, paused: a.paused, duration: a.duration }
      : null;
  });

async function waitUntil(fn: () => Promise<boolean>, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function playing(page: Page) {
  return waitUntil(async () => {
    const a = await audio(page);
    return !!a && !a.paused && a.t > 0;
  }, 20_000);
}

/** 재생 중인 강의를 sec초로 옮기고 멈춘다(사용자가 멈춘 것과 같은 pause 이벤트) */
async function stopAt(page: Page, sec: number) {
  await page.evaluate(async (to) => {
    const a = document.querySelector("audio");
    if (!a) throw new Error("audio 없음");
    await new Promise<void>((done) => {
      a.addEventListener("seeked", () => done(), { once: true });
      a.currentTime = to;
    });
    a.pause();
  }, sec);
}

async function serverEntry(page: Page): Promise<Entry | null> {
  const res = await page.request.get("/api/state/player-resume");
  const doc = (await res.json()) as {
    value: { entries: Record<string, Entry> };
  } | null;
  return (
    Object.values(doc?.value.entries ?? {}).find(
      (e) => e.book === "ilmuta" && e.item === ITEM,
    ) ?? null
  );
}

const mmss = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export async function resumeFlow(opts: {
  page: Page;
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "resume";
  const tag = `${view}-resume`;
  const label = `${mmss(STOP_SEC - 3)}부터 이어 듣기`;

  // 1. 이 기기: 강의를 듣다 멈춘다
  await login(page, password, PATH);
  await card(page).click();
  const started = await playing(page);
  await stopAt(page, STOP_SEC);
  const saved = await waitUntil(
    async () => (await serverEntry(page))?.sec === STOP_SEC,
    15_000,
  );
  const entry = await serverEntry(page);
  ev.check({
    flow,
    view,
    name: "멈춘 자리가 서버에 올라감",
    ok: started && saved,
    detail: `재생 ${started ? "됨" : "안 됨"}, 서버 자리 ${entry ? `${entry.sec}초${entry.cleared ? "(지움)" : ""}` : "없음"}`,
    shot: await ev.shot(page, `${tag}-1-stopped`),
  });

  // 2. 다른 기기(새 브라우저 칸, 같은 로그인): 카드에 이어 들을 자리, 누르면 3초 앞부터
  const other = await opts.browser.newContext(opts.contextOptions);
  try {
    const p2 = await other.newPage();
    await login(p2, password, PATH);
    const shown = await waitUntil(
      async () => (await textOf(card(p2))).includes(label),
      15_000,
    );
    await card(p2).scrollIntoViewIfNeeded();
    ev.check({
      flow,
      view,
      name: "다른 기기 재생 카드에 이어 들을 자리",
      ok: shown,
      detail: `기대 "${label}", 카드 "${(await textOf(card(p2))).slice(0, 80)}"`,
      shot: await ev.shot(p2, `${tag}-2-card`),
    });
    await card(p2).click();
    const p2Started = await playing(p2);
    const at = (await audio(p2))?.t ?? -1;
    const notice = p2.locator("[data-resume-notice]");
    const noticeText = await textOf(notice);
    ev.check({
      flow,
      view,
      name: "다른 기기에서 멈춘 자리 3초 앞부터 시작하고 '처음부터'가 보임",
      ok:
        p2Started &&
        at >= STOP_SEC - 4 &&
        at < STOP_SEC + 3 &&
        noticeText.includes("처음부터"),
      detail: `시작 ${at.toFixed(1)}초, 알림 "${noticeText}"`,
      shot: await ev.shot(p2, `${tag}-3-resumed`),
    });

    await notice.getByRole("button", { name: "처음부터" }).click();
    const restarted = await waitUntil(
      async () => ((await audio(p2))?.t ?? 99) < 3,
      5000,
    );
    ev.check({
      flow,
      view,
      name: "'처음부터'를 누르면 0초로",
      ok: restarted && (await notice.count()) === 0,
      detail: `위치 ${(await audio(p2))?.t.toFixed(1)}초, 알림 ${await notice.count()}개`,
      shot: await ev.shot(p2, `${tag}-4-from-start`),
    });

    // 3. 끝 무렵(95%)까지 들으면 자리가 지워진다
    await stopAt(p2, STOP_SEC);
    await p2.evaluate(() => document.querySelector("audio")?.play());
    await playing(p2);
    const duration = (await audio(p2))?.duration ?? 0;
    await stopAt(p2, duration * 0.95);
    const cleared = await waitUntil(
      async () => (await serverEntry(p2))?.cleared === true,
      15_000,
    );
    ev.check({
      flow,
      view,
      name: "끝 무렵까지 들으면 서버 자리가 지워짐",
      ok: cleared,
      detail: `길이 ${duration.toFixed(0)}초의 95%에서 멈춤, 서버 ${JSON.stringify(await serverEntry(p2))}`,
    });
  } finally {
    await other.close();
  }

  // 처음 기기로 돌아오면: 옛 자리가 되살아나지 않고 처음부터
  await page.goto(PATH);
  await waitUntil(async () => {
    const raw = await page.evaluate(() => localStorage.getItem("sj-resume"));
    const e = raw
      ? Object.values(
          JSON.parse(raw).state.doc.entries as Record<string, Entry>,
        ).find((x) => x.item === ITEM)
      : null;
    return e?.cleared === true;
  }, 15_000);
  const backText = await textOf(card(page));
  await card(page).click();
  await playing(page);
  const backAt = (await audio(page))?.t ?? -1;
  ev.check({
    flow,
    view,
    name: "끝까지 들은 강의는 처음 기기에서도 처음부터",
    ok: !backText.includes("이어 듣기") && backAt >= 0 && backAt < 3,
    detail: `카드 "${backText.slice(0, 60)}", 시작 ${backAt.toFixed(1)}초`,
    shot: await ev.shot(page, `${tag}-5-back`),
  });
  await page.evaluate(() => document.querySelector("audio")?.pause());

  // 4. 방문자: 자기 브라우저 안에서만
  const visitor = await opts.browser.newContext(opts.contextOptions);
  try {
    const v = await visitor.newPage();
    const before = JSON.stringify(await serverEntry(v));
    await v.goto(PATH);
    await card(v).click();
    await playing(v);
    await stopAt(v, VISITOR_STOP_SEC);
    await v.reload();
    const vLabel = `${mmss(VISITOR_STOP_SEC - 3)}부터 이어 듣기`;
    const vShown = await waitUntil(
      async () => (await textOf(card(v))).includes(vLabel),
      10_000,
    );
    const vCard = await textOf(card(v));
    await card(v).scrollIntoViewIfNeeded();
    const vShot = await ev.shot(v, `${tag}-6-visitor`);
    // 첫 화면 "이어 듣기" 카드
    await v.goto("/");
    const home = v.locator("[data-resume-home]");
    const homeShown = await waitUntil(
      async () => (await textOf(home)).includes(vLabel),
      10_000,
    );
    await home.scrollIntoViewIfNeeded().catch(() => {});
    ev.check({
      flow,
      view,
      name: "첫 화면 '이어 듣기' 카드에 그 강의와 자리",
      ok: homeShown && (await textOf(home)).includes("9강 강의"),
      detail: `카드 "${(await textOf(home)).slice(0, 60)}"`,
      shot: await ev.shot(v, `${tag}-7-home`),
    });
    await home.click();
    await playing(v);
    const homeAt = (await audio(v))?.t ?? -1;
    ev.check({
      flow,
      view,
      name: "첫 화면 카드를 누르면 그 자리 3초 앞부터",
      ok: homeAt >= VISITOR_STOP_SEC - 4 && homeAt < VISITOR_STOP_SEC + 3,
      detail: `시작 ${homeAt.toFixed(1)}초`,
      shot: await ev.shot(v, `${tag}-8-home-played`),
    });
    await v.evaluate(() => document.querySelector("audio")?.pause());
    await new Promise((r) => setTimeout(r, 5000));
    const after = JSON.stringify(await serverEntry(v));
    ev.check({
      flow,
      view,
      name: "방문자는 같은 브라우저에서만 이어 듣고 서버는 그대로",
      ok: vShown && before === after,
      detail: `카드 "${vCard.slice(0, 60)}", 서버 ${before === after ? "그대로" : `바뀜 ${before} → ${after}`}`,
      shot: vShot,
    });
  } finally {
    await visitor.close();
  }
}
