import { expect, test } from "@playwright/test";
import { E2E_PASSWORD, login } from "./helpers/auth";

const LECTURE_URL =
  "/media/ilmuta/1.%20%EC%9D%8C%EC%84%B1%20%EA%B0%95%EC%9D%98/L01.mp3";

// 다른 시험이 L01 기록을 보므로, 서버 DB를 함께 쓰는 이 시험은 그와 겹치지 않는 항목을 쓴다
const LISTEN_EVENT = {
  clientId: "e2e-visitor-0001",
  book: "ilmuta",
  item: "auth-spec",
  kind: "lecture",
  startedAt: Date.UTC(2027, 0, 2),
  listenedSec: 3,
  completed: true,
};

test.describe("로그인하지 않은 방문자", () => {
  test("강 화면을 열고 교재 오디오를 들을 수 있다", async ({ page }) => {
    await page.goto("/ilmuta");
    await expect(page).toHaveURL("/ilmuta");
    const res = await page.request.get(LECTURE_URL);
    expect(res.status()).toBe(200);
  });

  test("학습 기록을 서버에 남기거나 내보낼 수 없다(401)", async ({
    request,
  }) => {
    const write = await request.post("/api/listen", {
      data: { events: [LISTEN_EVENT] },
    });
    expect(write.status()).toBe(401);
    expect((await request.get("/api/export")).status()).toBe(401);
  });

  test("설정 화면은 로그인 화면으로 넘어간다", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL("/login?next=%2Fsettings");
  });

  test("검색엔진 수집을 막는다", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /");
  });
});

test.describe("로그인", () => {
  test("틀린 암호면 들어가지 못하고 다시 묻는다", async ({ page }) => {
    await page.goto("/login");
    await page.getByPlaceholder("암호").fill(`${E2E_PASSWORD}-wrong`);
    await page.getByRole("button", { name: "들어가기" }).click();
    // Next.js의 화면 전환 안내도 role="alert"라 글로 걸러 찾는다
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "암호가 맞지 않아요." });
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL(/\/login\?error=1/);
    // 안내는 입력 칸 바로 아래에 붙어 있고, 입력 칸이 그 안내를 가리킨다
    const input = page.getByPlaceholder("암호");
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription("암호가 맞지 않아요.");
    const inputBox = await input.boundingBox();
    const alertBox = await alert.boundingBox();
    if (!inputBox || !alertBox) throw new Error("입력 칸이나 안내가 안 보인다");
    expect(alertBox.y - (inputBox.y + inputBox.height)).toBeLessThan(24);
  });

  test("눈 단추로 넣은 암호를 보였다 숨긴다(처음엔 숨김)", async ({ page }) => {
    await page.goto("/login");
    const input = page.getByPlaceholder("암호");
    await input.fill("보일-암호");
    await expect(input).toHaveAttribute("type", "password");

    await page.getByRole("button", { name: "암호 보기" }).click();
    await expect(input).toHaveAttribute("type", "text");
    const hide = page.getByRole("button", { name: "암호 숨기기" });
    await expect(hide).toHaveAttribute("aria-pressed", "true");
    await expect(input).toHaveValue("보일-암호");

    await hide.click();
    await expect(input).toHaveAttribute("type", "password");
    await expect(
      page.getByRole("button", { name: "암호 보기" }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  test("암호를 보인 채 들어가도 로그인된다", async ({ page }) => {
    await page.goto("/login?next=%2Filmuta");
    await page.getByPlaceholder("암호").fill(E2E_PASSWORD);
    await page.getByRole("button", { name: "암호 보기" }).click();
    await page.getByRole("button", { name: "들어가기" }).click();
    await expect(page).toHaveURL("/ilmuta");
  });

  test("맞는 암호면 가려던 화면으로 가고 기록을 남길 수 있다", async ({
    page,
  }) => {
    await login(page, "/ilmuta");
    await expect(page).toHaveURL("/ilmuta");
    const write = await page.request.post("/api/listen", {
      data: { events: [{ ...LISTEN_EVENT, clientId: "e2e-admin-0001" }] },
    });
    expect(write.status()).toBe(200);
  });
});

// 출처를 닫는 시험은 서버 전체 설정을 바꾸므로 source-toggle.spec.ts로 떼어 다른 시험이 다 끝난 뒤에 돈다
