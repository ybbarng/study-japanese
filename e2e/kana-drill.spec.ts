import { expect, type Page, test } from "@playwright/test";
import { type CardId, getSound, parseCardId } from "@/lib/kana/data";
import { LESSONS, lessonCards } from "@/lib/kana/lessons";
import {
  kanaState,
  kanaThrough,
  runLessonDay,
  seedKana,
} from "./helpers/kana-day";
import { drawStroke, guideStrokes, traceGuide } from "./helpers/strokes";

// 빠르게 쓰기(/kana/drill): 소리를 듣고 빨리 쓰는 유창성 연습. 배운 글자만, 자판·손 쓰기, 틀리면 다시 쓰기,
// 범위 직접 고르기, 레슨 끝 "더 해 보기".

/** 2일째(か행)까지 끝낸 사람이 배운 글자 */
const LEARNED_2 = new Set<string>(LESSONS.slice(0, 2).flatMap(lessonCards));

const card = (page: Page) =>
  page
    .locator("[data-drill-card]")
    .getAttribute("data-drill-card") as Promise<CardId>;

const romajiOf = (id: CardId) => getSound(parseCardId(id).soundId).input[0];

/** 지금 문제를 자판으로 맞히고 다음 문제로 넘긴다. 맞힌 글자를 돌려준다 */
async function typeRight(page: Page): Promise<CardId> {
  const item = page.locator("[data-drill-card]");
  const id = await card(page);
  await page.getByLabel("빠르게 쓰기 입력 칸").pressSequentially(romajiOf(id));
  await expect(item).toHaveAttribute("data-drill-phase", "right");
  await page.clock.runFor(600);
  return id;
}

test("자동 범위는 끝낸 레슨 글자만 내고, 자판 60초 판을 끝까지 하면 맞힌 수가 최고 기록·오늘 끝낸 것으로 남는다", async ({
  page,
}) => {
  await seedKana(page, kanaThrough(2));
  await page.clock.install();
  await page.goto("/kana/drill");
  await expect(page.locator("[data-drill-pool]")).toHaveAttribute(
    "data-drill-pool",
    "10",
  );
  await page.getByRole("button", { name: "자판으로 치기" }).click();
  await page.getByRole("button", { name: "60초 도전" }).click();
  await page.getByRole("button", { name: "시작" }).click();

  const seen: CardId[] = [];
  for (let i = 0; i < 6; i++) seen.push(await typeRight(page));
  expect(seen.every((c) => LEARNED_2.has(c))).toBe(true);
  // 바로 앞 글자를 잇달아 내지 않는다
  for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);

  await page.clock.runFor(60_000);
  await expect(page.locator("[data-drill-over]")).toBeVisible();
  await expect(page.locator("[data-drill-score]")).toHaveText("6 / 6");
  const st = await kanaState(page);
  expect(st.bests["drill-keys-timed"]).toBe(6);
  expect(st.today.done).toContain("drill");
  const recorded = Object.keys(st.drills.keys);
  expect(recorded.every((c) => LEARNED_2.has(c))).toBe(true);
  expect(Object.values(st.drills.keys).every((s) => s?.miss === 0)).toBe(true);
});

test("자판으로 틀리면 정답 글자를 보이고 한 번 더 치게 하며, 그 글자 카드는 상자 0으로 돌아간다", async ({
  page,
}) => {
  await seedKana(page, kanaThrough(2));
  await page.clock.install();
  await page.goto("/kana/drill");
  await page.getByRole("button", { name: "자판으로 치기" }).click();
  await page.getByRole("button", { name: "20문제" }).click();
  await page.getByRole("button", { name: "시작" }).click();

  const item = page.locator("[data-drill-card]");
  const id = await card(page);
  const wrong = romajiOf(id) === "ka" ? "ki" : "ka";
  const input = page.getByLabel("빠르게 쓰기 입력 칸");
  await input.pressSequentially(wrong);
  await expect(item).toHaveAttribute("data-drill-phase", "fix");
  await expect(page.locator("[data-drill-correction]")).toContainText(
    getSound(parseCardId(id).soundId).hira ?? "",
  );
  let st = await kanaState(page);
  expect(st.cards[id]?.box).toBe(0);
  expect(st.drills.keys[id]?.miss).toBeCloseTo(0.3);

  // 정답을 쳐야 다음으로 간다
  await input.pressSequentially(romajiOf(id));
  await expect(item).toHaveAttribute("data-drill-phase", "fixed");
  await page.clock.runFor(800);
  await expect(item).toHaveAttribute("data-drill-phase", "answer");
  // 고쳐 친 것은 맞힌 수에 넣지 않는다
  await expect(page.locator("[data-drill-correct]")).toHaveAttribute(
    "data-drill-correct",
    "0",
  );
  st = await kanaState(page);
  expect(st.drills.keys[id]?.n).toBe(1);
});

test("손으로 그리기: 본보기 없이 획순대로 쓰면 맞힌 것으로 적고 손 쓰기 기록에 남는다", async ({
  page,
}) => {
  await seedKana(page, kanaThrough(2));
  await page.goto("/kana/drill");
  await page.getByRole("button", { name: "손으로 그리기" }).click();
  await page.getByRole("button", { name: "20문제" }).click();
  await page.getByRole("button", { name: "시작" }).click();
  const pad = page.getByLabel("빠르게 쓰기 칸");
  await expect(pad).toBeVisible();
  await page
    .locator("svg[data-stroke-guide] path[data-stroke]")
    .first()
    .waitFor({ state: "attached", timeout: 20_000 });
  const id = await card(page);
  expect(LEARNED_2.has(id)).toBe(true);
  await traceGuide(page, pad);
  await expect(page.locator(`[data-drill-card="${id}"]`)).toHaveAttribute(
    "data-drill-phase",
    "right",
  );
  await expect(page.locator("[data-drill-speed]")).toBeVisible();
  const st = await kanaState(page);
  expect(st.drills.hand[id]).toMatchObject({ n: 1, miss: 0 });
  expect(st.drills.keys).toEqual({});
});

test("손으로 그리기: 칸 구석에 절반 크기로 써도 획순과 모양이 맞으면 고쳐 쓴 획 없이 맞힌다", async ({
  page,
}) => {
  await seedKana(page, kanaThrough(2));
  await page.goto("/kana/drill");
  await page.getByRole("button", { name: "손으로 그리기" }).click();
  await page.getByRole("button", { name: "20문제" }).click();
  await page.getByRole("button", { name: "시작" }).click();
  const pad = page.getByLabel("빠르게 쓰기 칸");
  await page
    .locator("svg[data-stroke-guide] path[data-stroke]")
    .first()
    .waitFor({ state: "attached", timeout: 20_000 });
  const id = await card(page);
  for (const stroke of await guideStrokes(page))
    await drawStroke(
      page,
      pad,
      stroke.map(([x, y]) => [0.05 + x * 0.5, 0.05 + y * 0.5]),
    );
  await expect(page.locator(`[data-drill-card="${id}"]`)).toHaveAttribute(
    "data-drill-phase",
    "right",
  );
  expect((await kanaState(page)).drills.hand[id]).toMatchObject({
    n: 1,
    miss: 0,
  });
});

test("범위를 직접 고르면 고른 글자만 나오고, 고른 범위와 방식은 다음에 열어도 남아 있다", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/kana/drill");
  // 아무 레슨도 안 끝냈으면 자동 범위는 비어 있다
  await expect(page.locator("[data-drill-pool]")).toHaveAttribute(
    "data-drill-pool",
    "0",
  );
  await expect(page.getByRole("button", { name: "시작" })).toBeDisabled();
  await page.getByRole("button", { name: "자판으로 치기" }).click();
  await page.getByRole("button", { name: "직접 고르기" }).click();
  const custom = page.locator("[data-drill-custom]");
  await custom.getByRole("button", { name: "ひらがな" }).click();
  await custom.getByRole("button", { name: "カタカナ" }).click();
  await custom.getByRole("button", { name: "あ행" }).click();
  await custom.getByRole("button", { name: "か행" }).click();
  await custom.getByRole("button", { name: "さ행" }).click();
  await expect(page.locator("[data-drill-pool]")).toHaveAttribute(
    "data-drill-pool",
    "5",
  );

  await page.reload();
  await expect(
    page.getByRole("button", { name: "직접 고르기" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("[data-drill-pool]")).toHaveAttribute(
    "data-drill-pool",
    "5",
  );
  await page.getByRole("button", { name: "시작" }).click();
  for (let i = 0; i < 3; i++) {
    const id = await typeRight(page);
    expect(id).toMatch(/^kata:(sa|shi|su|se|so)$/);
  }
  // 배우지 않은 글자는 카드를 만들지 않는다
  const st = await kanaState(page);
  expect(st.cards).toEqual({});
});

test('레슨 끝 "더 해 보기"는 그날 글자와 앞날 글자로 짧은 판을 연다', async ({
  page,
}) => {
  test.slow();
  await seedKana(page, kanaThrough(4));
  await page.clock.install();
  await page.goto("/kana/lesson/d05");
  await runLessonDay(page, "5일째 끝!");
  await page
    .getByRole("button", { name: "더 해 보기 · 오늘 글자 빠르게 쓰기" })
    .click();
  await expect(page).toHaveURL("/kana/drill?lesson=d05");
  await expect(
    page.getByText(/5일째 글자\(なにぬねの\)와 앞날 글자/),
  ).toBeVisible();
  await expect(page.locator("[data-drill-pool]")).toHaveAttribute(
    "data-drill-pool",
    "25",
  );
  await page.getByRole("button", { name: "자판으로 치기" }).click();
  await page.getByRole("button", { name: "8문제" }).click();
  await page.getByRole("button", { name: "시작" }).click();
  for (let i = 0; i < 8; i++) await typeRight(page);
  await expect(page.locator("[data-drill-over]")).toBeVisible();
  await expect(page.locator("[data-drill-score]")).toHaveText("8 / 8");
  const st = await kanaState(page);
  // 짧은 판 기록은 60초·20문제 판 기록과 따로 둔다
  expect(Object.keys(st.bests)).toEqual(["drill-keys-count-short"]);
  // 그날 글자를 더 자주 내지만 앞날 글자도 섞일 수 있고, 배운 범위 밖은 나오지 않는다
  const through5 = new Set<string>(LESSONS.slice(0, 5).flatMap(lessonCards));
  expect(Object.keys(st.drills.keys).every((c) => through5.has(c))).toBe(true);
});
