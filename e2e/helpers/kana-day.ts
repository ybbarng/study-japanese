import { expect, type Page } from "@playwright/test";
import { LESSONS, lessonCards } from "@/lib/kana/lessons";
import { DAY } from "@/lib/kana/srs";
import { emptyKanaData, type KanaData } from "@/lib/kana/state";
import { answerQuiz } from "./kana-lesson";
import { traceGuide } from "./strokes";

/** 레슨을 `upto`날까지 어제 끝내고 그 글자를 익힌(때가 안 된) 상태. 그때 열린 첫 읽기도 끝냈다 */
export function kanaThrough(upto: number, now = Date.now()): KanaData {
  const done = LESSONS.slice(0, upto);
  const cards = Object.fromEntries(
    done.flatMap(lessonCards).map((id) => [
      id,
      {
        box: 4,
        due: now + 5 * DAY,
        lapses: 0,
        reps: 4,
        lastSeen: now - 3 * DAY,
        lastCorrect: true,
      },
    ]),
  );
  const lessons: Record<string, number> = Object.fromEntries(
    done.map((l) => [l.id, now - DAY]),
  );
  if (upto >= 10) lessons["read-h"] = now - DAY;
  if (upto >= 20) lessons["read-k"] = now - DAY;
  return { ...emptyKanaData(now - DAY), cards, lessons };
}

/**
 * 이 브라우저의 가나 기록을 미리 넣는다(zustand persist 꼴). 한 칸(탭)에서 처음 열 때만 넣는다.
 * `version` 1은 옛 18레슨 기록을 들이는 시험용.
 */
export async function seedKana(page: Page, data: KanaData, version = 2) {
  await page.addInitScript(
    ([json, v]) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(
        "kana-state",
        JSON.stringify({ state: JSON.parse(json as string), version: v }),
      );
    },
    [JSON.stringify(data), version] as const,
  );
}

export async function kanaState(page: Page): Promise<KanaData> {
  return page.evaluate(
    () => JSON.parse(localStorage.getItem("kana-state") ?? "{}").state,
  );
}

export interface DayRun {
  /** 지나간 단계: write·mix·game·words */
  seen: string[];
  /** 낱말 읽기 단계 위 안내 글(강의 낱말 비율) */
  lectureText: string | null;
  /** 낱말 읽기 첫 낱말에 붙은 출처(일무따 N강) */
  firstWordFrom: string | null;
}

/**
 * 하루 레슨을 처음부터 끝 화면까지 돈다. 알아보기·섞어 복습은 맞히고, 쓰기는 본보기대로 쓰고,
 * 게임은 첫 보기를 고르고(맞든 틀리든 넘어간다), 낱말은 읽었다고 누른다.
 * 맞힌 뒤 저절로 넘어가는 타이머를 기다리지 않게 `page.clock.install()`을 먼저 불러 둔다.
 */
export async function runLessonDay(
  page: Page,
  doneText: string,
): Promise<DayRun> {
  const main = page.locator("main");
  const seen = new Set<string>();
  let lectureText: string | null = null;
  let firstWordFrom: string | null = null;
  for (let i = 0; i < 500; i++) {
    if (await page.getByText(doneText).isVisible()) break;
    const pad = page.getByLabel(/쓰기 칸$/);
    if (await pad.isVisible()) {
      seen.add("write");
      // 칸이 먼저 보이고 획 데이터는 따로 받아 붙는다(폰에서 비어 있는 본보기를 읽은 일이 있다)
      await page
        .locator("svg[data-stroke-guide] path[data-stroke]")
        .first()
        .waitFor({ state: "attached", timeout: 20_000 });
      await traceGuide(page, pad);
      await page.getByRole("button", { name: "다 썼어요" }).click();
      await page.getByRole("button", { name: "다음 글자" }).click();
      continue;
    }
    if (await main.locator("[data-word-question]").count()) {
      seen.add("game");
      await main.locator("button.h-20").first().click();
      await page.clock.runFor(2_000);
      continue;
    }
    if (await main.getByText("앞에서 배운 글자도 섞어서").count())
      seen.add("mix");
    if (
      await main
        .locator("button.h-24:not([disabled]):not([aria-label])")
        .count()
    ) {
      await answerQuiz(page);
      await page.clock.runFor(700);
      await expect(main.locator("button.h-24.border-good")).toHaveCount(0);
      continue;
    }
    const lecture = main.locator("[data-lecture-readable]");
    if ((await lecture.count()) && lectureText === null) {
      seen.add("words");
      lectureText = (await lecture.textContent())?.trim() ?? "";
      const chip = main.locator("span.rounded-full.bg-accent-soft");
      firstWordFrom = (await chip.count())
        ? ((await chip.first().textContent())?.trim() ?? null)
        : null;
    }
    const reveal = main.getByRole("button", { name: "읽는 법과 뜻 보기" });
    if (await reveal.isVisible()) {
      await reveal.click();
      await main.getByRole("button", { name: "읽었어요", exact: true }).click();
      continue;
    }
    const next = main
      .locator("button:not([disabled])")
      .filter({ hasText: /^(다음|연습)/ });
    if (await next.count()) await next.first().click();
    else await page.clock.runFor(100);
  }
  await expect(page.getByText(doneText)).toBeVisible();
  return { seen: [...seen].sort(), lectureText, firstWordFrom };
}
