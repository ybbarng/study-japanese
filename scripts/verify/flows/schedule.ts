// 기대 일정 확인: 실제 교재(0~60강)로 일무따 지도·강 화면·첫 화면에 기대 날짜와 빠름·지연·요약이 맞게 보이는지,
// 가나 홈 레슨 목록에 레슨마다 날짜와 상태가 보이는지. 폰·PC 모두 옆으로 넘치지 않는지.
// 지도: .claude/skills/verify-app/maps/schedule.md
// 일무따 진도는 임시 DB에 관리자로 들은 기록을 넣고(2강 12/20, 4강 1/12), 날짜는 ?now=로 넣는다.
// 기록보다 앞선 날짜로 보면 그 기록은 아직 없는 것으로 판정되므로 같은 기록으로 시작 전·뒤를 다 본다.
// 가나는 로그인하지 않은 방문자 칸의 localStorage에 레슨 완료 기록을 넣고 Playwright clock으로 날짜를 고정한다.

import type {
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test";
import { LESSONS } from "@/lib/kana/lessons";
import type { Evidence } from "../evidence";
import { login } from "./lecture";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const at = (path: string, iso: string) =>
  `${path}?now=${encodeURIComponent(`${iso}+09:00`)}`;

const textOf = (loc: Locator) =>
  loc
    .first()
    .evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
    .catch(() => "");

/** 옆으로 넘치는 폭(px). 1 넘으면 가로 굴림이 생긴다 */
const overflowX = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function seedIlmuta(page: Page) {
  const ev = (item: string, iso: string) => ({
    clientId: `verify-schedule-${item}`,
    book: "ilmuta",
    item,
    kind: "lecture",
    startedAt: kst(iso),
    listenedSec: 600,
    completed: true,
  });
  const res = await page.request.post("/api/listen", {
    data: {
      events: [ev("L02", "2026-12-20T10:00"), ev("L04", "2027-01-12T10:00")],
    },
  });
  return res.status();
}

export async function scheduleFlow(opts: {
  page: Page;
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "schedule";
  const tag = `${view}-schedule`;

  await login(page, password, "/ilmuta");
  const status = await seedIlmuta(page);
  ev.check({
    flow,
    view,
    name: "들은 기록 넣기",
    ok: status === 200,
    detail: `POST /api/listen ${status}(2강 12/20, 4강 1/12; 같은 clientId라 두 번째 화면에서는 다시 들어가지 않음)`,
  });
  const summary = page.getByRole("region", { name: "기대 일정" });
  const row = (no: number) => page.locator(`#lesson-${no}`);

  // 0. 첫 화면(시작 전 12/5, 끝낸 것 없음): 날짜가 아니라 진도로 고른 다음 할 것 카드가 첫 화면 높이 안에 보인다
  await page.goto(at("/", "2026-12-05T09:00"));
  const nextCard = page
    .getByRole("region", { name: "오늘 할 것" })
    .locator("a, button")
    .first();
  const box = await nextCard
    .waitFor({ timeout: 5000 })
    .then(() => nextCard.boundingBox())
    .catch(() => null);
  const viewH = page.viewportSize()?.height ?? 0;
  const todayText = await textOf(
    page.getByRole("region", { name: "오늘 할 것" }),
  );
  ev.check({
    flow,
    view,
    name: "첫 화면(시작 전)에 다음 할 것이 첫 화면 높이 안에",
    ok:
      box !== null &&
      box.y + box.height <= viewH &&
      // 일무따 카드는 넣어 둔 2강 기록(12/20)을 이미 들은 것으로 보고 고른다(이어 하기는 미래 기록을 거르지 않음).
      // 토요일이라 2강 문장 쓰기가 나온다. 여기서는 진도로 고른 일무따·가나 카드가 맨 위에 있는지만 본다
      todayText.includes("일무따") &&
      todayText.includes("가나 · 첫 레슨"),
    detail: box
      ? `첫 카드 아래 끝 ${Math.round(box.y + box.height)}px / 화면 ${viewH}px · "${todayText.slice(0, 80)}"`
      : "오늘 할 것 카드 없음",
    shot: await ev.shot(page, `${tag}-home-before-start`),
  });

  // 1. 시작 전, 아직 끝낸 강 없음(기록이 12/20이라 12/10에는 없는 것으로 본다)
  await page.goto(at("/ilmuta", "2026-12-10T09:00"));
  const s1 = await textOf(summary);
  const r1 = await textOf(row(1));
  const lateCount1 = await page.locator('[data-pace="late"]').count();
  ev.check({
    flow,
    view,
    name: "시작 전 안내와 날짜",
    ok:
      s1.includes("1월 1일 시작") &&
      r1.includes("1/1 (금)") &&
      lateCount1 === 0,
    detail: `요약 "${s1.slice(0, 80)}", 1강 줄 날짜 ${r1.includes("1/1 (금)") ? "1/1 (금)" : "없음"}, 지연 표시 ${lateCount1}개`,
    shot: await ev.shot(page, `${tag}-before`),
  });

  // 2. 시작 전에 2강을 끝냄 → 빠름 14일(기대 1/3), 1강 앞섬
  await page.goto(at("/ilmuta", "2026-12-21T09:00"));
  const s2 = await textOf(summary);
  const r2 = await textOf(row(2));
  ev.check({
    flow,
    view,
    name: "시작 전에 끝낸 강은 빠름·앞섬",
    ok: s2.includes("일정보다 1강 앞섬") && r2.includes("빠름 14일"),
    detail: `요약 "${s2.slice(0, 60)}", 2강 줄 ${r2.includes("빠름 14일") ? "빠름 14일" : "빠름 표시 없음"}`,
    shot: await ev.shot(page, `${tag}-early`),
  });

  // 3. 1월 20일: 어제까지 몫 12강 가운데 2강 → 10강 늦음
  await page.goto(at("/ilmuta", "2027-01-20T09:00"));
  const s3 = await textOf(summary);
  const want3 = {
    요약: s3.includes("일정보다 10강 늦음"),
    "오늘 할 강": s3.includes("오늘 할 강 12강"),
    "이번 달": s3.includes("1월 범위 0~18강 · 남은 17강"),
    "3강 지연 15일": (await textOf(row(3))).includes("지연 15일"),
    "2강 빠름 14일": (await textOf(row(2))).includes("빠름 14일"),
    "4강 6일 늦게 끝냄": (await textOf(row(4))).includes("6일 늦게 끝냄"),
    "60강 3/31": (await textOf(row(60))).includes("3/31 (수)"),
  };
  const missing3 = Object.entries(want3)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  ev.check({
    flow,
    view,
    name: "1월 20일 지연·빠름·늦게 끝냄과 요약",
    ok: missing3.length === 0,
    detail:
      missing3.length === 0
        ? `요약 "${s3.slice(0, 90)}"`
        : `빠짐: ${missing3.join(", ")} / 요약 "${s3.slice(0, 90)}"`,
    shot: await ev.shot(page, `${tag}-jan20`),
  });
  await row(3).scrollIntoViewIfNeeded();
  const over = await overflowX(page);
  ev.check({
    flow,
    view,
    name: "지도가 옆으로 넘치지 않음",
    ok: over <= 1,
    detail: `scrollWidth - innerWidth = ${over}px`,
    shot: await ev.shot(page, `${tag}-rows`),
  });

  // 4. 강 화면 머리
  await page.goto(at("/ilmuta/3", "2027-01-20T09:00"));
  const mark = await textOf(page.locator("main header [data-pace]"));
  ev.check({
    flow,
    view,
    name: "강 화면 머리에 기대 날짜와 상태",
    ok: mark.includes("기대 날짜 1/5 (화)") && mark.includes("지연 15일"),
    detail: `3강 머리 "${mark}"`,
    shot: await ev.shot(page, `${tag}-lesson3`),
  });

  // 5. 첫 화면 진도 칸
  await page.goto(at("/", "2027-01-20T09:00"));
  const lines = page.getByRole("list", { name: "기대 일정" });
  await lines.scrollIntoViewIfNeeded().catch(() => {});
  const home = await textOf(lines);
  ev.check({
    flow,
    view,
    name: "첫 화면 진도 칸에 가나·일무따 요약",
    ok:
      home.includes("일무따") &&
      home.includes("일정보다 10강 늦음") &&
      home.includes("가나 레슨"),
    detail: `"${home.slice(0, 120)}"`,
    shot: await ev.shot(page, `${tag}-home`),
  });

  // 6. 가나 홈(방문자, 이 브라우저 기록)
  const ctx = await opts.browser.newContext(opts.contextOptions);
  try {
    const kana = await ctx.newPage();
    const [first, second] = LESSONS;
    await kana.addInitScript(
      ({ id, done }) => {
        localStorage.setItem(
          "kana-state",
          JSON.stringify({
            version: 1,
            state: {
              version: 1,
              updatedAt: done,
              cards: {},
              lessons: { [id]: done },
              bests: {},
              days: [],
              writes: {},
            },
          }),
        );
      },
      { id: first.id, done: kst("2026-12-28T20:00") },
    );
    const kSummary = kana.getByRole("region", { name: "레슨 기대 일정" });
    const lesson = (id: string) =>
      kana.locator(`ol a[href="/kana/lesson/${id}"]`);

    await kana.clock.setFixedTime(kst("2026-12-29T09:00"));
    await kana.goto("/kana");
    await kSummary.waitFor({ timeout: 15_000 });
    const k1 = await textOf(kSummary);
    const l1 = await textOf(lesson(first.id));
    ev.check({
      flow,
      view,
      name: "가나: 시작 전에 끝낸 레슨은 빠름·앞섬",
      ok: k1.includes("일정보다 1개 앞섬") && l1.includes("빠름 4일"),
      detail: `요약 "${k1.slice(0, 60)}", 첫 레슨 ${l1.includes("빠름 4일") ? "빠름 4일" : "빠름 표시 없음"}(레슨 ${LESSONS.length}개)`,
      shot: await ev.shot(kana, `${tag}-kana-early`),
    });

    await kana.clock.setFixedTime(kst("2027-01-10T09:00"));
    await kana.reload();
    await kSummary.waitFor({ timeout: 15_000 });
    const k2 = await textOf(kSummary);
    await lesson(second.id).scrollIntoViewIfNeeded();
    const l2 = await textOf(lesson(second.id));
    ev.check({
      flow,
      view,
      name: "가나: 1월 10일 지연과 늦음",
      ok: k2.includes("일정보다 8개 늦음") && l2.includes("지연 8일"),
      detail: `요약 "${k2.slice(0, 60)}", 둘째 레슨 ${l2.includes("지연 8일") ? "지연 8일" : "지연 표시 없음"}`,
      shot: await ev.shot(kana, `${tag}-kana-late`),
    });
    const kOver = await overflowX(kana);
    ev.check({
      flow,
      view,
      name: "가나 홈이 옆으로 넘치지 않음",
      ok: kOver <= 1,
      detail: `scrollWidth - innerWidth = ${kOver}px`,
    });
  } finally {
    await ctx.close();
  }
}
