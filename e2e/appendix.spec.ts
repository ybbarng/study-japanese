import { expect, type Page, test } from "@playwright/test";
import { APPENDIX_ITEM } from "./fixtures/appendix";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 특별 부록: 목록에서 항목을 열고, 소리를 따라 지금 줄이 바뀌며, 줄·표 칸을 누르면 그 자리부터 듣는다.

const PAGE = "/ilmuta/appendix/a03-9";

function audioTime(page: Page): Promise<number> {
  return page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0);
}

function nowLine(page: Page) {
  return page.getByRole("region", { name: "지금 줄" });
}

test("60강 지도에서 특별 부록 목록을 거쳐 항목 화면에 간다", async ({
  page,
}) => {
  await login(page, "/ilmuta");
  await page.getByRole("link", { name: /특별 부록/ }).click();
  await page.waitForURL("**/ilmuta/appendix");
  await page
    .getByRole("link", { name: new RegExp(APPENDIX_ITEM.title) })
    .click();
  await page.waitForURL(`**${PAGE}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    APPENDIX_ITEM.title,
  );
  // 남의 자료라 출처 표시가 붙는다
  await expect(page.getByText("(주)도서출판 길벗").first()).toBeVisible();
});

test("부록 오디오를 틀면 재생 위치가 늘고, 지금 줄 칸이 그 시각의 줄을 보인다", async ({
  page,
}) => {
  await login(page, PAGE);
  await expect(nowLine(page)).toContainText("오디오를 틀면");
  await page.getByRole("button", { name: /부록 오디오 듣기/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  // 첫 일본어 줄(2초~)이 나오면 지금 줄 칸에 그 줄의 일본어·읽는 법·뜻이 뜬다
  await expect(nowLine(page)).toContainText("テスト一", { timeout: 6_000 });
  await expect(nowLine(page)).toContainText("てすといち");
  await expect(nowLine(page)).toContainText("시험 하나");
});

test("목록의 줄을 누르면 그 줄 시작 무렵부터 재생하고 그 줄이 지금 줄로 강조된다", async ({
  page,
}) => {
  await login(page, PAGE);
  const list = page.getByRole("region", { name: "부록 줄 목록" });
  await list.getByRole("button", { name: /テスト三/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await expect.poll(() => audioTime(page)).toBeGreaterThanOrEqual(7.8);
  await expect(nowLine(page)).toContainText("テスト三");
  await expect(list.getByRole("button", { name: /テスト三/ })).toHaveAttribute(
    "aria-current",
    "true",
  );
});

test("표 칸을 누르면 그 칸의 소리로 옮기고 칸이 강조된다", async ({ page }) => {
  await login(page, PAGE);
  const table = page.getByRole("region", { name: "시험 표 표" });
  const cell = table.getByRole("button", { name: /テスト二/ });
  await cell.click();
  await expect.poll(() => audioTime(page)).toBeGreaterThanOrEqual(4.8);
  await expect(cell).toHaveAttribute("aria-current", "true");
  await expect(nowLine(page)).toContainText("テスト二");
});
