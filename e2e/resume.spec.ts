import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { ILMUNTA_PAIR_LESSON } from "./fixtures/textbook";
import { login } from "./helpers/auth";
import { audioIsPlaying } from "./helpers/listen";

// 이어 듣기: 강의를 듣다 멈추면 그 자리를 남겨, 다시 열거나 다른 기기(같은 로그인)에서 열어도 그 자리 조금 앞에서 시작한다.
// 일문따 2과 첫 강의(40초)로 본다. 다른 시험도 이 강의를 틀어 자리를 남길 수 있어, 늘 자리를 직접 옮긴 뒤 본다.
// 이 시험이 남긴 자리가 다른 시험의 시작 자리를 바꾸지 않게 다른 시험이 다 끝난 뒤(playwright.config.ts RUNS_LAST) 돈다.

const LESSON = `/ilmunta/${ILMUNTA_PAIR_LESSON.no}`;
const LECTURE_ROW = new RegExp(`^.*${ILMUNTA_PAIR_LESSON.no}과 강의 1/2`);

/** 다른 기기를 흉내 낸 새 브라우저 칸(같은 기기 모양, 기기 저장소는 비었다) */
async function newDevice(browser: Browser): Promise<BrowserContext> {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } =
    test.info().project.use;
  return browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  });
}

function lectureRow(page: Page) {
  return page.getByRole("button", { name: LECTURE_ROW });
}

async function audioTime(page: Page): Promise<number> {
  return page.evaluate(
    () => document.querySelector("audio")?.currentTime ?? -1,
  );
}

/** 재생 중인 강의를 sec초로 옮기고 멈춘다(사용자가 멈춘 것과 같은 pause 이벤트) */
async function stopAt(page: Page, sec: number) {
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  await page.evaluate(async (to) => {
    const a = document.querySelector("audio");
    if (!a) throw new Error("audio 없음");
    await new Promise<void>((done) => {
      a.addEventListener("seeked", () => done(), { once: true });
      a.currentTime = to;
    });
    a.pause();
  }, sec);
}

type Entry = { book: string; kind: string; sec: number; cleared?: true };

/** 서버 상태 문서에 남은 일문따 강의 자리들 */
async function serverEntries(page: Page): Promise<Entry[]> {
  const res = await page.request.get("/api/state/player-resume");
  const doc = (await res.json()) as {
    value: { entries: Record<string, Entry> };
  } | null;
  return Object.values(doc?.value.entries ?? {}).filter(
    (e) => e.book === "ilmunta" && e.kind === "lecture",
  );
}

test.describe.configure({ mode: "serial" });

test("관리자가 강의를 멈춘 자리부터 다른 기기에서 이어 듣고, 처음부터를 누르면 0초로, 끝까지 들은 강의는 처음부터 튼다", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  // 폰: 강의를 20초까지 듣고 멈춘다
  await login(page, LESSON);
  await lectureRow(page).click();
  await stopAt(page, 20);
  // 멈춘 자리가 서버에 올라갈 때까지(자리가 바뀌고 몇 초 뒤 맞춘다)
  await expect
    .poll(async () => (await serverEntries(page)).map((e) => e.sec), {
      timeout: 15_000,
    })
    .toContain(20);

  // PC(새 브라우저 칸, 같은 로그인): 강의 줄에 이어 들을 자리가 보이고, 누르면 3초 앞(17초)부터
  const pc = await newDevice(browser);
  const pcPage = await pc.newPage();
  await login(pcPage, LESSON);
  await expect(lectureRow(pcPage)).toContainText("0:17부터 이어 듣기");
  await lectureRow(pcPage).click();
  await expect.poll(() => audioIsPlaying(pcPage)).toBe(true);
  const resumedAt = await audioTime(pcPage);
  expect(resumedAt).toBeGreaterThanOrEqual(17);
  expect(resumedAt).toBeLessThan(21);

  // 잠깐 뜬 "처음부터"를 누르면 0초로
  const notice = pcPage.locator("[data-resume-notice]");
  await expect(notice).toContainText("0:17부터 이어 들어요");
  await notice.getByRole("button", { name: "처음부터" }).click();
  await expect.poll(() => audioTime(pcPage)).toBeLessThan(3);
  await expect(notice).toHaveCount(0);

  // PC에서 다시 20초에 멈췄다가, 끝 무렵(38초, 90% 넘게)까지 듣고 멈추면 남은 자리가 지워진다
  await stopAt(pcPage, 20);
  await pcPage.evaluate(() => document.querySelector("audio")?.play());
  await stopAt(pcPage, 38);
  await expect
    .poll(async () => (await serverEntries(pcPage)).map((e) => !!e.cleared), {
      timeout: 15_000,
    })
    .toEqual([true]);
  await pc.close();

  // 폰으로 돌아와 다시 열면: 폰에 있던 옛 자리(20초)가 되살아나지 않고 처음부터 튼다
  await page.goto(LESSON);
  // 화면을 열 때 서버와 맞춘 결과가 이 기기 저장소에 들어올 때까지(맞추기 전에 누르면 옛 자리로 틀 수 있다)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = localStorage.getItem("sj-resume");
        const entries = raw
          ? (JSON.parse(raw).state.doc.entries as Record<string, Entry>)
          : {};
        return Object.values(entries)
          .filter((e) => e.book === "ilmunta" && e.kind === "lecture")
          .map((e) => !!e.cleared);
      }),
    )
    .toEqual([true]);
  await expect(lectureRow(page)).not.toContainText("이어 듣기");
  await lectureRow(page).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  expect(await audioTime(page)).toBeLessThan(3);
  await expect(page.locator("[data-resume-notice]")).toHaveCount(0);
});

test("방문자는 자기 브라우저 안에서만 이어 듣고, 서버에는 자리를 남기지 않는다", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const before = await serverEntries(page);
  await page.goto(LESSON);
  await lectureRow(page).click();
  await stopAt(page, 24);

  // 첫 화면 "이어 듣기" 카드: 누르면 그 자리 3초 앞부터
  await page.goto("/");
  const home = page.locator("[data-resume-home]");
  await expect(home).toContainText("2과 강의 1/2");
  await expect(home).toContainText("0:21부터 이어 듣기");
  await home.click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  expect(await audioTime(page)).toBeGreaterThanOrEqual(21);
  await expect(home).toHaveCount(0);
  await stopAt(page, 24);

  // 같은 브라우저에서 강 화면을 다시 열면 21초부터
  await page.goto(LESSON);
  await expect(lectureRow(page)).toContainText("0:21부터 이어 듣기");
  await lectureRow(page).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  expect(await audioTime(page)).toBeGreaterThanOrEqual(21);

  // 다른 브라우저(방문자)에서는 이어 들을 자리가 없다
  const other = await newDevice(browser);
  const otherPage = await other.newPage();
  await otherPage.goto(LESSON);
  await expect(lectureRow(otherPage)).toBeVisible();
  await expect(lectureRow(otherPage)).not.toContainText("이어 듣기");
  await other.close();

  expect(await serverEntries(page)).toEqual(before);
});

test("PC에 강의를 올려 둔 채 폰으로 더 듣고 돌아오면, PC에서 재생을 눌러도 폰에서 멈춘 자리부터 이어진다", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  // PC: 20초에 멈춰 둔다(재생기에 강의가 올라 있다)
  await login(page, LESSON);
  await lectureRow(page).click();
  await stopAt(page, 20);
  await expect
    .poll(async () => (await serverEntries(page)).map((e) => e.sec), {
      timeout: 15_000,
    })
    .toContain(20);

  // 폰: 이어 듣다 30초에 멈춘다
  const phone = await newDevice(browser);
  const phonePage = await phone.newPage();
  await login(phonePage, LESSON);
  await expect(lectureRow(phonePage)).toContainText("0:17부터 이어 듣기");
  await lectureRow(phonePage).click();
  await stopAt(phonePage, 30);
  await expect
    .poll(async () => (await serverEntries(phonePage)).map((e) => e.sec), {
      timeout: 15_000,
    })
    .toContain(30);
  await phone.close();

  // PC로 돌아와 다시 열면 이 기기 옛 자리(20초)가 아니라 폰 자리 3초 앞(27초)부터
  await page.reload();
  await expect(lectureRow(page)).toContainText("0:27부터 이어 듣기");
  await lectureRow(page).click();
  await expect.poll(() => audioIsPlaying(page)).toBe(true);
  const at = await audioTime(page);
  expect(at).toBeGreaterThanOrEqual(27);
  expect(at).toBeLessThan(31);
  await expect(page.locator("[data-resume-notice]")).toContainText(
    "0:27부터 이어 들어요",
  );

  // 다른 시험(방문자)에 자리를 남기지 않게 끝 무렵까지 들어 지운다
  await stopAt(page, 38);
  await expect
    .poll(async () => (await serverEntries(page)).map((e) => !!e.cleared), {
      timeout: 15_000,
    })
    .toEqual([true]);
});
