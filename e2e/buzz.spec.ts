import { expect, type Page, test } from "@playwright/test";
import { PLANS } from "@/lib/today/schedule";
import { ILMUNTA_WORDS_ONLY_LESSON } from "./fixtures/textbook";
import { login } from "./helpers/auth";

// 버즈챌린지 화면. 달 목표는 누적 마감("2/28까지 1~38강")이다. 날짜는 ?now=로 넣는다.
// 다른 시험이 0~3강·일문따 1·2과를 들어 1월·4월 누적 수는 그때그때 달라지므로, 수는 아무도 듣지 않는
// 2월 범위(19~38강)로 보고, 1월·4월은 칸 상태와 마감 상태만 본다.
// 일무따 5강은 기대 일정 시험(먼저 돈다)이 12월 20일에 끝낸 기록을 넣어 둔다.
// 1분기를 다 끝내 /buzz가 2분기로 가는 시험은 buzz-early.spec.ts(다른 시험이 다 끝난 뒤)에 있다.

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const nowQ = (iso: string) => `now=${encodeURIComponent(`${iso}+09:00`)}`;

async function listen(
  page: Page,
  book: "ilmuta" | "ilmunta",
  items: string[],
  iso: string,
) {
  const res = await page.request.post("/api/listen", {
    data: {
      events: items.map((item) => ({
        clientId: `e2e-buzz-${book}-${item}-${test.info().project.name}`,
        book,
        item,
        kind: "lecture",
        startedAt: kst(iso),
        listenedSec: 3,
        completed: true,
      })),
    },
  });
  expect(res.status()).toBe(200);
}

const squares = (page: Page) => page.locator('[aria-label$="마다 진행"]');
const square = (page: Page, no: number) =>
  squares(page).locator(`[data-unit="${no}"]`);
const monthLine = (page: Page) => page.locator("[data-month-line]");

test("/buzz는 날짜에 맞는 분기로 보내고, 탭으로 두 분기를 오간다", async ({
  page,
}) => {
  await page.goto(`/buzz?${nowQ("2027-01-15T09:00")}`);
  await expect(page).toHaveURL(/\/buzz\/2027-q1\?now=/);
  await page.goto(`/buzz?${nowQ("2027-04-10T09:00")}`);
  await expect(page).toHaveURL(/\/buzz\/2027-q2\?now=/);
  await expect(page.locator("h1")).toHaveText("버즈챌린지");

  const tabs = page.getByRole("navigation", { name: "분기" });
  await tabs.getByRole("link", { name: "1분기" }).click();
  await expect(page).toHaveURL(/\/buzz\/2027-q1\?now=/);
  await expect(tabs.getByRole("link", { name: "1분기" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("1분기 2월 10일: 1월에 미리 끝낸 2월 범위 강이 목표에 들고, 마감 전이라 실패 표시가 없다", async ({
  page,
}) => {
  await login(page);
  await listen(page, "ilmuta", ["L20"], "2027-01-20T10:00");
  await listen(page, "ilmuta", ["L21"], "2027-02-02T10:00");

  await page.goto(`/buzz/2027-q1?m=2&${nowQ("2027-02-10T09:00")}`);
  const picker = page.getByRole("navigation", { name: "달 고르기" });
  const feb = picker.getByRole("link", { name: /2월/ });
  await expect(feb).toHaveAttribute("aria-current", "page");
  await expect(feb).toContainText("~38강");

  await expect(square(page, 20)).toHaveAttribute("data-state", "done");
  await expect(square(page, 21)).toHaveAttribute("data-state", "done");
  // 19강(2/1 기대)은 기대 날짜가 지났지만 2월 마감 전이라 실패가 아니다
  await expect(square(page, 19)).toHaveAttribute("data-state", "behind");
  await expect(square(page, 38)).toHaveAttribute("data-state", "upcoming");
  await expect(squares(page).locator('[data-state="missed"]')).toHaveCount(0);

  await expect(monthLine(page)).toContainText("2/28까지 38강 중");
  await expect(monthLine(page)).toContainText("마감까지 19일");
  await expect(monthLine(page).locator("[data-goal-status]")).toHaveAttribute(
    "data-goal-status",
    "open",
  );
  await expect(monthLine(page)).toContainText("2월 범위 19~38강 2/20");
  await expect(monthLine(page)).not.toContainText("미달");

  // 새로 고쳐도 고른 달이 그대로
  await page.reload();
  await expect(monthLine(page)).toContainText("2/28까지 38강 중");

  const table = page.getByRole("region", { name: "2월 강 목록" });
  const row = table.locator('[data-row="20"]');
  await expect(row).toContainText("1/20 (수) 10:00");
  await expect(row).toContainText("1회");
  await expect(table.locator('[data-row="19"]')).toContainText("기대 9일 지남");
  await expect(table).not.toContainText("마감 지남");

  // 앞 달(1월) 범위에 안 끝낸 강이 있다고 알리고, 누르면 1월로
  await monthLine(page).locator("[data-carry]").click();
  await expect(page).toHaveURL(/m=1/);
  await expect(square(page, 5)).toHaveAttribute("data-state", "done");

  // 사각형을 누르면 그 강 화면
  await square(page, 1).click();
  await expect(page).toHaveURL(/\/ilmuta\/1$/);
});

test("1월 마감이 지난 2월 10일: 1월 목표는 미달, 안 끝낸 1월 칸은 마감 지남", async ({
  page,
}) => {
  await page.goto(`/buzz/2027-q1?m=1&${nowQ("2027-02-10T09:00")}`);
  // 18강은 아무 시험도 듣지 않는다
  await expect(square(page, 18)).toHaveAttribute("data-state", "missed");
  await expect(monthLine(page).locator("[data-goal-status]")).toHaveAttribute(
    "data-goal-status",
    "missed",
  );
  await expect(monthLine(page)).toContainText("1/31까지 18강 중");
  await expect(monthLine(page)).toContainText("미달(");
  const jan = page
    .getByRole("navigation", { name: "달 고르기" })
    .getByRole("link", { name: /1월/ });
  await expect(jan).toHaveAttribute("data-goal-status", "missed");
  await expect(
    page
      .getByRole("region", { name: "1월 강 목록" })
      .locator('[data-row="18"]'),
  ).toContainText("마감 지남 10일");
});

test("2분기: 3월에 미리 끝낸 과가 4월 목표에 들고 진행 그림 '미리' 구간에 쌓이며, 교재에 없는 과는 4월 10일에 속도보다 늦음", async ({
  page,
}) => {
  await login(page);
  const n = String(ILMUNTA_WORDS_ONLY_LESSON).padStart(2, "0");
  await listen(page, "ilmunta", [`L${n}-01`, `L${n}-02`], "2027-03-20T20:00");

  // 2분기 전(3월 25일)에도 미리 끝낸 과가 보인다
  await page.goto(`/buzz/2027-q2?${nowQ("2027-03-25T09:00")}`);
  await expect(square(page, ILMUNTA_WORDS_ONLY_LESSON)).toHaveAttribute(
    "data-state",
    "done",
  );
  const chart = page.getByRole("figure", { name: "분기 진행 그림" });
  await expect(chart).toContainText("미리");

  await page.goto(`/buzz/2027-q2?${nowQ("2027-04-10T09:00")}`);
  await expect(square(page, ILMUNTA_WORDS_ONLY_LESSON)).toHaveAttribute(
    "data-state",
    "done",
  );
  // 3과는 4월 초 기대(4월 10일엔 지났다), 가짜 교재에 없어 끝낼 수 없다. 마감 전이라 실패는 아니다
  const months = PLANS.ilmunta.months;
  await expect(square(page, 3)).toHaveAttribute("data-state", "behind");
  await expect(square(page, months[0].to)).toHaveAttribute(
    "data-state",
    "upcoming",
  );
  await expect(monthLine(page)).toContainText(`4/30까지 ${months[0].to}과 중`);

  // 달 목표점은 달마다 누적 끝 과 번호
  await expect(chart.locator("[data-goal]")).toHaveText(
    months.map((m) => String(m.to)),
  );
  await expect(chart).toContainText("오늘");
  const summary = page.getByRole("region", { name: "분기 전체 요약" });
  await expect(summary.locator("[data-month-summary]")).toHaveCount(3);
  await expect(summary.locator('[data-month-summary="5"]')).toContainText(
    "5/31까지",
  );
});

// 폰(412×839)이 핵심이고, PC(1440×900)도 왼쪽 위 칸이 한 화면에 들어오는지 같이 본다
test("위 칸(분기 탭·달 고르기·사각형·마감 목표 두 줄)이 스크롤 없이 첫 화면에 다 들어온다(강·과가 가장 많은 3월·4월)", async ({
  page,
}) => {
  for (const q of ["2027-q1?m=3", "2027-q2?m=4"]) {
    await page.goto(`/buzz/${q}&${nowQ("2027-03-10T09:00")}`);
    const height = page.viewportSize()?.height ?? 0;
    for (const sel of [
      'nav[aria-label="분기"]',
      'nav[aria-label="달 고르기"]',
      '[aria-label$="마다 진행"]',
      "[data-month-line]",
    ]) {
      const box = await page.locator(sel).boundingBox();
      expect(box, sel).not.toBeNull();
      expect(
        (box?.y ?? 0) + (box?.height ?? 0),
        `${q} ${sel}`,
      ).toBeLessThanOrEqual(height);
    }
  }
});
