import { expect, type Page, test } from "@playwright/test";
import {
  FOLLOW_EXAMPLE_CUES,
  LONG_LECTURE,
  LONG_LECTURE_CUES,
  NOTE_TALK,
  NOTE_TALK_CUES,
} from "./fixtures/textbook";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 듣는 동안 아래 교재 글을 짚는 표시: 같은 대본을 되풀이하는 회화는 몇째 바퀴인지 알려 주고,
// 손으로 다른 곳을 읽으러 가면 끌어오지 않고 돌아갈 길만 둔다.

const LESSON = `/ilmuta/${LONG_LECTURE.no}`;

const seek = (page: Page, sec: number) =>
  page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, sec);

async function startTalk(page: Page) {
  await login(page, `/ilmuta/${NOTE_TALK.lesson}?step=conversation`);
  await page
    .locator("#step-conversation")
    .getByRole("button", { name: /회화 Basic/ })
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
}

/** 셋째 바퀴(뜻과 함께)의 첫 대사, 다섯째 바퀴의 첫 대사 */
const MEANING = NOTE_TALK_CUES[5].start;
const AGAIN = NOTE_TALK_CUES[13].start;

test("회화를 들으면 지금 대사에 몇째 바퀴인지 붙어, 처음으로 되돌아가도 무엇을 하는지 안다", async ({
  page,
}) => {
  await startTalk(page);
  const now = page.locator(
    `[data-follow="${NOTE_TALK.id}"] [aria-current="true"]`,
  );
  await seek(page, MEANING + 0.2);
  await expect(now).toContainText(NOTE_TALK.lines[0].ja);
  await expect(now.locator("[data-note-tag]")).toHaveText(
    "3/5 한 문장씩 뜻과 함께",
  );
  await seek(page, AGAIN + 0.2);
  await expect(now).toContainText(NOTE_TALK.lines[0].ja);
  await expect(now.locator("[data-note-tag]")).toHaveText(
    "5/5 다시 이어서 듣기",
  );
});

test("회화가 새 낱말을 읽는 동안에는 낱말을 짚고, 바퀴 이름을 누르면 그 바퀴부터 듣는다", async ({
  page,
}) => {
  await startTalk(page);
  await seek(page, NOTE_TALK_CUES[0].start + 0.2);
  await expect(
    page.locator('#step-conversation [data-word][aria-current="true"]'),
  ).toContainText(NOTE_TALK.word.ja);
  await page
    .locator(`[data-part-steps="${NOTE_TALK.id}"]`)
    .getByRole("button", { name: /한 문장씩 뜻과 함께/ })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0),
    )
    .toBeGreaterThan(MEANING - 1.5);
});

test("손으로 다른 곳을 읽으러 가면 끌어오지 않고, 단추를 누르면 지금 나오는 글로 돌아간다", async ({
  page,
}) => {
  await login(page, `${LESSON}?step=patterns`);
  await page
    .locator("#step-patterns")
    .getByRole("button", { name: /기본 문형 익히기/ })
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await seek(page, FOLLOW_EXAMPLE_CUES[1].start + 0.2);
  const now = page.locator('#step-patterns [data-note][aria-current="true"]');
  await expect(now).toBeInViewport();

  const bottom = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("touchmove"));
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
    });
  await bottom();
  await expect(now).not.toBeInViewport();
  await seek(page, FOLLOW_EXAMPLE_CUES[2].start + 0.2);
  const back = page.getByRole("button", { name: /지금 나오는 곳으로/ });
  await expect(back).toBeVisible();
  await expect(now).not.toBeInViewport();
  await back.click();
  await expect(now).toBeInViewport();
  await expect(now).toContainText("산 위.");
  await expect(back).toHaveCount(0);
});

test("강의가 교재 글에 없는 말을 하는 동안에는 아무 글도 짚지 않는다", async ({
  page,
}) => {
  await login(page, LESSON);
  await page
    .locator("[data-inline-player]")
    .locator("visible=true")
    .getByRole("button", { name: "강의 듣기" })
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await seek(page, LONG_LECTURE_CUES[2].start + 0.2);
  await expect(page.locator('[data-note][aria-current="true"]')).toHaveCount(0);
});
