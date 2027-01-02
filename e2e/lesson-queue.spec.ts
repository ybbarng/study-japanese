import { expect, type Page, test } from "@playwright/test";
import { LONG_LECTURE, TALK_LECTURE } from "./fixtures/textbook";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 강 화면의 재생기는 그 강을 튼다: 앞서 듣던 다른 강이 재생기에 남아 있어도.

const LESSON = `/ilmuta/${LONG_LECTURE.no}`;

// 들은 기록은 시험끼리 나눠 쓰는 서버에 쌓인다. 횟수를 세는 다른 시험(offline.spec)을 흔들지 않게 보내지 않는다
test.beforeEach(async ({ context }) => {
  await context.route("**/api/listen", (r) =>
    r.request().method() === "POST" ? r.abort() : r.continue(),
  );
});

function player(page: Page) {
  return page.locator("[data-inline-player]").locator("visible=true");
}

/** 지금 소리 나는 파일 */
function playingFile(page: Page) {
  return page.evaluate(() => {
    const a = document.querySelector("audio");
    return a && !a.paused && a.currentTime > 0
      ? (a.dataset.src?.split("/").at(-1) ?? null)
      : null;
  });
}

for (const by of ["다음 강 단추", "주소로 새로 열기"] as const)
  test(`앞 강을 끝내고 다음 강을 열면(${by}) 그 강의 첫 파일부터 나온다`, async ({
    page,
  }) => {
    const before = LONG_LECTURE.no - 1;
    await login(page, `/ilmuta/${before}?step=patterns`);
    // 가짜 강은 문형 예문이 마지막 파일이다
    await page
      .locator("#step-patterns")
      .getByRole("button", { name: /기본 문형 익히기/ })
      .click();
    const notice = player(page).locator("[data-finished]");
    await expect(notice).toContainText(`${before}강 듣기 끝`);
    if (by === "다음 강 단추")
      await notice.getByRole("link", { name: /^다음/ }).click();
    else await page.goto(LESSON);
    await page.waitForURL(`**${LESSON}`);

    await expect(player(page)).toContainText(`${LONG_LECTURE.no}강 강의`);
    await expect(player(page).locator("[data-part-progress]")).toContainText(
      /오디오 \d개 중 1번째/,
    );
    expect(await audioIsPlaying(page)).toBe(false);
    await player(page)
      .getByRole("button", { name: "재생", exact: true })
      .click();
    await expect.poll(() => playingFile(page)).toBe("L03.mp3");
  });

test("일문따도 앞 과를 끝내고 다음 과를 열면 그 과부터 나온다", async ({
  page,
}) => {
  await login(page, "/ilmunta/1");
  await page
    .getByRole("region", { name: "강의와 예문" })
    .getByRole("listitem")
    .last()
    .getByRole("button")
    .click();
  await expect(player(page).locator("[data-finished]")).toContainText(
    "1과 듣기 끝",
  );
  await page.goto("/ilmunta/2");
  await expect(player(page)).toContainText("2과 강의");
  await player(page).getByRole("button", { name: "재생", exact: true }).click();
  await expect.poll(() => playingFile(page)).toMatch(/^L02-/);
});

test("앞 강이 나오는 채로 다음 강을 열어 두면, 앞 강이 끝난 뒤 이 강이 저절로 이어진다", async ({
  page,
}) => {
  const before = LONG_LECTURE.no - 1;
  await login(page, `/ilmuta/${before}`);
  // 가짜 2강은 3초짜리 파일 네 개라, 다 끝나기 전에 3강 화면으로 간다
  await player(page).getByRole("button", { name: "강의 듣기" }).click();
  await expect.poll(() => playingFile(page)).toBe("L02.mp3");
  await page.getByRole("link", { name: /^다음 강/ }).click();
  await page.waitForURL(`**${LESSON}`);
  await expect(player(page).locator("[data-other-lesson]")).toContainText(
    `${before}강`,
  );
  await expect
    .poll(() => playingFile(page), { timeout: 20_000 })
    .toBe("L03.mp3");
});

test("다른 강이 나오는 채로 강을 열면 끊지 않고, 그렇다는 것과 이 강을 트는 단추를 보인다", async ({
  page,
}) => {
  await login(page, `/ilmuta/${TALK_LECTURE.no}`);
  await player(page).getByRole("button", { name: "강의 듣기" }).click();
  await expect.poll(() => playingFile(page)).toBe("L00.mp3");
  // 화면을 새로 열지 않고 지도를 거쳐 간다(소리가 이어진다)
  for (const href of ["/ilmuta", LESSON]) {
    await page
      .locator(`a[href="${href}"]`)
      .locator("visible=true")
      .first()
      .click();
    await page.waitForURL(`**${href}`);
  }

  const other = player(page).locator("[data-other-lesson]");
  await expect(other).toContainText("소리가 나와요");
  expect(await playingFile(page)).toBe("L00.mp3");
  await other
    .getByRole("button", { name: `${LONG_LECTURE.no}강 듣기` })
    .click();
  await expect.poll(() => playingFile(page)).toBe("L03.mp3");
  await expect(other).toHaveCount(0);
});
