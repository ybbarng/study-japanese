import { expect, type Page, test } from "@playwright/test";
import { LESSONS } from "@/lib/kana/lessons";
import { login } from "./helpers/auth";

// 기대 일정과 빠름·지연 표시. 날짜는 서버 화면이면 ?now=, 브라우저 화면(가나)이면 Playwright clock으로 넣는다.
// 일무따 기록은 가짜 교재(0~3강)에 없는 5강으로 넣는다. 판정은 계획의 0~60강 들은 기록으로 하므로 요약에 잡히고,
// 다른 시험이 보는 0~3강의 "이어서 할 강"은 바뀌지 않는다. 그래도 "기록 없음"부터 보려고
// playwright.config.ts에서 다른 시험보다 먼저 도는 프로젝트로 떼어 둔다.

// 첫 시험이 "기록 없음"부터 보고 그 안에서 기록을 넣으므로 차례대로 돈다
test.describe.configure({ mode: "serial" });

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const at = (path: string, iso: string) =>
  `${path}${path.includes("?") ? "&" : "?"}now=${encodeURIComponent(`${iso}+09:00`)}`;

/** 5강 강의를 12월 20일 아침에 끝까지 들은 기록(1월 8일 몫을 19일 일찍) */
async function finishLesson5Early(page: Page) {
  const res = await page.request.post("/api/listen", {
    data: {
      events: [
        {
          clientId: `e2e-schedule-${test.info().project.name}`,
          book: "ilmuta",
          item: "L05",
          kind: "lecture",
          startedAt: kst("2026-12-20T10:00"),
          listenedSec: 3,
          completed: true,
        },
      ],
    },
  });
  expect(res.status()).toBe(200);
}

test("일무따: 시작 전 안내, 12월에 미리 끝낸 강은 앞섬, 1월 20일엔 안 끝낸 강이 지연이고 요약은 늦음", async ({
  page,
}) => {
  await login(page, "/ilmuta");
  const summary = page.getByRole("region", { name: "기대 일정" });

  // 끝낸 강이 없는 시작 전: 1월 1일 시작과 날짜만
  await page.goto(at("/ilmuta", "2026-12-10T09:00"));
  await expect(summary).toContainText("1월 1일 시작");
  await expect(page.locator("#lesson-1")).toContainText("1/1 (금)");
  await expect(page.locator("#lesson-3")).toContainText("1/5 (화)");
  await expect(page.locator("#lesson-1 [data-pace]")).toHaveAttribute(
    "data-pace",
    "upcoming",
  );

  await finishLesson5Early(page);

  // 시작 전에 끝낸 강이 있으면 그만큼 앞섬. 시작 전에는 지연이 생기지 않는다
  await page.goto(at("/ilmuta", "2026-12-21T09:00"));
  await expect(summary).toContainText("일정보다 1강 앞섬");
  await expect(page.locator("#lesson-1")).not.toContainText("지연");

  // 1월 20일: 어제까지 몫 12강(0~11강) 가운데 하나도 안 끝냄, 5강만 끝냄 → 11강 늦음
  await page.goto(at("/ilmuta", "2027-01-20T09:00"));
  await expect(summary).toContainText("일정보다 11강 늦음");
  await expect(summary).toContainText("오늘 할 강 12강");
  await expect(summary).toContainText("1월 범위 0~18강 · 남은 18강");
  await expect(page.locator("#lesson-1")).toContainText("지연 19일");
  await expect(page.locator("#lesson-3")).toContainText("지연 15일");

  // 강 화면 머리에도 그 강의 기대 날짜와 상태
  await page.goto(at("/ilmuta/3", "2027-01-20T09:00"));
  const mark = page.locator("main header [data-pace]");
  await expect(mark).toContainText("기대 날짜 1/5 (화)");
  await expect(mark).toContainText("지연 15일");
  await page.goto(at("/ilmuta/2", "2027-01-02T09:00"));
  await expect(mark).toContainText("기대 날짜 1/3 (일)");
  await expect(mark).toHaveAttribute("data-pace", "upcoming");

  // 첫 화면 진도 칸: 가나(레슨 기록 없음, 1/1~1/19 몫이 밀림)·일무따 한 줄씩
  await page.goto(at("/", "2027-01-20T09:00"));
  const lines = page.getByRole("list", { name: "기대 일정" });
  await expect(lines).toContainText("일무따");
  await expect(lines).toContainText("일정보다 11강 늦음");
  await expect(lines).toContainText("가나 레슨");
  await expect(lines).toContainText(
    `일정보다 ${Math.min(LESSONS.length, 19)}개 늦음`,
  );
});

test("첫 화면: 시작 전이라도 미리 끝낸 강이 있으면 D-day 아래에 앞섬을 보인다", async ({
  page,
}) => {
  await login(page);
  await finishLesson5Early(page);
  await page.goto(at("/", "2026-12-21T09:00"));
  await expect(page.getByText("2027년 1월 1일에 시작합니다")).toBeVisible();
  await expect(page.getByRole("list", { name: "기대 일정" })).toContainText(
    "일정보다 1강 앞섬",
  );
});

/** 방문자 브라우저에 가나 레슨 완료 기록을 넣는다(가나 진도는 그 브라우저에만 있다) */
async function seedKanaLessons(page: Page, lessons: Record<string, number>) {
  await page.addInitScript((done) => {
    localStorage.setItem(
      "kana-state",
      JSON.stringify({
        version: 1,
        state: {
          version: 1,
          updatedAt: Math.max(...Object.values(done)),
          cards: {},
          lessons: done,
          bests: {},
          days: [],
          writes: {},
        },
      }),
    );
  }, lessons);
}

test("가나: 시작 전에 끝낸 첫 레슨은 빠름·앞섬, 1월 10일엔 안 한 레슨이 지연이고 요약은 늦음(방문자 자기 기록)", async ({
  page,
}) => {
  // 레슨 id는 목록에서 읽는다(레슨을 다시 짜도 n번째 레슨이 1월 n일)
  const [first, second] = LESSONS;
  const tenth = LESSONS[9];
  await seedKanaLessons(page, { [first.id]: kst("2026-12-28T20:00") });
  const summary = page.getByRole("region", { name: "레슨 기대 일정" });
  // 위쪽 "오늘 할 것" 카드도 같은 레슨으로 가므로 레슨 목록 안에서 찾는다
  const lesson = (id: string) =>
    page.locator(`ol a[href="/kana/lesson/${id}"]`);

  await page.clock.setFixedTime(kst("2026-12-29T09:00"));
  await page.goto("/kana");
  await expect(summary).toContainText("일정보다 1개 앞섬");
  await expect(lesson(first.id)).toContainText("빠름 4일");
  await expect(lesson(second.id)).toContainText("1/2 (토)");

  // 1월 10일: 어제까지 몫 9개(1/1~1/9) 가운데 첫 레슨만 끝냄
  await page.clock.setFixedTime(kst("2027-01-10T09:00"));
  await page.reload();
  await expect(summary).toContainText("일정보다 8개 늦음");
  await expect(lesson(second.id)).toContainText("지연 8일");
  await expect(lesson(tenth.id)).toContainText("오늘");
});
