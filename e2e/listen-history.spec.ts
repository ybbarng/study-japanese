import { expect, type Page, test } from "@playwright/test";
import { login } from "./helpers/auth";

// 재생 기록: 들은 기록 줄을 회차로 묶어 끝까지 들은 횟수·최근 회차를 강 화면·지도·과 화면에 보인다.
// 기록은 11월 날짜로 넣어, 다른 시험이 지금 시각에 남기는 재생과 회차가 섞이지 않게 한다.
// 다른 시험(3강 강의를 조금 트는 시험)이 회차를 더할 수 있어, 횟수는 서버 API가 센 값과 화면이 같은지로 본다.

const kst = (iso: string) => Date.parse(`${iso}+09:00`);

interface History {
  full: number;
  brief: number;
}

async function seed(page: Page) {
  const tag = test.info().project.name;
  const row = (
    id: string,
    book: string,
    item: string,
    iso: string,
    listenedSec: number,
    completed: boolean,
  ) => ({
    clientId: `e2e-history-${tag}-${id}`,
    book,
    item,
    kind: "lecture",
    startedAt: kst(iso),
    listenedSec,
    completed,
  });
  const res = await page.request.post("/api/listen", {
    data: {
      events: [
        // 3강 강의(40초): 멈췄다 10분 뒤 이어 들어 합이 90%를 넘는 한 회차
        row("a", "ilmuta", "L03", "2026-11-02T09:00", 20, false),
        row("b", "ilmuta", "L03", "2026-11-02T09:10", 18, false),
        // 잠깐 누른 것
        row("c", "ilmuta", "L03", "2026-11-03T08:00", 5, false),
        // 반복 재생으로 두 번
        row("d", "ilmuta", "L03", "2026-11-04T08:00", 80, true),
        // 일문따 5과 둘째 강의를 끝까지 한 번
        row("e", "ilmunta", "L05-02", "2026-11-05T08:00", 3, true),
      ],
    },
  });
  expect(res.status()).toBe(200);
}

async function historyOf(
  page: Page,
  book: string,
  item: string,
): Promise<History> {
  const res = await page.request.get(
    `/api/listen?book=${book}&history=${item}`,
  );
  expect(res.status()).toBe(200);
  const { histories } = (await res.json()) as {
    histories: Record<string, History>;
  };
  return histories[item];
}

test("강 화면 재생 기록 칸이 끝까지 들은 횟수와 이어 들은 회차를 보이고, 지도·방문자 화면도 같은 횟수를 보인다", async ({
  page,
  browser,
}) => {
  await login(page, "/ilmuta");
  await seed(page);
  const h = await historyOf(page, "ilmuta", "L03");
  // 넣은 기록만으로 끝까지 3번(이어 들은 1번 + 반복 2번), 잠깐 재생 1번
  expect(h.full).toBeGreaterThanOrEqual(3);
  expect(h.brief).toBeGreaterThanOrEqual(1);

  await page.goto("/ilmuta/3");
  const card = page.getByRole("region", { name: "재생 기록" });
  await expect(card.locator("[data-listen-full]")).toHaveText(
    `${h.full}번 들음`,
  );
  await expect(card).toContainText(`잠깐 재생 ${h.brief}번`);
  await expect(card).toContainText("11/4 (수) 08:00");
  await expect(card).toContainText("끝까지 2번");
  await expect(card).toContainText("11/2 (월) 09:00");
  await expect(card).toContainText("2번 나눠 들음");
  // 잠깐 누른 날은 회차 목록에 없다
  await expect(card).not.toContainText("11/3 (화)");
  // 재생 카드 글도 끝까지 들은 횟수가 주 숫자다
  await expect(page.getByRole("button", { name: /이 강 강의/ })).toContainText(
    `${h.full}번 들음`,
  );

  await page.goto("/ilmuta");
  await expect(page.locator("#lesson-3 [data-lecture-listens]")).toHaveText(
    `강의 끝까지 ${h.full}번 들음`,
  );

  // 방문자도 관리자 기록을 본다
  const visitor = await browser.newContext();
  try {
    const v = await visitor.newPage();
    await v.goto("/ilmuta/3");
    await expect(
      v
        .getByRole("region", { name: "재생 기록" })
        .locator("[data-listen-full]"),
    ).toHaveText(`${h.full}번 들음`);
  } finally {
    await visitor.close();
  }
});

test("일문따 과 화면: 강의 트랙에 끝까지 들은 횟수, 과 단위 재생 기록 칸에 어느 강의인지 붙는다", async ({
  page,
}) => {
  await login(page, "/ilmunta/5");
  await seed(page);
  const h = await historyOf(page, "ilmunta", "L05-02");
  expect(h.full).toBeGreaterThanOrEqual(1);

  await page.goto("/ilmunta/5");
  // 버즈챌린지 시험도 5과 강의를 들어 두므로 기록을 넣은 둘째 강의 트랙만 본다
  await expect(
    page
      .getByRole("button", { name: /강의 2\/2/ })
      .locator("[data-lecture-listens]"),
  ).toHaveText(`✓ ${h.full}번 끝까지 들음`);
  const card = page.getByRole("region", { name: "재생 기록" });
  await expect(card).toContainText("11/5 (목) 08:00");
  await expect(card).toContainText("강의 2/2");
});
