// 통계 화면 확인: 실제 교재로 관리자가 강 화면 구역을 옮기면 활동 기록이 서버에 쌓이고, /stats가 그 기록과
// 들은 기록(다른 흐름이 넣은 강의)을 숫자·그림으로 보이는지. 폰·PC에서 카드가 옆으로 넘치지 않는지, 방문자에게도 보이는지.
// 지도: .claude/skills/verify-app/maps/stats.md
// 활동 기록은 두 가지로 넣는다: 화면 조작(일무따 1강 구역 옮기기 → step 줄)과, 날짜를 정한 줄(오늘 출근길 화면 시간,
// 가나 문제 답, 확인 문제 답)을 관리자로 POST /api/activity. clientId가 같아 PC 차례에서는 다시 들어가지 않는다.

import type {
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test";
import type { Evidence } from "../evidence";
import { login } from "./lecture";

const textOf = (loc: Locator) =>
  loc
    .first()
    .evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
    .catch(() => "");

const overflowX = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const CARDS = [
  "calendar",
  "weeks",
  "hours",
  "lectures-ilmuta",
  "lectures-ilmunta",
  "kana",
  "ilmuta-activity",
  "ilmunta-activity",
] as const;

const missing = (checks: Record<string, boolean>) =>
  Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);

/** 오늘 한국 날짜의 h시 m분(ms) */
function todayAt(h: number, m = 0): number {
  const day = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  return Date.parse(
    `${day}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+09:00`,
  );
}

function seedEvents() {
  const base = {
    ok: null as boolean | null,
    data: null,
    ms: null as number | null,
  };
  const ev = (
    id: string,
    patch: Partial<typeof base> & {
      at: number;
      kind: string;
      area: string;
      item: string;
    },
  ) => ({ ...base, clientId: `verify-stats-${id}`, ...patch });
  // 가나 답 10개(7개 맞힘): さ·ち를 헷갈린 장면
  const kana = Array.from({ length: 10 }, (_, i) =>
    ev(`kana-${i}`, {
      at: todayAt(8, 10) + i * 4000,
      kind: "answer",
      area: "kana",
      item: i % 3 === 0 ? "hira:sa" : "hira:a",
      ok: i % 3 !== 0,
      ms: 1500 + i * 200,
    }),
  );
  const quiz = Array.from({ length: 4 }, (_, i) =>
    ev(`quiz-${i}`, {
      at: todayAt(8, 30) + i * 5000,
      kind: "answer",
      area: "ilmuta",
      item: `L1:w:meaning:01-1#${i}`,
      ok: i !== 0,
      ms: 3000,
    }),
  );
  return [
    // 출근길 화면 시간: 가나 20분, 강 화면 15분
    ev("screen-kana", {
      at: todayAt(8, 0),
      kind: "screen",
      area: "kana",
      item: "/kana/lesson/d01",
      ms: 20 * 60_000,
    }),
    ev("screen-ilmuta", {
      at: todayAt(8, 25),
      kind: "screen",
      area: "ilmuta",
      item: "/ilmuta/1",
      ms: 15 * 60_000,
    }),
    ...kana,
    ...quiz,
  ];
}

interface Exported {
  activityEvents: {
    kind: string;
    area: string;
    item: string;
    ms: number | null;
    clientId: string;
  }[];
}

export async function statsFlow(opts: {
  page: Page;
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, browser, contextOptions, ev, view, password } = opts;
  const flow = "stats";
  const tag = `${view}-stats`;

  // 1. 화면 조작: 일무따 1강 첫 구역을 2초 넘게 보고 둘째 구역으로
  await login(page, password, "/ilmuta/1");
  const steps = page.locator('nav[aria-label="학습 단계"] [data-step]');
  const first = await steps.first().getAttribute("data-step");
  await page.waitForTimeout(2600);
  await steps.nth(1).click();
  const sent = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/activity" &&
      r.request().method() === "POST",
    { timeout: 15_000 },
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "hidden",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const flushed = await sent.then((r) => r.status()).catch(() => 0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  // 2. 날짜를 정한 줄 넣기
  const seed = await page.request.post("/api/activity", {
    data: { events: seedEvents() },
  });
  const exported = (await (
    await page.request.get("/api/export")
  ).json()) as Exported;
  const stepRow = exported.activityEvents.find(
    (e) => e.kind === "step" && e.item === `L1:${first}`,
  );
  const kanaAnswers = exported.activityEvents.filter(
    (e) => e.kind === "answer" && e.area === "kana",
  ).length;
  ev.check({
    flow,
    view,
    name: "강 화면 구역 시간이 서버에 쌓임",
    ok: flushed === 200 && seed.status() === 200 && (stepRow?.ms ?? 0) >= 2000,
    detail: `보내기 ${flushed}, 넣기 ${seed.status()}, L1:${first} ${stepRow?.ms ?? "없음"}ms`,
  });

  // 3. 통계 화면
  await page.goto("/stats");
  const present: Record<string, boolean> = {};
  for (const id of CARDS)
    present[id] =
      (await page.locator(`[data-stats-card="${id}"]`).count()) === 1;
  const shownKana = Number(
    await textOf(page.locator('[data-stat="kana-answers"]')),
  );
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const todayLevel = Number(
    (await page
      .locator(`svg:visible rect[data-day="${today}"]`)
      .getAttribute("data-level")
      .catch(() => "0")) ?? 0,
  );
  const peak = await textOf(page.locator('[data-stats-card="hours"] p'));
  const stepShown = await page
    .locator(`[data-step-list="ilmuta"] [data-step="${first}"]`)
    .count();
  const rank = await page.locator("[data-lecture-rank] li").count();
  const over = await overflowX(page);
  const checks = {
    "카드 여덟 개": missing(present).length === 0,
    [`가나 푼 문제 ${kanaAnswers}`]: shownKana === kanaAnswers,
    "오늘 칸 칠해짐(35분 넘게 → 셋째 단계)": todayLevel >= 3,
    "가장 많이 한 때 8시대": peak.includes("8시대"),
    "강 화면 구역 시간 줄": stepShown === 1,
    "강의 순위(다른 흐름이 넣은 끝까지 들은 강)": rank > 0,
    "옆으로 넘치지 않음": over <= 1,
  };
  ev.check({
    flow,
    view,
    name: "통계 화면 숫자·칸",
    ok: missing(checks).length === 0,
    detail:
      missing(checks).length === 0
        ? `카드 ${CARDS.length}, 가나 문제 ${shownKana}, 오늘 단계 ${todayLevel}, 강의 순위 ${rank}줄, 넘침 ${over}px`
        : `틀림: ${missing(checks).join(", ")} (가나 ${shownKana}/${kanaAnswers}, 오늘 ${todayLevel}, 순위 ${rank}, 넘침 ${over}, 카드 없음 ${missing(present).join("·")})`,
    shot: await ev.shot(page, `${tag}-top`),
  });

  // 카드마다 그림(겹침·잘림·빈 칸을 눈으로 본다)
  const shots: string[] = [];
  for (const id of ["weeks", "lectures-ilmuta", "kana", "ilmuta-activity"]) {
    await page.locator(`[data-stats-card="${id}"]`).scrollIntoViewIfNeeded();
    shots.push(await ev.shot(page, `${tag}-${id}`));
  }
  ev.check({
    flow,
    view,
    name: "카드 그림",
    ok: shots.length === 4,
    detail: `그림 ${shots.length}장(직접 열어 겹침·잘림 확인)`,
    shot: shots[2],
  });

  // 4. 방문자도 같은 숫자를 본다
  const visitor = await browser.newContext(contextOptions);
  try {
    const v = await visitor.newPage();
    await v.goto("/stats");
    const visitorKana = Number(
      await textOf(v.locator('[data-stat="kana-answers"]')),
    );
    ev.check({
      flow,
      view,
      name: "방문자에게도 같은 기록",
      ok: visitorKana === shownKana,
      detail: `방문자 가나 문제 ${visitorKana}, 관리자 ${shownKana}`,
    });
  } finally {
    await visitor.close();
  }
}
