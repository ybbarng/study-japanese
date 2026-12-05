// 재생 기록 확인: 실제 교재로 일무따 강 화면의 재생 기록 칸(끝까지 들은 횟수·누적·최근 회차·잠깐 재생),
// 60강 지도의 강 줄 "n번", 방문자 화면, 일문따 과 화면의 트랙 횟수와 과 단위 칸이 맞게 보이는지. 폰·PC 모두.
// 지도: .claude/skills/verify-app/maps/listen-history.md
// 기록은 임시 DB에 관리자로 넣는다. 길이는 실제 교재 길이(API가 주는 durationSec)에 맞춰 정한다.
// 같은 clientId라 두 번째 화면에서는 다시 들어가지 않아 판정 수가 같다.
// 날짜는 3월로 둔다. 기대 일정 흐름은 1월 20일까지만 보고 그보다 뒤의 기록은 아직 없는 것으로 판정하므로,
// 이 기록이 7강을 끝낸 것으로 만들어도 그 흐름의 앞섬·늦음 수가 바뀌지 않는다(같은 인스턴스를 폰→PC로 쓴다).

import type {
  Browser,
  BrowserContextOptions,
  Locator,
  Page,
} from "@playwright/test";
import type { Evidence } from "../evidence";
import { login } from "./lecture";

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

/** 일무따 강(다른 흐름이 쓰지 않는 강). 강의 기록 열쇠 L07 */
const ILMUTA_LESSON = 7;
const ILMUTA_ITEM = "L07";
/** 일문따 과와 그 첫 강의 */
const ILMUNTA_LESSON = 5;
const ILMUNTA_ITEM = "L05-01";

const textOf = (loc: Locator) =>
  loc
    .first()
    .evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim())
    .catch(() => "");

interface History {
  durationSec: number | null;
  full: number;
  sessions: number;
  brief: number;
}

async function historyOf(page: Page, book: string, item: string) {
  const res = await page.request.get(
    `/api/listen?book=${book}&history=${item}`,
  );
  const body = (await res.json()) as { histories: Record<string, History> };
  return body.histories[item];
}

async function seed(page: Page, ilmutaLen: number, ilmuntaLen: number) {
  const row = (
    id: string,
    book: string,
    item: string,
    iso: string,
    listenedSec: number,
    completed: boolean,
  ) => ({
    clientId: `verify-history-${id}`,
    book,
    item,
    kind: "lecture",
    startedAt: kst(iso),
    listenedSec: Math.round(listenedSec * 10) / 10,
    completed,
  });
  const res = await page.request.post("/api/listen", {
    data: {
      events: [
        // 멈췄다 20분 뒤 이어 들어 합이 95%: 한 회차, 끝까지 1번
        row(
          "a",
          "ilmuta",
          ILMUTA_ITEM,
          "2027-03-01T09:00",
          ilmutaLen * 0.5,
          false,
        ),
        row(
          "b",
          "ilmuta",
          ILMUTA_ITEM,
          "2027-03-01T09:20",
          ilmutaLen * 0.45,
          false,
        ),
        // 잠깐 누른 것
        row("c", "ilmuta", ILMUTA_ITEM, "2027-03-02T08:00", 10, false),
        // 반복 재생으로 두 번
        row(
          "d",
          "ilmuta",
          ILMUTA_ITEM,
          "2027-03-03T08:00",
          ilmutaLen * 2,
          true,
        ),
        row("e", "ilmunta", ILMUNTA_ITEM, "2027-03-04T08:00", ilmuntaLen, true),
      ],
    },
  });
  return res.status();
}

export async function listenHistoryFlow(opts: {
  page: Page;
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
  password: string;
}) {
  const { page, ev, view, password } = opts;
  const flow = "listen-history";
  const tag = `${view}-listen-history`;

  await login(page, password, "/ilmuta");
  const before = await historyOf(page, "ilmuta", ILMUTA_ITEM);
  const ilmuntaBefore = await historyOf(page, "ilmunta", ILMUNTA_ITEM);
  const len = before?.durationSec ?? null;
  const ilmuntaLen = ilmuntaBefore?.durationSec ?? null;
  if (len === null || ilmuntaLen === null) {
    ev.check({
      flow,
      view,
      name: "강의 길이를 앎",
      ok: false,
      detail: `${ILMUTA_ITEM} ${len}, ${ILMUNTA_ITEM} ${ilmuntaLen}(교재 길이가 없으면 합쳐 끝까지를 셀 수 없다)`,
    });
    return;
  }
  const status = await seed(page, len, ilmuntaLen);
  const h = await historyOf(page, "ilmuta", ILMUTA_ITEM);
  ev.check({
    flow,
    view,
    name: "기록을 회차로 셈(이어 들은 1번 + 반복 2번, 잠깐 재생 1번)",
    ok: status === 200 && h.full === 3 && h.sessions === 2 && h.brief === 1,
    detail: `POST ${status}, ${ILMUTA_ITEM} 길이 ${Math.round(len)}초 → 끝까지 ${h.full}번, 회차 ${h.sessions}, 잠깐 재생 ${h.brief}`,
  });

  // 1. 강 화면 재생 기록 칸
  await page.goto(`/ilmuta/${ILMUTA_LESSON}`);
  const card = page.getByRole("region", { name: "재생 기록" });
  await card.waitFor({ timeout: 15_000 });
  await card.scrollIntoViewIfNeeded();
  const text = await textOf(card);
  const want = {
    "3번 들음": text.includes("3번 들음"),
    "잠깐 재생 1번": text.includes("잠깐 재생 1번"),
    회분: text.includes("회분"),
    "3/3 (수) 08:00 끝까지 2번":
      text.includes("3/3 (수) 08:00") && text.includes("끝까지 2번"),
    "3/1 (월) 09:00 2번 나눠 들음":
      text.includes("3/1 (월) 09:00") && text.includes("2번 나눠 들음"),
    "잠깐 누른 3/2는 목록에 없음": !text.includes("3/2 (화)"),
  };
  const missing = Object.entries(want)
    .filter(([, ok]) => !ok)
    .map(([k]) => k);
  ev.check({
    flow,
    view,
    name: "강 화면 재생 기록 칸",
    ok: missing.length === 0,
    detail:
      missing.length === 0
        ? `"${text.slice(0, 140)}"`
        : `빠짐: ${missing.join(", ")} / "${text.slice(0, 140)}"`,
    shot: await ev.shot(page, `${tag}-lesson`),
  });
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  ev.check({
    flow,
    view,
    name: "강 화면이 옆으로 넘치지 않음",
    ok: over <= 1,
    detail: `scrollWidth - innerWidth = ${over}px`,
  });

  // 2. 60강 지도의 강 줄
  await page.goto("/ilmuta");
  const badge = page.locator(`#lesson-${ILMUTA_LESSON} [data-lecture-listens]`);
  await page.locator(`#lesson-${ILMUTA_LESSON}`).scrollIntoViewIfNeeded();
  const badgeText = await textOf(badge);
  ev.check({
    flow,
    view,
    name: "지도 강 줄에 강의 끝까지 들은 횟수",
    ok: badgeText.includes("3번"),
    detail: `${ILMUTA_LESSON}강 줄 "${badgeText}"`,
    shot: await ev.shot(page, `${tag}-map`),
  });

  // 3. 방문자도 같은 기록을 본다
  const ctx = await opts.browser.newContext(opts.contextOptions);
  try {
    const v = await ctx.newPage();
    await v.goto(`/ilmuta/${ILMUTA_LESSON}`);
    const vCard = v.getByRole("region", { name: "재생 기록" });
    await vCard.waitFor({ timeout: 15_000 });
    const vText = await textOf(vCard.locator("[data-listen-full]"));
    ev.check({
      flow,
      view,
      name: "방문자 화면도 같은 횟수",
      ok: vText === "3번 들음",
      detail: `방문자 "${vText}"`,
    });
  } finally {
    await ctx.close();
  }

  // 4. 일문따 과 화면
  await page.goto(`/ilmunta/${ILMUNTA_LESSON}`);
  const track = page
    .locator('[aria-label="강의와 예문"] [data-lecture-listens]')
    .first();
  await track.waitFor({ timeout: 15_000 }).catch(() => {});
  const trackText = await textOf(track);
  const lessonCard = page.getByRole("region", { name: "재생 기록" });
  await lessonCard.scrollIntoViewIfNeeded().catch(() => {});
  const lessonText = await textOf(lessonCard);
  ev.check({
    flow,
    view,
    name: "일문따 강의 트랙 횟수와 과 단위 칸",
    ok:
      trackText.includes("1번") &&
      lessonText.includes("1번 들음") &&
      lessonText.includes("3/4 (목) 08:00") &&
      lessonText.includes("강의 1/"),
    detail: `트랙 "${trackText}", 칸 "${lessonText.slice(0, 120)}"`,
    shot: await ev.shot(page, `${tag}-ilmunta`),
  });
}
