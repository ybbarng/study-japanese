import { expect, type Page, test } from "@playwright/test";
import { EXERCISE, EXERCISE_CUES } from "./fixtures/textbook";
import { audioIsPlaying } from "./helpers/listen";

// 연습 문제지: 정답은 가려 두고, 누르거나 음성이 정답을 읽으면 보인다.

const note = (no: number) =>
  `[data-note="${EXERCISE.id}-question-0-${no - 1}"]`;
/** 문제 하나(주어진 말과 정답) */
const question = (page: Page, no: number) =>
  page.getByRole("listitem").filter({ has: page.locator(note(no)) });

async function open(page: Page) {
  await page.goto(`/ilmuta/${EXERCISE.lesson}?step=listen`);
  await expect(question(page, 1)).toContainText("川");
}

test("연습 문제의 정답은 가려져 있다가 누르면 그 문제만 보인다", async ({
  page,
}) => {
  await open(page);
  await expect(question(page, 1)).not.toContainText("川の前。");
  await question(page, 1)
    .getByRole("button", { name: /정답 보기/ })
    .click();
  await expect(question(page, 1)).toContainText("川の前。");
  await expect(question(page, 2)).not.toContainText("海の前。");
});

test("문제의 듣기를 누르면 그 문제부터 나오고, 음성이 정답을 읽으면 정답이 보인다", async ({
  page,
}) => {
  await open(page);
  await question(page, 2).getByRole("button", { name: "2 듣기" }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await expect(page.locator(note(2))).toHaveAttribute("aria-current", "true");
  await expect(question(page, 2)).not.toContainText("海の前。");
  await page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, EXERCISE_CUES[11].start + 0.1);
  await expect(question(page, 2)).toContainText("海の前。");
  await expect(question(page, 1)).not.toContainText("川の前。");
});
