// 버즈챌린지 확인: 실제 교재로 /buzz가 날짜에 맞는 분기로 가는지, 위 칸(분기 탭·달 고르기·사각형·끝낸 수)이
// 폰·PC 첫 화면에 다 들어오는지, 사각형 상태·달 판정·목록(끝낸 때·기대·들은 횟수)·진행 그림·분기 요약이 맞는지.
// 지도: .claude/skills/verify-app/maps/buzz.md
// 들은 기록은 임시 DB에 관리자로 넣는다(일무따 2강 12/20, 4강 1/12, 20강 2/2, 일문따 1과 모든 강의 4/5).
// 날짜는 ?now=로 넣고, 기록보다 앞선 날짜로 보면 그 기록은 아직 없는 것으로 판정된다.

import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { loadIlmunta } from "@/lib/ilmunta/load";
import { lectureItem } from "@/lib/ilmunta/progress";
import { PLANS } from "@/lib/today/schedule";
import type { Evidence } from "../evidence";
import { DATA_ROOT } from "../instance";
import { login } from "./lecture";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const nowQ = (iso: string) => `now=${encodeURIComponent(`${iso}+09:00`)}`;

const textOf = (loc: Locator) =>
  loc
    .first()
    .evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
    .catch(() => "");

const overflowX = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const TOP_PARTS = {
  "분기 탭": 'nav[aria-label="분기"]',
  "달 고르기": 'nav[aria-label="달 고르기"]',
  사각형: '[aria-label$="마다 진행"]',
  "끝낸 수": "[data-month-line]",
} as const;

/** 위 칸 부품마다 아래 끝이 화면 높이 안인지. 넘치는 부품 이름을 돌려준다 */
async function topOverflow(page: Page): Promise<string[]> {
  const height = page.viewportSize()?.height ?? 0;
  const out: string[] = [];
  for (const [name, sel] of Object.entries(TOP_PARTS)) {
    const box = await page.locator(sel).boundingBox();
    if (!box || box.y + box.height > height)
      out.push(
        `${name}(${box ? Math.round(box.y + box.height) : "없음"}/${height})`,
      );
  }
  return out;
}

const square = (page: Page, no: number) =>
  page.locator(`[aria-label$="마다 진행"] [data-unit="${no}"]`);
const stateOf = (page: Page, no: number) =>
  square(page, no)
    .getAttribute("data-state")
    .catch(() => null);

async function seed(page: Page): Promise<string> {
  const ev = (book: string, item: string, iso: string) => ({
    clientId: `verify-buzz-${book}-${item}`,
    book,
    item,
    kind: "lecture",
    startedAt: kst(iso),
    listenedSec: 600,
    completed: true,
  });
  const lesson1 = loadIlmunta(path.join(DATA_ROOT, "content"))?.lessons.find(
    (l) => l.no === 1,
  );
  const tracks = (lesson1?.lectures ?? []).map((x) => lectureItem(x.file));
  const res = await page.request.post("/api/listen", {
    data: {
      events: [
        ev("ilmuta", "L02", "2026-12-20T10:00"),
        ev("ilmuta", "L04", "2027-01-12T10:00"),
        ev("ilmuta", "L20", "2027-02-02T10:00"),
        ...tracks.map((t) => ev("ilmunta", t, "2027-04-05T20:00")),
      ],
    },
  });
  return `POST /api/listen ${res.status()}(일문따 1과 강의 ${tracks.length}개)`;
}

export async function buzzFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "buzz";
  const tag = `${view}-buzz`;

  await login(page, password, "/buzz/2027-q1");
  const seeded = await seed(page);
  ev.check({
    flow,
    view,
    name: "들은 기록 넣기",
    ok: seeded.includes(" 200("),
    detail: seeded,
  });

  // 1. /buzz는 날짜에 맞는 분기로
  await page.goto(`/buzz?${nowQ("2027-04-10T09:00")}`);
  const toQ2 = new URL(page.url()).pathname;
  await page.goto(`/buzz?${nowQ("2027-01-15T09:00")}`);
  const toQ1 = new URL(page.url()).pathname;
  ev.check({
    flow,
    view,
    name: "/buzz가 날짜에 맞는 분기로 감",
    ok: toQ1 === "/buzz/2027-q1" && toQ2 === "/buzz/2027-q2",
    detail: `1/15 → ${toQ1}, 4/10 → ${toQ2}`,
  });

  // 2. 1월 15일: 위 칸이 첫 화면에, 사각형 상태와 달 판정
  const jan = {
    "2강 끝냄": (await stateOf(page, 2)) === "done",
    "4강 끝냄": (await stateOf(page, 4)) === "done",
    "3강 지연": (await stateOf(page, 3)) === "late",
    "12강 아직": (await stateOf(page, 12)) === "upcoming",
    "1강 차례": (await square(page, 1).getAttribute("data-next")) === "1",
    "끝낸 2/18": (await textOf(page.locator("[data-month-done]"))) === "2/18",
    "판정 6강 늦음": (await textOf(page.locator("[data-month-line]"))).includes(
      "일정보다 6강 늦음",
    ),
  };
  const missJan = Object.entries(jan)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  ev.check({
    flow,
    view,
    name: "1월 15일 사각형 상태와 달 판정",
    ok: missJan.length === 0,
    detail:
      missJan.length === 0
        ? `"${(await textOf(page.locator("[data-month-line]"))).slice(0, 60)}"`
        : `빠짐: ${missJan.join(", ")}`,
    shot: await ev.shot(page, `${tag}-q1-jan`),
  });
  const over1 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "위 칸이 첫 화면에 다 들어옴(1월)",
    ok: over1.length === 0,
    detail:
      over1.length === 0
        ? "탭·달 고르기·사각형·끝낸 수 모두 화면 안"
        : `넘침: ${over1.join(", ")}`,
  });

  // 3. 아래 상세: 진행 그림, 목록, 분기 요약
  const chart = page.getByRole("figure", { name: "분기 진행 그림" });
  await chart.scrollIntoViewIfNeeded();
  const goals = await chart.locator("[data-goal]").allTextContents();
  const chartText = await textOf(chart);
  ev.check({
    flow,
    view,
    name: "분기 진행 그림: 달 목표점 18·38·60과 오늘",
    ok: goals.join(",") === "18,38,60" && chartText.includes("오늘 2"),
    detail: `목표점 ${goals.join(",")}, 오늘 표시 ${chartText.includes("오늘 2") ? "오늘 2" : "없음"}`,
    shot: await ev.shot(page, `${tag}-q1-chart`),
  });
  const table = page.getByRole("region", { name: "1월 강 목록" });
  await table.scrollIntoViewIfNeeded();
  const rows = await table.locator("[data-row]").count();
  const row2 = await textOf(table.locator('[data-row="2"]'));
  const row3 = await textOf(table.locator('[data-row="3"]'));
  const titled = await table
    .locator("[data-row] td:first-child .truncate")
    .count();
  ev.check({
    flow,
    view,
    // 2강은 schedule 흐름도 같은 날짜로 넣으므로 들은 횟수는 여기서 보지 않고 2월 20강으로 본다
    name: "1월 목록: 끝낸 때·기대·빠름·지연·제목",
    ok:
      rows === 18 &&
      row2.includes("12/20 (일) 10:10") &&
      row2.includes("빠름 14일") &&
      row3.includes("1/5 (화)") &&
      row3.includes("지연 10일") &&
      titled === 18,
    detail: `줄 ${rows}개, 제목 붙은 줄 ${titled}개, 2강 ${row2.includes("12/20 (일) 10:10") ? "끝낸 때 맞음" : "끝낸 때 틀림"}·${row2.includes("빠름 14일") ? "빠름 14일" : "빠름 표시 틀림"}, 3강 ${row3.includes("지연 10일") ? "지연 10일" : "지연 표시 틀림"}`,
    shot: await ev.shot(page, `${tag}-q1-table`),
  });
  const summary = page.getByRole("region", { name: "분기 전체 요약" });
  await summary.scrollIntoViewIfNeeded();
  const sum = await textOf(summary);
  ev.check({
    flow,
    view,
    name: "분기 전체 요약: 달마다 끝낸 수",
    ok:
      sum.includes("2/18") &&
      sum.includes("0/20") &&
      sum.includes("2월 1일 시작"),
    detail: `"${sum.slice(0, 120)}"`,
    shot: await ev.shot(page, `${tag}-q1-summary`),
  });
  const over = await overflowX(page);
  ev.check({
    flow,
    view,
    name: "옆으로 넘치지 않음",
    ok: over <= 1,
    detail: `scrollWidth - innerWidth = ${over}px`,
  });

  // 4. 2월 말: 달 고르기가 주소에 남고, 2월 칸
  await page.goto(`/buzz/2027-q1?m=2&${nowQ("2027-02-27T09:00")}`);
  await page.reload();
  // 목록의 "n회"는 강 화면 재생 기록 칸의 끝까지 들은 횟수와 같아야 한다(같은 요약을 읽는다).
  // 넣은 600초가 실제 20강 길이의 몇 배인지에 따라 달라지므로 숫자를 적어 두지 않고 API가 센 값과 견준다
  const l20Full = await page.request
    .get("/api/listen?book=ilmuta&history=L20")
    .then((r) => r.json())
    .then(
      (b: { histories: Record<string, { full: number }> }) =>
        b.histories.L20?.full ?? 0,
    )
    .catch(() => 0);
  const feb = {
    "주소 m=2": new URL(page.url()).searchParams.get("m") === "2",
    "20강 끝냄": (await stateOf(page, 20)) === "done",
    "19강 지연": (await stateOf(page, 19)) === "late",
    "38강 아직": (await stateOf(page, 38)) === "upcoming",
    "끝낸 1/20": (await textOf(page.locator("[data-month-done]"))) === "1/20",
    [`20강 줄 2/2 (화) 10:10·재생 기록과 같은 ${l20Full}회`]: await textOf(
      page
        .getByRole("region", { name: "2월 강 목록" })
        .locator('[data-row="20"]'),
    ).then(
      (t) =>
        l20Full >= 1 &&
        t.includes("2/2 (화) 10:10") &&
        t.includes(`${l20Full}회`),
    ),
  };
  const missFeb = Object.entries(feb)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  const over2 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "2월 27일: 고른 달 유지, 사각형 상태, 위 칸이 첫 화면에",
    ok: missFeb.length === 0 && over2.length === 0,
    detail: [
      missFeb.length ? `빠짐: ${missFeb.join(", ")}` : "상태 맞음",
      over2.length ? `넘침: ${over2.join(", ")}` : "위 칸 화면 안",
      `"${(await textOf(page.locator("[data-month-line]"))).slice(0, 60)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q1-feb`),
  });

  // 5. 3월(22강, 사각형이 가장 많은 달)도 위 칸이 첫 화면에
  await page.goto(`/buzz/2027-q1?m=3&${nowQ("2027-03-10T09:00")}`);
  const over3 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "3월(22강) 위 칸이 첫 화면에",
    ok: over3.length === 0,
    detail: over3.length === 0 ? "화면 안" : `넘침: ${over3.join(", ")}`,
    shot: await ev.shot(page, `${tag}-q1-mar`),
  });

  // 6. 2분기 4월 10일: 1과 끝냄, 탭으로 1분기에 돌아감
  // 2분기 범위는 일문따 계획(PLANS.ilmunta)에서 읽는다
  await page.goto(`/buzz/2027-q2?${nowQ("2027-04-10T09:00")}`);
  const ilmunta = PLANS.ilmunta.months;
  const aprTotal = ilmunta[0].to - ilmunta[0].from + 1;
  const goalsWant = ilmunta.map((m) => String(m.to)).join(",");
  const q2 = {
    "1과 끝냄": (await stateOf(page, 1)) === "done",
    "3과 지연": (await stateOf(page, 3)) === "late",
    [`끝낸 1/${aprTotal}`]:
      (await textOf(page.locator("[data-month-done]"))) === `1/${aprTotal}`,
    [`목표점 ${goalsWant}`]:
      (await page.locator("[data-goal]").allTextContents()).join(",") ===
      goalsWant,
  };
  const missQ2 = Object.entries(q2)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  const over4 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "2분기 4월 10일: 과 사각형·끝낸 수·목표점, 위 칸이 첫 화면에",
    ok: missQ2.length === 0 && over4.length === 0,
    detail: [
      missQ2.length ? `빠짐: ${missQ2.join(", ")}` : "상태 맞음",
      over4.length ? `넘침: ${over4.join(", ")}` : "위 칸 화면 안",
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q2-apr`),
  });
  await page
    .getByRole("navigation", { name: "분기" })
    .getByRole("link", { name: "1분기" })
    .click();
  await page.waitForURL(/\/buzz\/2027-q1/);
  ev.check({
    flow,
    view,
    name: "탭으로 1분기로 돌아감",
    ok: new URL(page.url()).pathname === "/buzz/2027-q1",
    detail: new URL(page.url()).pathname,
  });
}
