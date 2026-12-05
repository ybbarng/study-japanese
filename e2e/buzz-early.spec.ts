import { expect, test } from "@playwright/test";
import { login } from "./helpers/auth";

// 일찍 시작: 1분기 60강을 다 끝냈으면 /buzz는 3월이라도 2분기로 보낸다.
// 1~60강을 모두 들은 기록을 넣으므로(강 화면의 들은 표시·바로 틀 강이 바뀐다) 다른 시험이 다 끝난 뒤
// playwright.config.ts의 "-after-all" 프로젝트에서 돈다.

const kst = (iso: string) => Date.parse(`${iso}+09:00`);
const nowQ = (iso: string) => `now=${encodeURIComponent(`${iso}+09:00`)}`;

test("1분기 60강을 3월 5일에 다 끝내면 3월 10일 /buzz는 2분기, 그 전 날짜로 보면 1분기", async ({
  page,
}) => {
  await login(page);
  const res = await page.request.post("/api/listen", {
    data: {
      events: Array.from({ length: 60 }, (_, i) => {
        const item = `L${String(i + 1).padStart(2, "0")}`;
        return {
          clientId: `e2e-buzz-early-${item}-${test.info().project.name}`,
          book: "ilmuta",
          item,
          kind: "lecture",
          startedAt: kst("2027-03-05T10:00"),
          listenedSec: 3,
          completed: true,
        };
      }),
    },
  });
  expect(res.status()).toBe(200);

  await page.goto(`/buzz?${nowQ("2027-03-10T09:00")}`);
  await expect(page).toHaveURL(/\/buzz\/2027-q2\?now=/);
  await page.goto(`/buzz?${nowQ("2027-03-04T09:00")}`);
  await expect(page).toHaveURL(/\/buzz\/2027-q1\?now=/);

  // 1분기 화면: 3월 목표(1~60강)를 마감 전에 달성
  await page.goto(`/buzz/2027-q1?m=3&${nowQ("2027-03-10T09:00")}`);
  await expect(
    page.locator("[data-month-line] [data-goal-status]"),
  ).toHaveAttribute("data-goal-status", "achieved");
  await expect(page.locator("[data-quarter-line]")).toContainText(
    "3/31까지 60강 중 60강",
  );
});
