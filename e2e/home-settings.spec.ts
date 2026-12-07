import { expect, type Page, test } from "@playwright/test";
import { login } from "./helpers/auth";

// 폰에는 왼쪽 탐색이 없어, 로그인한 사람은 첫 화면 "도구" 묶음의 설정 칸으로 설정·로그아웃에 닿는다.

function settingsTile(page: Page) {
  return page
    .getByRole("region", { name: "도구" })
    .getByRole("link", { name: /설정/ });
}

test("폰에서 로그인하면 첫 화면 도구 묶음의 설정 칸으로 가서 로그아웃할 수 있다", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "android-chrome",
    "PC는 왼쪽 탐색에 설정이 있다",
  );
  await login(page, "/");
  await settingsTile(page).click();
  await expect(page).toHaveURL("/settings");

  await page.getByRole("button", { name: "로그아웃" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(settingsTile(page)).toHaveCount(0);
});

test("로그인하지 않은 방문자의 첫 화면에는 설정 칸이 없다", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "도구" })).toBeVisible();
  await expect(settingsTile(page)).toHaveCount(0);
});

test("PC 첫 화면 도구 묶음에는 설정 칸을 두지 않는다(왼쪽 탐색에 있다)", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chrome", "PC 화면만 본다");
  await login(page, "/");
  await expect(settingsTile(page)).toBeHidden();
  await expect(
    page
      .getByRole("navigation", { name: "사이트 탐색" })
      .getByRole("link", { name: "설정" }),
  ).toBeVisible();
});
