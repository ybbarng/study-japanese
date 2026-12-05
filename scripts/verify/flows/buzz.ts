// 버즈챌린지 확인: 실제 교재로 /buzz가 날짜에 맞는 분기로 가는지, 위 칸(분기 탭·달 고르기·사각형·마감 목표)이
// 폰·PC 첫 화면에 다 들어오는지, 달 목표가 누적 마감(1/31까지 1~18강)으로 판정되는지(미리 끝낸 강이 들고,
// 마감 전에는 실패 표시가 없고, 마감 뒤엔 미달), 목록·진행 그림·분기 요약이 맞는지.
// 지도: .claude/skills/verify-app/maps/buzz.md
// 들은 기록은 임시 DB에 관리자로 넣는다(일무따 2강 12/20, 4강 1/12, 25강 1/25(2월 범위를 미리, 1월 20일로 보는 schedule 흐름에는 아직 없게), 20강 2/2,
// 일문따 1과 모든 강의 3/20(2분기 전에 미리)). 날짜는 ?now=로 넣고, 기록보다 앞선 날짜로 보면 그 기록은 없는 것이다.
// 1분기를 다 끝낸 장면(buzzEarlyFlow)은 1~60강 기록을 넣어 다른 흐름을 흔들므로 run.ts가 모든 흐름 뒤에 부른다.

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
  "마감 목표": "[data-month-line]",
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

const squares = (page: Page) => page.locator('[aria-label$="마다 진행"]');
const square = (page: Page, no: number) =>
  squares(page).locator(`[data-unit="${no}"]`);
const stateOf = (page: Page, no: number) =>
  square(page, no)
    .getAttribute("data-state")
    .catch(() => null);
const missedCount = (page: Page) =>
  squares(page).locator('[data-state="missed"]').count();
const goalStatus = (page: Page) =>
  page
    .locator("[data-month-line] [data-goal-status]")
    .getAttribute("data-goal-status")
    .catch(() => null);
const lineText = (page: Page) => textOf(page.locator("[data-month-line]"));

/** 판정 묶음에서 틀린 이름만 */
const missing = (checks: Record<string, boolean>) =>
  Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);

const lectureEvent = (book: string, item: string, iso: string, tag = "") => ({
  clientId: `verify-buzz${tag}-${book}-${item}`,
  book,
  item,
  kind: "lecture",
  startedAt: kst(iso),
  listenedSec: 600,
  completed: true,
});

async function seed(page: Page): Promise<string> {
  const lesson1 = loadIlmunta(path.join(DATA_ROOT, "content"))?.lessons.find(
    (l) => l.no === 1,
  );
  const tracks = (lesson1?.lectures ?? []).map((x) => lectureItem(x.file));
  const res = await page.request.post("/api/listen", {
    data: {
      events: [
        lectureEvent("ilmuta", "L02", "2026-12-20T10:00"),
        lectureEvent("ilmuta", "L04", "2027-01-12T10:00"),
        lectureEvent("ilmuta", "L25", "2027-01-25T10:00"),
        lectureEvent("ilmuta", "L20", "2027-02-02T10:00"),
        ...tracks.map((t) => lectureEvent("ilmunta", t, "2027-03-20T20:00")),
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

  // 2. 1월 15일(1월 중순): 마감 전이라 실패 표시 없이 남은 날과 하루 몫(25강은 1/25 기록이라 아직 없다)
  const janLine = await lineText(page);
  const quarterLine = await textOf(page.locator("[data-quarter-line]"));
  const febPick = await textOf(
    page.locator('nav[aria-label="달 고르기"] [data-month="2"]'),
  );
  const jan = {
    "2강 끝냄": (await stateOf(page, 2)) === "done",
    "4강 끝냄": (await stateOf(page, 4)) === "done",
    "3강 속도보다 늦음": (await stateOf(page, 3)) === "behind",
    "12강 아직": (await stateOf(page, 12)) === "upcoming",
    "1강 차례": (await square(page, 1).getAttribute("data-next")) === "1",
    "마감 지남 칸 없음": (await missedCount(page)) === 0,
    "마감 상태 open": (await goalStatus(page)) === "open",
    "1/31까지 18강 중 2강": janLine.includes("1/31까지 18강 중 2강"),
    "마감까지 17일": janLine.includes("마감까지 17일"),
    "마감까지 하루 1강": janLine.includes("마감까지 하루 1강"),
    "분기 줄 3/31까지 60강 중 2강·이번 달 마감 1/31까지 16강 더":
      quarterLine.includes("3/31까지 60강 중 2강") &&
      quarterLine.includes("이번 달 마감 1/31까지 16강 더"),
    "달 고르기 2월 ~38강 2/38": febPick.includes("~38강 2/38"),
  };
  const missJan = missing(jan);
  ev.check({
    flow,
    view,
    name: "1월 15일: 마감 전 실패 표시 없음, 누적 목표와 하루 몫",
    ok: missJan.length === 0,
    detail:
      missJan.length === 0
        ? `"${janLine.slice(0, 80)}" / "${quarterLine.slice(0, 80)}"`
        : `빠짐: ${missJan.join(", ")} / "${janLine.slice(0, 80)}"`,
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
        ? "탭·달 고르기·사각형·마감 목표 모두 화면 안"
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
    name: "분기 진행 그림: 누적 마감점 18·38·60과 오늘",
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
  const tableText = await textOf(table);
  ev.check({
    flow,
    view,
    name: "1월 목록: 끝낸 때·기대·빠름·기대 지남(마감 지남 없음)·제목",
    ok:
      rows === 18 &&
      row2.includes("12/20 (일) 10:10") &&
      row2.includes("빠름 14일") &&
      row3.includes("1/5 (화)") &&
      row3.includes("기대 10일 지남") &&
      !tableText.includes("마감 지남") &&
      titled === 18,
    detail: `줄 ${rows}개, 제목 붙은 줄 ${titled}개, 2강 ${row2.includes("12/20 (일) 10:10") ? "끝낸 때 맞음" : "끝낸 때 틀림"}·${row2.includes("빠름 14일") ? "빠름 14일" : "빠름 표시 틀림"}, 3강 ${row3.includes("기대 10일 지남") ? "기대 10일 지남" : `"${row3.slice(0, 40)}"`}`,
    shot: await ev.shot(page, `${tag}-q1-table`),
  });
  const summary = page.getByRole("region", { name: "분기 전체 요약" });
  await summary.scrollIntoViewIfNeeded();
  const sum = await textOf(summary);
  ev.check({
    flow,
    view,
    name: "분기 전체 요약: 달마다 누적 마감과 목표에 든 수",
    ok:
      sum.includes("1/31까지 1~18강") &&
      sum.includes("2/18") &&
      sum.includes("2/28까지 1~38강") &&
      sum.includes("2/38") &&
      sum.includes("마감까지 17일") &&
      !sum.includes("미달"),
    detail: `"${sum.slice(0, 160)}"`,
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

  // 4. 2월 1일: 1월 마감이 지나 1월은 미달, 2월은 앞 달 남은 강을 알린다
  await page.goto(`/buzz/2027-q1?${nowQ("2027-02-01T09:00")}`);
  const feb1Line = await lineText(page);
  const feb1 = {
    "기본 달 2월":
      (await page
        .locator('nav[aria-label="달 고르기"] [aria-current="page"]')
        .getAttribute("data-month")) === "2",
    "1월 고르기 칸 미달":
      (await page
        .locator('nav[aria-label="달 고르기"] [data-month="1"]')
        .getAttribute("data-goal-status")) === "missed",
    "2/28까지 38강 중 3강": feb1Line.includes("2/28까지 38강 중 3강"),
    "앞 달 남은 강 16개": feb1Line.includes("앞 달 남은 강 16개"),
    "25강 끝냄(미리)": (await stateOf(page, 25)) === "done",
    "마감 지남 칸 없음": (await missedCount(page)) === 0,
  };
  const missFeb1 = missing(feb1);
  ev.check({
    flow,
    view,
    name: "2월 1일: 2월은 마감 전, 앞 달 남은 강 알림, 1월 고르기 칸은 미달",
    ok: missFeb1.length === 0,
    detail: [
      missFeb1.length ? `빠짐: ${missFeb1.join(", ")}` : "맞음",
      `"${feb1Line.slice(0, 90)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q1-feb1`),
  });
  await page.locator("[data-month-line] [data-carry]").click();
  await page.waitForURL(/m=1/);
  const jan1Line = await lineText(page);
  const missJanEnd = missing({
    "미달(16강 남음)": jan1Line.includes("미달(16강 남음)"),
    "마감 상태 missed": (await goalStatus(page)) === "missed",
    "3강 마감 지남": (await stateOf(page, 3)) === "missed",
    "2강 끝냄": (await stateOf(page, 2)) === "done",
  });
  ev.check({
    flow,
    view,
    name: "2월 1일 앞 달 알림을 누르면 1월: 미달과 마감 지난 칸",
    ok: missJanEnd.length === 0,
    detail: [
      missJanEnd.length ? `빠짐: ${missJanEnd.join(", ")}` : "맞음",
      `"${jan1Line.slice(0, 80)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q1-feb1-jan`),
  });

  // 5. 2월 27일(2월 말): 달 고르기가 주소에 남고, 2월 칸은 아직 마감 전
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
  const febEndLine = await lineText(page);
  const feb = {
    "주소 m=2": new URL(page.url()).searchParams.get("m") === "2",
    "20강 끝냄": (await stateOf(page, 20)) === "done",
    "19강 속도보다 늦음": (await stateOf(page, 19)) === "behind",
    "38강 아직": (await stateOf(page, 38)) === "upcoming",
    "마감 지남 칸 없음": (await missedCount(page)) === 0,
    "2/28까지 38강 중 4강": febEndLine.includes("2/28까지 38강 중 4강"),
    "마감까지 2일": febEndLine.includes("마감까지 2일"),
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
  const missFeb = missing(feb);
  const over2 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "2월 27일: 고른 달 유지, 마감 전 실패 표시 없음, 위 칸이 첫 화면에",
    ok: missFeb.length === 0 && over2.length === 0,
    detail: [
      missFeb.length ? `빠짐: ${missFeb.join(", ")}` : "상태 맞음",
      over2.length ? `넘침: ${over2.join(", ")}` : "위 칸 화면 안",
      `"${febEndLine.slice(0, 90)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q1-feb`),
  });

  // 6. 3월(22강, 사각형이 가장 많은 달)도 위 칸이 첫 화면에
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

  // 7. 2분기 전(3월 25일): 3월에 미리 끝낸 1과가 보이고, 진행 그림 '미리' 구간에 쌓인다
  await page.goto(`/buzz/2027-q2?${nowQ("2027-03-25T09:00")}`);
  const ilmunta = PLANS.ilmunta.months;
  const aprTo = ilmunta[0].to;
  const preLine = await lineText(page);
  const preChart = await textOf(
    page.getByRole("figure", { name: "분기 진행 그림" }),
  );
  const missPre = missing({
    "1과 끝냄": (await stateOf(page, 1)) === "done",
    [`4/30까지 ${aprTo}과 중 1과`]: preLine.includes(
      `4/30까지 ${aprTo}과 중 1과`,
    ),
    "그림에 미리": preChart.includes("미리"),
  });
  ev.check({
    flow,
    view,
    name: "2분기 전 3월 25일: 미리 끝낸 과가 4월 목표에 들고 그림 '미리' 구간에",
    ok: missPre.length === 0,
    detail: [
      missPre.length ? `빠짐: ${missPre.join(", ")}` : "맞음",
      `"${preLine.slice(0, 80)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q2-pre`),
  });

  // 8. 2분기 4월 10일: 1과 끝냄, 탭으로 1분기에 돌아감. 2분기 범위는 일문따 계획(PLANS.ilmunta)에서 읽는다
  await page.goto(`/buzz/2027-q2?${nowQ("2027-04-10T09:00")}`);
  const goalsWant = ilmunta.map((m) => String(m.to)).join(",");
  const q2Line = await lineText(page);
  const q2 = {
    "1과 끝냄": (await stateOf(page, 1)) === "done",
    "3과 속도보다 늦음": (await stateOf(page, 3)) === "behind",
    [`4/30까지 ${aprTo}과 중 1과`]: q2Line.includes(
      `4/30까지 ${aprTo}과 중 1과`,
    ),
    [`목표점 ${goalsWant}`]:
      (await page.locator("[data-goal]").allTextContents()).join(",") ===
      goalsWant,
  };
  const missQ2 = missing(q2);
  const over4 = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "2분기 4월 10일: 과 사각형·누적 목표·목표점, 위 칸이 첫 화면에",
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

/**
 * 일찍 시작: 1~60강을 3월 5일에 다 끝낸 기록을 넣고, 3월 10일 /buzz가 2분기로 가는지와
 * 1분기 3월 화면이 달성으로 보이는지. 다른 흐름(강 화면·재생 기록)이 다 끝난 뒤 run.ts가 부른다
 */
export async function buzzEarlyFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "buzz";
  const tag = `${view}-buzz-early`;

  await login(page, password, "/buzz/2027-q1");
  const res = await page.request.post("/api/listen", {
    data: {
      events: Array.from({ length: 60 }, (_, i) =>
        lectureEvent(
          "ilmuta",
          `L${String(i + 1).padStart(2, "0")}`,
          "2027-03-05T10:00",
          "-early",
        ),
      ),
    },
  });
  await page.goto(`/buzz?${nowQ("2027-03-10T09:00")}`);
  const to = new URL(page.url()).pathname;
  ev.check({
    flow,
    view,
    name: "1분기 60강을 3월 5일에 다 끝내면 3월 10일 /buzz가 2분기로",
    ok: res.status() === 200 && to === "/buzz/2027-q2",
    detail: `POST /api/listen ${res.status()}, 3/10 → ${to}`,
    shot: await ev.shot(page, `${tag}-q2`),
  });

  await page.goto(`/buzz/2027-q1?m=3&${nowQ("2027-03-10T09:00")}`);
  const line = await lineText(page);
  const quarterLine = await textOf(page.locator("[data-quarter-line]"));
  const miss = missing({
    "3월 목표 달성": (await goalStatus(page)) === "achieved",
    "3/31까지 60강 중 60강": line.includes("3/31까지 60강 중 60강"),
    "분기 줄 달성": quarterLine.includes("달성"),
    "1월 고르기 칸은 미달로 남음":
      (await page
        .locator('nav[aria-label="달 고르기"] [data-month="1"]')
        .getAttribute("data-goal-status")) === "missed",
  });
  const over = await topOverflow(page);
  ev.check({
    flow,
    view,
    name: "1분기를 다 끝낸 3월 10일: 3월 목표 달성, 마감 지난 1·2월은 미달로 남음",
    ok: miss.length === 0 && over.length === 0,
    detail: [
      miss.length ? `빠짐: ${miss.join(", ")}` : "맞음",
      over.length ? `넘침: ${over.join(", ")}` : "위 칸 화면 안",
      `"${quarterLine.slice(0, 80)}"`,
    ].join(" / "),
    shot: await ev.shot(page, `${tag}-q1-mar`),
  });
}
