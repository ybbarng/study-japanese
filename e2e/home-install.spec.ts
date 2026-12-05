import { expect, type Page, test } from "@playwright/test";
import { login } from "./helpers/auth";

// 첫 화면의 설치 안내: 폰 브라우저에서만 보이고, 닫으면 기억하고, 설치한 앱으로 열면 보이지 않는다.
// 첫 화면 첫 높이 안에 진도로 고른 다음 할 것이 보인다(1월 1일 전이어도).

const at = (iso: string) => `/?now=${encodeURIComponent(iso)}`;
const hint = (page: Page) =>
  page.getByRole("complementary", { name: "홈 화면에 설치" });
/** 설치 안내 판정을 마쳤고 보이지 않는다는 숨은 표시 */
const decidedHidden = (page: Page) =>
  page.locator('[data-install-hint="none"]');

test("폰 브라우저로 열면 설치 안내가 보이고, 닫으면 다시 열어도 보이지 않는다", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "폰 프로젝트에서만 보는 동작");
  await page.goto("/");
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).toContainText("홈 화면에 추가");

  await page.getByRole("button", { name: "설치 안내 닫기" }).click();
  await expect(hint(page)).toHaveCount(0);
  await page.reload();
  await expect(decidedHidden(page)).toBeAttached();
  await expect(hint(page)).toHaveCount(0);
});

test("설치한 앱(standalone)으로 열면 폰이어도 설치 안내가 없다", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "폰 프로젝트에서만 보는 동작");
  // Playwright는 display-mode를 흉내 내지 못하므로 그 질의만 맞는 것으로 바꾼다
  await page.addInitScript(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q: string) =>
      q.includes("display-mode: standalone")
        ? (Object.create(real(q), {
            matches: { value: true },
          }) as MediaQueryList)
        : real(q);
  });
  await page.goto("/");
  await expect(decidedHidden(page)).toBeAttached();
  await expect(hint(page)).toHaveCount(0);
});

test("PC 브라우저에는 설치 안내가 없다", async ({ page, isMobile }) => {
  test.skip(isMobile, "PC 프로젝트에서만 보는 동작");
  await page.goto("/");
  await expect(decidedHidden(page)).toBeAttached();
  await expect(hint(page)).toHaveCount(0);
});

test("1월 1일 전이어도 첫 화면 첫 높이 안에 다음 할 것(0강 듣기)이 보인다", async ({
  page,
}) => {
  await login(page);
  await page.goto(at("2026-12-05T09:00+09:00"));
  const today = page.getByRole("region", { name: "오늘 할 것" });
  const play = today.getByRole("button", { name: /0강 듣기/ });
  await expect(play).toBeVisible();
  const box = await play.boundingBox();
  const height = page.viewportSize()?.height ?? 0;
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(height);
  await expect(page.getByText("1월 1일 시작까지 27일")).toBeVisible();
});
