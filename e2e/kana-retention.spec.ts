import { expect, test } from "@playwright/test";
import { ALL_CARD_IDS, type CardId } from "@/lib/kana/data";
import { LESSONS } from "@/lib/kana/lessons";
import { DAY } from "@/lib/kana/srs";
import { emptyKanaData } from "@/lib/kana/state";
import { readingHangul } from "@/lib/kana/words";
import {
  kanaState,
  runLessonDay,
  seedKana as seed,
  kanaThrough as stateThrough,
} from "./helpers/kana-day";
import { answerQuiz } from "./helpers/kana-lesson";
import { traceGuide } from "./helpers/strokes";

// 가나를 잊지 않게: 하루 레슨(섞어 복습·게임·강의 낱말 읽기), 점검, 헷갈리는 짝, 소리 듣고 쓰기,
// 강 화면 가나 읽기, 옛 기록 옮기기. 가짜 교재 2강 단어는 かわ·そら·はな·うみ·ねこ(e2e/fixtures/textbook.ts).

test("하루 레슨(5일째 な행)을 끝까지: 소리 먼저 안내 → 새 글자 → 섞어 복습 → 게임 → 입력 → 방금 들은 강의 낱말 20% 읽기", async ({
  page,
}) => {
  test.slow();
  await seed(page, stateThrough(4));
  await page.clock.install();
  await page.goto("/kana/lesson/d05");
  await expect(page.getByText("소리 먼저 · 일무따 2강")).toBeVisible();
  const run = await runLessonDay(page, "5일째 끝!");
  expect(run.seen).toEqual(["game", "mix", "type", "words", "write"]);
  // 1주는 낱말 세 개 모두 칠 철자가 처음부터 보인다. な행 날은 새 입력 규칙이 없다
  expect(run.typeRules).toEqual([]);
  expect(run.typed).toEqual([
    { hint: "always", keysBefore: true },
    { hint: "always", keysBefore: true },
    { hint: "always", keysBefore: true },
  ]);
  await expect(page.getByText("입력 3 / 3")).toBeVisible();
  expect(run.lectureText).toBe(
    "방금 들은 일무따 2강 낱말 5개 중 1개(20%)를 오늘까지 배운 글자로 읽을 수 있어요.",
  );
  // 방금 들은 강의 낱말(ねこ)을 맨 먼저 읽는다
  expect(run.firstWordFrom).toBe("일무따 2강");
  await expect(
    page.getByText("일무따 2강 낱말 20% 읽을 수 있음"),
  ).toBeVisible();
  // 과정 기간의 오늘 할 것은 레슨 하나라 다 했다
  await expect(page.getByText("오늘 할 것을 다 했어요")).toBeVisible();
  const st = await kanaState(page);
  expect(st.lessons.d05).toBeGreaterThan(0);
  expect(Object.keys(st.cards)).toEqual(
    expect.arrayContaining(["hira:na", "hira:no"]),
  );
});

test("입력 단계 힌트 줄이기: 2주(8일째)는 틀린 뒤에야 칠 철자가 보이고, 3주(17일째)는 틀린 뒤 단추만 나온다", async ({
  page,
}) => {
  test.slow();
  await seed(page, stateThrough(7));
  await page.clock.install();
  await page.goto("/kana/lesson/d08");
  const week2 = await runLessonDay(page, "8일째 끝!", { typeMissFirst: true });
  expect(week2.typed).toEqual(
    Array(3).fill({
      hint: "after-miss",
      keysBefore: false,
      keysAfterMiss: true,
      buttonAfterMiss: false,
    }),
  );
  // 처음 친 답이 틀렸으니 맞힌 수에 넣지 않는다
  await expect(page.getByText("입력 0 / 3")).toBeVisible();

  await page.goto("/kana/lesson/d17");
  const week3 = await runLessonDay(page, "17일째 끝!", {
    typeMissFirst: true,
  });
  expect(week3.typed).toEqual(
    Array(3).fill({
      hint: "on-request",
      keysBefore: false,
      keysAfterMiss: false,
      buttonAfterMiss: true,
    }),
  );
});

test("입력 단계 첫 화면은 그날 새 입력 규칙을 가르친다: わ행 날은 ん=nn과 を=wo, 새 규칙 낱말은 2주여도 철자가 보인다", async ({
  page,
}) => {
  test.slow();
  await seed(page, stateThrough(9));
  await page.clock.install();
  await page.goto("/kana/lesson/d10");
  const run = await runLessonDay(page, "10일째 끝!");
  expect(run.typeRules).toEqual(["n", "wo"]);
  // を 낱말과 ん 낱말은 꼭 들어가고, 새 규칙을 쓰는 낱말은 한 단계 쉬운 "늘 보임"
  expect(
    run.typed.filter((t) => t.hint === "always").length,
  ).toBeGreaterThanOrEqual(2);
  for (const t of run.typed) expect(t.keysBefore).toBe(t.hint === "always");
});

test("과정을 끝낸 뒤 가나 홈은 주간 점검부터 이끌고, 점검에서 틀린 글자는 복습 맨 앞으로 돌아가며 주별 그래프가 생긴다", async ({
  page,
}) => {
  test.slow();
  await seed(page, stateThrough(LESSONS.length));
  await page.clock.install();
  await page.goto("/kana");
  const flow = page.getByRole("list", { name: "오늘 할 것" });
  // 주간 점검·복습·짝·받아쓰기·빠르게 쓰기·낱말 놀이·강의 낱말 읽기
  await expect(flow.locator("[data-flow-step]")).toHaveCount(7);
  await expect(page.locator("[data-today-step]")).toHaveAttribute(
    "data-today-step",
    "check",
  );
  await page.locator("[data-today-step]").click();
  await expect(page).toHaveURL("/kana/check");
  await page.getByRole("button", { name: "점검 시작" }).click();
  const main = page.locator("main");
  // 첫 문제는 일부러 틀린다
  await answerQuiz(page, true);
  await page.getByRole("button", { name: /^다음/ }).click();
  for (let i = 0; i < 19; i++) {
    await answerQuiz(page);
    await page.clock.runFor(700);
  }
  await expect(main.getByText("19 / 20")).toBeVisible();
  await expect(main.getByText(/복습 맨 앞으로 돌렸어요/)).toBeVisible();
  const st = await kanaState(page);
  expect(st.checks).toHaveLength(1);
  const missed = st.checks[0].missed[0] as CardId;
  expect(st.cards[missed]).toMatchObject({ box: 0, lastCorrect: false });
  await expect(page.locator("svg[data-trend-weeks='1']:visible")).toHaveCount(
    1,
  );
  await page
    .getByRole("link", { name: /오늘 할 것 이어서 →\s*오늘 복습/ })
    .click();
  await expect(page).toHaveURL("/kana/review");
});

test("헷갈리는 짝: 실제로 헷갈린 さ·ち 짝을 먼저 나란히 보이고 묶음 안에서만 고르게 한다", async ({
  page,
}) => {
  const data = stateThrough(LESSONS.length);
  data.confusions = {
    "hira:chi|hira:sa": { miss: 2, last: Date.now() - DAY },
  };
  await seed(page, data);
  await page.clock.install();
  await page.goto("/kana/pairs");
  await expect(page.getByText("직접 2번 헷갈렸던 짝이에요")).toBeVisible();
  await expect(page.locator("[data-pair-card]")).toHaveCount(3);
  await expect(page.locator("[data-pair-card='hira:sa']")).toBeVisible();
  await page.getByRole("button", { name: "골라 보기" }).click();
  // 보기는 묶음 글자 셋뿐
  // (소리 문제의 큰 소리 단추도 h-24라 이름표가 있는 단추는 뺀다)
  await expect(page.locator("main button.h-24:not([aria-label])")).toHaveCount(
    3,
  );
  for (let i = 0; i < 40; i++) {
    if (await page.getByRole("button", { name: "골라 보기" }).isVisible())
      await page.getByRole("button", { name: "골라 보기" }).click();
    if (await page.getByText("짝 연습 끝!").isVisible()) break;
    if (await page.locator("main button.h-24:not([aria-label])").count()) {
      await answerQuiz(page);
      await page.clock.runFor(700);
    }
  }
  await expect(page.getByText("짝 연습 끝!")).toBeVisible();
  const st = await kanaState(page);
  // 모두 맞혀 헷갈린 횟수를 하나 덜었다
  expect(st.confusions["hira:chi|hira:sa"]?.miss).toBe(1);
  expect(st.today.done).toContain("pairs");
});

test("소리 듣고 쓰기: 본보기 없이 쓰면 혼자 떠올린 것으로, 글자를 보고 쓰면 틀린 것으로 적는다", async ({
  page,
}) => {
  await seed(page, stateThrough(2));
  await page.goto("/kana/dictation");
  const pad = page.getByLabel("받아쓰기 칸");
  await expect(pad).toBeVisible();
  await expect(page.getByText(/소리를 듣고 히라가나로 써요/)).toBeVisible();
  // 본보기가 화면에 보이지 않는다(투명한 채 채점용으로만 있다)
  await expect(page.locator("svg[data-stroke-guide]")).toBeAttached();
  await traceGuide(page, pad);
  await expect(page.getByText("혼자 떠올려 썼어요!")).toBeVisible();
  const first = await page
    .locator("svg[data-stroke-guide]")
    .getAttribute("data-stroke-guide");
  await page.getByRole("button", { name: "다음 →" }).click();

  await page.getByRole("button", { name: "모르겠어요 · 글자 보기" }).click();
  await traceGuide(page, pad);
  await expect(page.getByText(/본보기를 보고 썼어요/)).toBeVisible();
  const st = await kanaState(page);
  const ids = Object.entries(st.writes);
  expect(ids.map(([, w]) => w?.solo).sort()).toEqual([0, 1]);
  const soloId = ids.find(([, w]) => w?.solo === 1)?.[0] as CardId;
  expect(ALL_CARD_IDS).toContain(soloId);
  expect(first).toBeTruthy();
});

test("일무따 강 화면 단어 단계 끝에서 그 강 낱말을 가나로 읽고, 가나 홈 오늘 할 것에 끝낸 것으로 적힌다", async ({
  page,
}) => {
  await seed(page, stateThrough(LESSONS.length));
  await page.goto("/ilmuta/2?step=words");
  const box = page.getByRole("region", { name: "가나로 읽기" });
  await expect(box).toContainText("이 강 낱말 5개");
  await box.getByRole("button", { name: "가나로 읽어 보기" }).click();
  for (let i = 0; i < 5; i++) {
    const kana = (await box.locator("p[lang=ja]").textContent())?.trim() ?? "";
    await box
      .getByRole("button", { name: readingHangul(kana) ?? "", exact: true })
      .click();
    await box.getByRole("button", { name: /^(다음|끝)$/ }).click();
  }
  await expect(box).toContainText("5 / 5");
  expect((await kanaState(page)).today.done).toContain("lecture");
  await page.goto("/kana");
  await expect(page.locator("[data-flow-step='lecture']")).toHaveAttribute(
    "data-done",
    "1",
  );
});

test("옛 18레슨 기록(h1~h3)은 25일 과정의 1~6일째로 옮겨지고, 다음 할 것은 1주 점검이다", async ({
  page,
}) => {
  const now = Date.now();
  const old = {
    ...emptyKanaData(now - DAY),
    lessons: { h1: now - 3 * DAY, h2: now - 2 * DAY, h3: now - DAY },
  };
  await seed(page, old, 1);
  await page.goto("/kana");
  await expect(page.locator("[data-today-step]")).toContainText(
    "7일째 · 1주 점검",
  );
  const st = await kanaState(page);
  expect(Object.keys(st.lessons).sort()).toEqual([
    "d01",
    "d02",
    "d03",
    "d04",
    "d05",
    "d06",
  ]);
});
