import { expect, type Page, test } from "@playwright/test";
import { PLANS } from "@/lib/today/schedule";
import { ILMUNTA_WORDS_ONLY_LESSON } from "./fixtures/textbook";
import { login } from "./helpers/auth";

// 버즈챌린지 화면. 날짜는 ?now=로 넣는다. 다른 시험이 0~3강·일문따 1·2과를 들어 1월·4월 수는 그때그때 달라지므로,
// 수는 아무도 듣지 않는 2월 범위로 보고, 1월·4월은 기록을 넣은 칸 하나와 교재에 없는 칸의 상태만 본다.
// 일무따 5강은 기대 일정 시험(먼저 돈다)이 12월 20일에 끝낸 기록을 넣어 둔다.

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

const square = (page: Page, no: number) =>
  page.locator(`[aria-label$="마다 진행"] [data-unit="${no}"]`);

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

test("1분기 2월: 끝낸 강은 녹색·지난 강은 지연·아직인 강은 옅게, 달 고르기는 주소에 남고 목록에 끝낸 때와 들은 횟수", async ({
  page,
}) => {
  await login(page);
  await listen(page, "ilmuta", ["L20"], "2027-02-02T10:00");
  // 다음 날 40초 듣다 멈춘 회차: 목록의 들은 횟수는 끝까지 들은 횟수라 늘지 않는다(강 화면 재생 기록 칸과 같은 숫자)
  const partial = await page.request.post("/api/listen", {
    data: {
      events: [
        {
          clientId: `e2e-buzz-partial-L20-${test.info().project.name}`,
          book: "ilmuta",
          item: "L20",
          kind: "lecture",
          startedAt: kst("2027-02-03T10:00"),
          listenedSec: 40,
          completed: false,
        },
      ],
    },
  });
  expect(partial.status()).toBe(200);

  await page.goto(`/buzz/2027-q1?m=2&${nowQ("2027-02-10T09:00")}`);
  const picker = page.getByRole("navigation", { name: "달 고르기" });
  await expect(picker.getByRole("link", { name: /2월/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(square(page, 20)).toHaveAttribute("data-state", "done");
  // 19강(2/1 기대)은 안 끝내 지연. 들을 차례 테두리는 분기에서 가장 이른 안 끝낸 강이라
  // 다른 시험이 1월 강을 듣는지에 따라 달라지므로 여기서 보지 않는다(단위 시험이 본다)
  await expect(square(page, 19)).toHaveAttribute("data-state", "late");
  await expect(square(page, 38)).toHaveAttribute("data-state", "upcoming");
  await expect(page.locator("[data-month-done]")).toHaveText("1/20");
  await expect(page.locator("[data-month-line]")).toContainText("늦음");

  // 새로 고쳐도 고른 달이 그대로
  await page.reload();
  await expect(page.locator("[data-month-done]")).toHaveText("1/20");

  const table = page.getByRole("region", { name: "2월 강 목록" });
  const row = table.locator('[data-row="20"]');
  await expect(row).toContainText("2/2 (화) 10:00");
  await expect(row).toContainText("1회");
  await expect(table.locator('[data-row="19"]')).toContainText("지연 9일");

  // 1월로 바꾸면 주소가 m=1, 12월에 끝낸 5강은 녹색
  await picker.getByRole("link", { name: /1월/ }).click();
  await expect(page).toHaveURL(/m=1/);
  await expect(square(page, 5)).toHaveAttribute("data-state", "done");

  // 사각형을 누르면 그 강 화면
  await square(page, 1).click();
  await expect(page).toHaveURL(/\/ilmuta\/1$/);
});

test("2분기 4월: 트랙을 다 들은 과는 녹색, 교재에 없어 못 들은 과는 지연, 진행 그림과 분기 요약이 보인다", async ({
  page,
}) => {
  await login(page);
  const n = String(ILMUNTA_WORDS_ONLY_LESSON).padStart(2, "0");
  await listen(page, "ilmunta", [`L${n}-01`, `L${n}-02`], "2027-04-05T20:00");

  await page.goto(`/buzz/2027-q2?${nowQ("2027-04-10T09:00")}`);
  await expect(square(page, ILMUNTA_WORDS_ONLY_LESSON)).toHaveAttribute(
    "data-state",
    "done",
  );
  // 3과는 4월 초 기대(4월 10일엔 지났다), 가짜 교재에 없어 끝낼 수 없다. 4월 끝 과는 아직
  const months = PLANS.ilmunta.months;
  await expect(square(page, 3)).toHaveAttribute("data-state", "late");
  await expect(square(page, months[0].to)).toHaveAttribute(
    "data-state",
    "upcoming",
  );

  // 달 목표점은 달마다 끝 과 번호(1과부터 세므로 누적 목표와 같다)
  const chart = page.getByRole("figure", { name: "분기 진행 그림" });
  await expect(chart.locator("[data-goal]")).toHaveText(
    months.map((m) => String(m.to)),
  );
  await expect(chart).toContainText("오늘");
  const summary = page.getByRole("region", { name: "분기 전체 요약" });
  await expect(summary.locator("[data-month-summary]")).toHaveCount(3);
  await expect(summary.locator('[data-month-summary="5"]')).toContainText(
    "5월 1일 시작",
  );
});

// 폰(412×839)이 핵심이고, PC(1440×900)도 왼쪽 위 칸이 한 화면에 들어오는지 같이 본다
test("위 칸(분기 탭·달 고르기·사각형·끝낸 수)이 스크롤 없이 첫 화면에 다 들어온다(강·과가 가장 많은 3월·4월)", async ({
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
