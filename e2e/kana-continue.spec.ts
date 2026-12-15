import { expect, type Page, test } from "@playwright/test";
import { kanaState, kanaThrough, seedKana } from "./helpers/kana-day";
import { answerQuiz } from "./helpers/kana-lesson";
import { traceGuide } from "./helpers/strokes";

// 하다 멈춘 레슨을 멈춘 자리부터 잇는다(lesson-draft.ts). 화면을 떠났다가 다시 열어 확인한다.

const main = (page: Page) => page.locator("main");
const resumed = (page: Page) => page.locator("[data-lesson-resumed]");

/** 소개를 넘겨 알아보기까지 간다 */
async function passIntro(page: Page) {
  const choice = main(page).locator("button.h-24:not([aria-label])").first();
  for (let i = 0; i < 40 && !(await choice.isVisible()); i++)
    await main(page)
      .locator("button:not([disabled])")
      .filter({ hasText: /^(다음|연습)/ })
      .first()
      .click();
  await expect(choice).toBeVisible();
}

test("소개를 보다 나갔다 오면 보던 장부터, 처음부터를 누르면 첫 장부터 한다", async ({
  page,
}) => {
  await page.goto("/kana/lesson/d01");
  const next = main(page).getByRole("button", { name: /^다음/ });
  await next.click();
  await next.click();
  await expect(main(page).getByText(/^3 \/ \d+$/)).toBeVisible();

  await page.goto("/kana");
  await expect(page.locator("[data-today-step=lesson]")).toContainText(
    "하던 곳: 소개 3번째부터",
  );
  await expect(page.locator("[data-lesson-draft=d01]")).toBeVisible();
  await page.locator("[data-today-step=lesson]").click();
  await expect(main(page).getByText(/^3 \/ \d+$/)).toBeVisible();
  await expect(resumed(page)).toContainText("소개 3번째부터 이어서 해요");

  await resumed(page).getByRole("button", { name: "처음부터" }).click();
  await expect(main(page).getByText(/^1 \/ \d+$/)).toBeVisible();
  await expect(resumed(page)).toHaveCount(0);
});

test("알아보기에서 하나 틀리고 나갔다 오면 다음 문제부터 잇고, 쓰기도 쓰던 글자부터 잇는다", async ({
  page,
}) => {
  test.slow();
  await page.clock.install();
  await page.goto("/kana/lesson/d01");
  await passIntro(page);
  await answerQuiz(page, true);
  await main(page).getByRole("button", { name: /^다음/ }).click();
  await answerQuiz(page);

  // 답한 뒤 다음 문제로 넘어가기 전에 닫아도 답한 문제를 다시 풀지 않는다
  await page.reload();
  await expect(resumed(page)).toContainText("알아보기 3번째부터");
  const before = (await kanaState(page)).drafts.d01;
  expect(before.pos).toMatchObject({ i: 2, correct: 1, retry: [0] });

  const pad = page.getByLabel(/쓰기 칸$/);
  for (let i = 0; i < 60 && !(await pad.isVisible()); i++) {
    await answerQuiz(page);
    await page.clock.runFor(700);
    await expect(main(page).locator("button.h-24.border-good")).toHaveCount(0);
  }
  await page
    .locator("svg[data-stroke-guide] path[data-stroke]")
    .first()
    .waitFor({ state: "attached" });
  await traceGuide(page, pad);
  await page.getByRole("button", { name: "다 썼어요" }).click();
  await page.getByRole("button", { name: "다음 글자" }).click();
  const second = await pad.getAttribute("aria-label");

  await page.reload();
  await expect(resumed(page)).toContainText("쓰기 2번째부터");
  await expect(pad).toHaveAttribute("aria-label", second ?? "");
  // 앞 단계 결과를 지켜 끝 화면에 보인다(첫 문제만 틀렸다)
  const quiz = (await kanaState(page)).drafts.d01.results.quiz;
  expect(quiz?.correct).toBe((quiz?.total ?? 0) - 1);
});

test("점검일에 문제를 풀다 나갔다 오면 같은 점검을 다음 문제부터 잇는다", async ({
  page,
}) => {
  await seedKana(page, kanaThrough(6));
  await page.clock.install();
  await page.goto("/kana/lesson/d07");
  await main(page).getByRole("button", { name: "점검 시작" }).click();
  await answerQuiz(page);
  await page.clock.runFor(700);
  await expect(main(page).locator("button.h-24.border-good")).toHaveCount(0);
  const before = (await kanaState(page)).drafts.d07;

  await page.reload();
  await expect(resumed(page)).toContainText("점검 2번째부터");
  await answerQuiz(page);
  const after = (await kanaState(page)).drafts.d07;
  expect(after.questions).toEqual(before.questions);
  expect(after.pos).toMatchObject({ i: 2, correct: 2 });
});
