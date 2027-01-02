import { expect, type Page, test } from "@playwright/test";
import {
  FOLLOW_EXAMPLE,
  FOLLOW_EXAMPLE_CUES,
  LONG_LECTURE,
} from "./fixtures/textbook";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 가만히 보며 듣는 동안: 화면이 꺼지지 않고, 끊긴 소리는 이어지고, 재생기는 저절로 커지지 않고,
// 강 전체에서 어디를 듣는지 보인다.

const LESSON = `/ilmuta/${LONG_LECTURE.no}`;

function player(page: Page) {
  return page.locator("[data-inline-player]").locator("visible=true");
}

async function startPatterns(page: Page) {
  await login(page, `${LESSON}?step=patterns`);
  await page
    .locator("#step-patterns")
    .getByRole("button", { name: /기본 문형 익히기/ })
    .click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
}

/** 지금 파일의 끝 바로 앞으로 옮긴다 */
async function toEnd(page: Page) {
  await page.evaluate(() => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = a.duration - 0.5;
  });
}

test("재생하는 동안 화면을 켜 두고, 멈추면 놓아준다", async ({ page }) => {
  await page.addInitScript(() => {
    const held = { count: 0 };
    Object.assign(window, { __wakeLocks: held });
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async () => {
          held.count += 1;
          return {
            released: false,
            release: async () => {
              held.count -= 1;
            },
          };
        },
      },
    });
  });
  const held = () =>
    page.evaluate(
      () =>
        (window as unknown as { __wakeLocks: { count: number } }).__wakeLocks
          .count,
    );
  await startPatterns(page);
  await expect.poll(held).toBe(1);
  await player(page).getByRole("button", { name: "멈춤" }).click();
  await expect.poll(held).toBe(0);
});

test("소리를 받다가 끊기면 듣던 자리부터 다시 이어진다", async ({ page }) => {
  await startPatterns(page);
  const time = () =>
    page.evaluate(() => document.querySelector("audio")?.currentTime ?? 0);
  await page.evaluate(() => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = 6;
  });
  await expect.poll(time).toBeGreaterThan(6.3);
  // 전송이 끊기면 브라우저는 error 바로 뒤에 pause도 보낸다. 그 pause를 사용자가 멈춘 것으로 보면 안 된다
  await page.evaluate(() => {
    const a = document.querySelector("audio");
    if (!a) return;
    a.addEventListener("error", () => a.dispatchEvent(new Event("pause")), {
      once: true,
    });
    a.src = "/media/없는-파일.mp3";
  });
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await expect.poll(time).toBeGreaterThan(6);
});

test("다음 파일을 받지 못하면 앞 파일 자리가 아니라 처음부터 다시 받는다", async ({
  page,
}) => {
  await login(page, LESSON);
  // 미리 받기도 실패하게 트는 것보다 먼저 막는다
  let broken = true;
  await page
    .context()
    .route("**/03-1.mp3", (r) => (broken ? r.abort() : r.continue()));
  await player(page).getByRole("button", { name: "강의 듣기" }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, LONG_LECTURE.seconds - 1);
  await expect(player(page)).toContainText("기본 회화 듣기");
  await page.waitForFunction(() => !!document.querySelector("audio")?.error);
  broken = false;
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  // 앞 파일 자리(39초)로 옮기면 3초짜리 이 파일은 곧바로 끝나 다음으로 넘어가 버린다
  await expect(player(page)).toContainText("기본 회화 듣기");
  expect(
    await page.evaluate(() => document.querySelector("audio")?.currentTime),
  ).toBeLessThan(2.5);
});

test("마지막 파일을 듣다가 다음을 눌러 멈추면 다 들었다고 하지 않는다", async ({
  page,
}) => {
  await startPatterns(page);
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => audioIsPlaying(page)).toBe(false);
  await expect(page.locator("[data-finished]")).toHaveCount(0);
});

test("다음 파일은 미리 받아 두어, 파일이 끝날 때 통신이 안 되어도 이어진다", async ({
  page,
}) => {
  await login(page, LESSON);
  const next = page.waitForResponse(
    (r) => r.url().includes("03-1.mp3") && r.ok(),
  );
  await player(page).getByRole("button", { name: "강의 듣기" }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, LONG_LECTURE.seconds - 3);
  await (await next).finished();
  await page.context().route("**/media/**", (r) => r.abort());
  await expect(player(page)).toContainText("기본 회화 듣기", {
    timeout: 10_000,
  });
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
});

test("한 코너를 끝까지 들으면 끝났다고 알리고, 그 강의 다음 파일로 이어 들을 수 있다", async ({
  page,
}) => {
  await login(page, LESSON);
  await page.getByRole("button", { name: /글 없이 먼저 들어 보기/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await toEnd(page);
  const notice = player(page).locator("[data-finished]");
  await expect(notice).toContainText("기본 회화 듣기 끝");
  await notice.getByRole("button", { name: /^이어서/ }).click();
  await expect(notice).toHaveCount(0);
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
});

test("강의 마지막 파일이 끝나면 강이 끝났다고 알리고 다음 강으로 가는 길을 준다", async ({
  page,
}) => {
  // 가짜 3강은 문형 예문이 마지막 파일이다
  await startPatterns(page);
  await toEnd(page);
  const notice = player(page).locator("[data-finished]");
  await expect(notice).toContainText(`${LONG_LECTURE.no}강 듣기 끝`);
  await expect(notice.getByRole("link", { name: /^다음/ })).toHaveAttribute(
    "href",
    `/ilmuta/${LONG_LECTURE.no + 1}`,
  );
  // 다음 강으로 가면 앞 강의 끝 안내는 거둔다
  await notice.getByRole("link", { name: /^다음/ }).click();
  await page.waitForURL(`**/ilmuta/${LONG_LECTURE.no + 1}`);
  await expect(page.locator("[data-finished]")).toHaveCount(0);
});

test("강의 마지막 파일이 끝나면 알림음이 한 번 울리고, 한 코너만 끝났을 때는 울리지 않는다", async ({
  page,
}) => {
  // 재생기의 <audio>는 화면에 붙어 있고 알림음은 붙어 있지 않다. 끝까지 울린 알림음만 센다
  await page.addInitScript(() => {
    const rung = { count: 0 };
    Object.assign(window, { __chimes: rung });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (!this.isConnected)
        this.addEventListener("ended", () => {
          rung.count += 1;
        });
      return play.call(this);
    };
  });
  const chimes = () =>
    page.evaluate(
      () => (window as unknown as { __chimes: { count: number } }).__chimes,
    );
  const notice = player(page).locator("[data-finished]");

  await login(page, LESSON);
  await page.getByRole("button", { name: /글 없이 먼저 들어 보기/ }).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await toEnd(page);
  await expect(notice).toContainText("기본 회화 듣기 끝");
  // 그 강의 나머지를 이어 들어 마지막 파일까지 간다
  await notice.getByRole("button", { name: /^이어서/ }).click();
  await expect(async () => {
    if (await audioIsPlaying(page)) await toEnd(page);
    await expect(notice).toContainText(`${LONG_LECTURE.no}강 듣기 끝`, {
      timeout: 500,
    });
  }).toPass();
  await expect.poll(chimes).toEqual({ count: 1 });
});

test("몇 번째 오디오인지와 강 전체에서 지금 시각이 보인다", async ({
  page,
}) => {
  await startPatterns(page);
  // 구역으로 내려오며 접혀 있으면 편다
  const open = player(page).getByRole("button", { name: "재생기 펼치기" });
  if (await open.isVisible()) {
    await expect(player(page).locator("[data-part-no]")).toHaveText(/^\d\/\d$/);
    await open.click();
  }
  await expect(player(page).locator("[data-part-progress]")).toContainText(
    /오디오 \d개 중 \d번째.*강 전체 \d+:\d\d \/ \d+:\d\d/,
  );
});

test("폰: 화면이 소리를 따라 저절로 위로 굴러가도 접힌 재생기가 펼쳐지지 않는다", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "폰 배치");
  await startPatterns(page);
  const bar = player(page);
  // 지금 문장 아래로 내려가 접어 둔 뒤, 다음 문장으로 넘어가 화면이 위로 따라 올라가게 한다
  await expect
    .poll(async () => {
      await page.evaluate(() =>
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: "instant",
        }),
      );
      return bar.getAttribute("data-collapsed");
    })
    .toBe("");
  await page.evaluate(() => {
    const seen = { opened: false };
    Object.assign(window, { __bar: seen });
    const el = [
      ...document.querySelectorAll<HTMLElement>("[data-inline-player]"),
    ].find((e) => e.offsetParent !== null || e.offsetHeight > 0);
    if (!el) throw new Error("재생기를 찾지 못했다");
    new MutationObserver(() => {
      if (!el.hasAttribute("data-collapsed")) seen.opened = true;
    }).observe(el, { attributes: true });
  });
  for (const cue of FOLLOW_EXAMPLE_CUES.slice(1, 3)) {
    await page.evaluate((s) => {
      const a = document.querySelector("audio");
      if (a) a.currentTime = s;
    }, cue.start + 0.5);
  }
  await expect(
    page.locator(`[data-follow="${FOLLOW_EXAMPLE.id}"] [aria-current="true"]`),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => (window as unknown as { __bar: { opened: boolean } }).__bar.opened,
    ),
  ).toBe(false);
});
