import { expect, type Page, test } from "@playwright/test";
import {
  ILMUNTA_LECTURE_CUES,
  ILMUNTA_PAIR,
  ILMUNTA_PAIR_LESSON,
  ILMUNTA_READING,
  LONG_LECTURE,
  LONG_LECTURE_BOOKLET,
  LONG_LECTURE_CUES,
  REVIEW_NOISE_LINE,
  REVIEWED_LINE,
  TALK_LECTURE,
  TALK_LECTURE_CUES,
  TALK_LECTURE_LONG_LINE,
} from "./fixtures/textbook";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 강의 맥락: 재생 위치에 맞춰 지금 하는 말을 띄우고, 소책자 문장과 맞춘 줄에는 뜻 카드를,
// "이 문장 반복"을 켜면 그 줄 끝에서 처음으로 돌아간다. 폰(지금 하는 말 칸)과 PC(오른쪽 자막 목록) 둘 다.

const LESSON = `/ilmuta/${LONG_LECTURE.no}?step=lecture`;
const MATCHED = LONG_LECTURE_CUES[1];
const UNMATCHED = LONG_LECTURE_CUES[3];

function audioTime(page: Page): Promise<number> {
  return page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0);
}

async function seekAudio(page: Page, sec: number) {
  await page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, sec);
}

async function startLecture(page: Page) {
  await login(page, LESSON);
  await page
    .getByRole("button", { name: /강의 듣기/ })
    .first()
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
}

test("소책자 문장과 맞춘 자막 줄이 재생되면 그 문장의 뜻 카드가 뜨고, 짝 없는 줄은 자막만 보인다", async ({
  page,
}) => {
  await startLecture(page);
  // 강 화면은 교재 구역(회화·따라 말하기)이 한 장으로 이어져 같은 문장이 교재에도 보이므로,
  // 재생기 곁의 "지금 하는 말" 칸 안에서만 본다
  const now = page
    .getByRole("region", { name: "지금 하는 말" })
    .locator("visible=true");
  await seekAudio(page, MATCHED.start + 1);
  await expect(
    now.getByText(LONG_LECTURE_BOOKLET.ko, { exact: true }),
  ).toBeVisible();

  await seekAudio(page, UNMATCHED.start + 1);
  await expect(
    now.getByText(UNMATCHED.text, { exact: true }).first(),
  ).toBeVisible();
  await expect(
    now.getByText(LONG_LECTURE_BOOKLET.ko, { exact: true }),
  ).toHaveCount(0);
});

test("일문따 강의에서 예문 자막 짝과 맞춘 줄은 뜻 카드와 함께 받아 적은 글이라는 표시가 뜬다", async ({
  page,
}) => {
  await login(page, `/ilmunta/${ILMUNTA_PAIR_LESSON.no}`);
  await page.getByRole("button", { name: /처음부터 듣기|이어서 듣기/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await seekAudio(page, ILMUNTA_LECTURE_CUES[1].start + 1);
  await expect(
    page.getByText(ILMUNTA_PAIR.ko, { exact: true }).locator("visible=true"),
  ).toBeVisible();
  await expect(
    page
      .getByText("자막에서 받아 적은 글 — 교재와 다를 수 있음")
      .locator("visible=true")
      .first(),
  ).toBeVisible();
});

test("교정 파일이 있으면 그 줄이 고쳐 받아 적은 글 표시와 함께 정상 카드로 뜨고, 한국어를 가나로 적은 줄은 일본어로 뜨지 않는다", async ({
  page,
}) => {
  await login(page, `/ilmunta/${ILMUNTA_PAIR_LESSON.no}`);
  await page.getByRole("button", { name: /처음부터 듣기|이어서 듣기/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  const now = page
    .getByRole("region", { name: "지금 하는 말" })
    .locator("visible=true");

  await seekAudio(page, REVIEWED_LINE.start + 1);
  await expect(now.getByText(REVIEWED_LINE.ko, { exact: true })).toBeVisible();
  await expect(
    now.getByText("고쳐 받아 적은 글 — 교재와 다를 수 있음"),
  ).toBeVisible();
  await expect(now.getByText(REVIEWED_LINE.original)).toHaveCount(0);
  await expect(now.getByText("받아쓰기 — 정확하지 않을 수 있음")).toHaveCount(
    0,
  );

  await seekAudio(page, REVIEW_NOISE_LINE.start + 1);
  await expect(
    now.getByText(REVIEW_NOISE_LINE.korean, { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(REVIEW_NOISE_LINE.original)).toHaveCount(0);
});

test("일문따 읽기 글의 받아 적은 줄은 뜻 없음 표시와 낱말 칩이 뜨고, 칩을 누르면 낱말 정보 창이 열린다", async ({
  page,
  isMobile,
}) => {
  // 자막 목록을 고르는 칸은 PC 오른쪽 곁칸에만 있다
  test.skip(isMobile, "PC 곁칸의 자막 목록으로 본다");
  await login(page, `/ilmunta/${ILMUNTA_PAIR_LESSON.no}`);
  const aside = page.getByRole("complementary", { name: "강의 자막" });
  await aside.getByRole("button", { name: "읽기 예문" }).click();
  await aside
    .getByRole("button", { name: ILMUNTA_READING.line, exact: false })
    .first()
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await expect(aside.getByText("받아 적은 글 · 뜻 없음").first()).toBeVisible();

  const chip = aside
    .locator("[data-word-chip]")
    .filter({ hasText: ILMUNTA_READING.chip })
    .first();
  await chip.click();
  const dialog = page.locator("[data-word-panel]");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText(ILMUNTA_READING.gloss, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("긴 한국어 설명 뒤에는 오래된 일본어 줄이 지금 칸에 남지 않고, 이 문장 반복도 그 줄로 가지 않는다", async ({
  page,
}) => {
  await login(page, `/ilmuta/${TALK_LECTURE.no}`);
  await page
    .getByRole("button", { name: /강의 듣기/ })
    .first()
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  const now = page
    .getByRole("region", { name: "지금 하는 말" })
    .locator("visible=true")
    .first();
  const old = TALK_LECTURE_CUES[1];

  // 일본어 줄이 소리 나는 동안에는 지금 칸에 보인다
  await seekAudio(page, old.start + 0.5);
  await expect(now.getByText(old.text).first()).toBeVisible();

  // 한국어 설명이 40초 넘게 이어진 뒤: 그 일본어 줄은 내려가고 지금 설명 줄이 보인다
  const talk = TALK_LECTURE_CUES[12];
  // 줄 시작 0.8초 안에 누르면 화면에 보이던 앞 줄을 잡으니(의도한 규칙) 그보다 뒤로 옮긴다
  await seekAudio(page, talk.start + 1.5);
  await expect(now.getByText(talk.text).first()).toBeVisible();
  await expect(now.getByText(old.text)).toHaveCount(0);

  // 이 문장 반복은 지금 들리는 설명 줄을 잡는다(몇십 초 전 일본어 줄로 끌려가지 않는다)
  const loop = now.getByRole("button", { name: /이 문장 반복|반복 중/ });
  await loop.click();
  await expect(loop).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(() => audioTime(page), { timeout: 5_000 })
    .toBeGreaterThanOrEqual(talk.start - 0.5);
  expect(await audioTime(page)).toBeLessThan(talk.end + 2);
  await loop.click();
  await expect(loop).toHaveAttribute("aria-pressed", "false");
});

test("폰에서 긴 자막은 줄임표 없이 끝까지 보이고, 접힌 재생기는 자막 길이가 달라도 아래 글을 밀지 않는다", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "폰 배치");
  await login(page, `/ilmuta/${TALK_LECTURE.no}`);
  await page
    .getByRole("button", { name: /강의 듣기/ })
    .first()
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  const player = page.locator("[data-inline-player]").locator("visible=true");
  const line = player.locator("[data-current-cue]");
  const long = TALK_LECTURE_CUES.find((c) => c.text === TALK_LECTURE_LONG_LINE);
  const short = TALK_LECTURE_CUES[12];
  /** 그 줄로 옮겨 멈춘다 */
  const show = async (cue: { start: number; text: string }) => {
    await page.evaluate(() => document.querySelector("audio")?.pause());
    await seekAudio(page, cue.start + 1);
    await expect(line).toHaveText(cue.text);
  };
  /** 칸을 넘어 잘린 글의 폭·높이 합(px). 줄임표로 잘려도 글 내용은 그대로라 크기로 본다 */
  const hidden = (at = line) =>
    at.evaluate(
      (e) => e.scrollWidth - e.clientWidth + e.scrollHeight - e.clientHeight,
    );

  if (!long) throw new Error("긴 줄이 가짜 자막에 없다");
  await show(long);
  expect(await hidden()).toBe(0);

  // 내려 읽어 접는다(접히며 스크롤이 끊기므로 볼 때마다 다시 옮긴다)
  await expect
    .poll(async () => {
      await page.evaluate(() =>
        window.scrollTo({ top: 1200, behavior: "instant" }),
      );
      return player.getAttribute("data-collapsed");
    })
    .toBe("");
  await expect(line).toHaveText(long.text);
  expect(await hidden()).toBe(0);
  const height = () => player.evaluate((e) => (e as HTMLElement).offsetHeight);
  const withLong = await height();
  await show(short);
  expect(await height()).toBe(withLong);

  // 화면 전체 재생기에서도 끝까지
  await show(long);
  // 접은 직후 잠깐은 굴려도 펴지지 않으므로 펼치기 단추로 편다
  await player.getByRole("button", { name: "재생기 펼치기" }).click();
  await player.getByRole("button", { name: "재생 화면 펼치기" }).click();
  const full = page
    .getByRole("dialog", { name: "재생 화면" })
    .locator("[data-current-cue]");
  await expect(full).toHaveText(long.text);
  await expect(full).toBeInViewport({ ratio: 1 });
  expect(await hidden(full)).toBe(0);
});

test("이 문장 반복을 켜면 그 줄 끝에서 줄 처음으로 돌아가고, 다시 누르면 풀린다", async ({
  page,
}) => {
  await startLecture(page);
  await seekAudio(page, MATCHED.start + 0.5);
  const loop = page
    .getByRole("button", { name: /이 문장 반복|반복 중/ })
    .locator("visible=true");
  await loop.click();
  await expect(loop).toHaveAttribute("aria-pressed", "true");

  // 줄 끝 바로 앞으로 옮기면, 끝에 닿는 순간 줄 처음으로 돌아온다
  await seekAudio(page, MATCHED.end - 0.4);
  await expect
    .poll(() => audioTime(page), { timeout: 5_000 })
    .toBeLessThan(MATCHED.start + 2);
  expect(await audioTime(page)).toBeGreaterThanOrEqual(MATCHED.start);

  await loop.click();
  await expect(loop).toHaveAttribute("aria-pressed", "false");
});
