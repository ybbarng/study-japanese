import { expect, type Page, test } from "@playwright/test";
import {
  FOLLOW_EXAMPLE_CUES,
  LONG_LECTURE,
  LONG_LECTURE_CUES,
  NOTE_TALK,
  NOTE_TALK_CUES,
  NOTE_TALK_PARTS,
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

test("한 사람이 두 문장을 이으면 말풍선에서 문장마다 줄과 뜻을 나누고, 지금 말하는 문장만 또렷하다", async ({
  page,
}) => {
  await startTalk(page);
  const spoken = page.locator(
    `[data-follow="${NOTE_TALK.id}"] [aria-current="true"] [data-spoken]`,
  );
  await seek(page, NOTE_TALK_CUES[8].start + 0.2);
  await expect(spoken).toHaveCount(1);
  await expect(spoken).toContainText("응, 아주 높아.");
  await expect(spoken).not.toContainText("강도 길어.");
  await seek(page, NOTE_TALK_CUES[10].start + 0.2);
  await expect(spoken).toContainText("강도 길어.");
  await expect(spoken).not.toContainText("응, 아주 높아.");
  // 두 문장을 이어 읽는 바퀴에서는 대사 전체가 또렷하다
  await seek(page, NOTE_TALK_CUES[14].start + 0.2);
  await expect(spoken).toHaveCount(0);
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

test("다른 곳을 읽다가 바퀴 이름을 누르면 그 바퀴의 대사로 화면이 따라간다", async ({
  page,
}) => {
  await startTalk(page);
  await seek(page, MEANING + 0.2);
  const now = page.locator(
    `[data-follow="${NOTE_TALK.id}"] [aria-current="true"]`,
  );
  await expect(now).toBeInViewport();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("touchmove"));
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await expect(now).not.toBeInViewport();
  // Playwright의 click은 단추가 보이게 먼저 굴리므로, 굴리지 않고 누른다
  await page
    .locator(`[data-part-steps="${NOTE_TALK.id}"]`)
    .getByRole("button", { name: /다시 이어서 듣기/ })
    .evaluate((b: HTMLButtonElement) => b.click());
  await expect(now.locator("[data-note-tag]")).toHaveText(
    "5/5 다시 이어서 듣기",
  );
  await expect(now).toBeInViewport();
});

test("듣던 글을 보며 살짝 손댄 사이 글이 화면 밖으로 넘어가도, 그다음 글부터 다시 따라간다", async ({
  page,
}) => {
  await startTalk(page);
  // 화면 크기와 상관없이 낱말과 대사가 한 화면에 들지 않게 벌려 둔다
  await page
    .locator(`[data-follow="${NOTE_TALK.id}"]`)
    .evaluate((el: HTMLElement) => {
      el.style.marginBlock = "1500px";
    });
  await seek(page, NOTE_TALK_CUES[0].start + 0.2);
  const word = page.locator(
    '#step-conversation [data-word][aria-current="true"]',
  );
  await expect(word).toBeInViewport();
  // 소리가 흐르면 아래에서 시간을 넘기기 전에 다음 대사로 넘어갈 수 있어, 멈춰 두고 자리만 옮긴다
  await page.evaluate(() => document.querySelector("audio")?.pause());
  // 낱말로 부드럽게 굴러가는 중에 손대면 남은 굴림이 대사까지 끌고 온다. 멎은 뒤에 댄다
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const before = window.scrollY;
        await new Promise((r) => setTimeout(r, 250));
        return window.scrollY - before;
      }),
    )
    .toBe(0);
  const now = page.locator(
    `[data-follow="${NOTE_TALK.id}"] [aria-current="true"]`,
  );
  await expect(word).toBeInViewport();
  await page.evaluate(() => window.dispatchEvent(new Event("touchmove")));
  await seek(page, AGAIN + 0.2);
  await expect(now).toContainText(NOTE_TALK.lines[0].ja);
  await expect(now).not.toBeInViewport();
  // 손댄 뒤 기다리는 시간이 지난 것으로 둔다
  await page.evaluate(() => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + 10_000;
  });
  await seek(page, NOTE_TALK_CUES[14].start + 0.2);
  await expect(now).toContainText(NOTE_TALK_PARTS[1]);
  await expect(now).toBeInViewport();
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
