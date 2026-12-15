// 가나 기억 유지 확인: 25일 과정의 하루 레슨(실제 교재 강의 낱말 읽기 비율), 오늘 할 것 흐름,
// 주간 점검과 주별 그래프, 헷갈리는 짝, 소리 듣고 쓰기, 일무따 강 화면 가나 읽기, 새 화면 받아 두기.
// 지도: .claude/skills/verify-app/maps/kana-retention.md
// 로그인하지 않은 방문자로 쓴다(진도는 칸마다 새 브라우저 저장소에만 남고 서버에 쓰지 않는다).
// 판정 줄에는 교재 낱말을 넣지 않는다(비율·개수·강 번호만).

import type { Browser, BrowserContextOptions, Page } from "@playwright/test";
import { LESSONS } from "@/lib/kana/lessons";
import type { KanaData } from "@/lib/kana/state";
import { readingHangul } from "@/lib/kana/words";
import {
  kanaState,
  kanaThrough,
  runLessonDay,
  seedKana,
} from "../../../e2e/helpers/kana-day";
import { answerQuiz } from "../../../e2e/helpers/kana-lesson";
import { traceGuide } from "../../../e2e/helpers/strokes";
import type { Evidence } from "../evidence";

/** 하루 레슨을 볼 날: 히라가나 기본을 마치는 날(わ행). 그날 듣는 강의 낱말이 절반쯤 읽힌다(pnpm kana:course) */
const DAY_TO_RUN = 10;

export async function kanaRetentionFlow(opts: {
  browser: Browser;
  contextOptions: BrowserContextOptions;
  ev: Evidence;
  view: string;
}) {
  const { browser, contextOptions, ev, view } = opts;
  const flow = "kana-retention";
  const tag = `${view}-kana-retention`;

  /** 기록을 넣은 새 칸에서 한 가지를 본다. 중간에 멈추면 그 판정을 실패로 적는다 */
  const inPage = async (
    name: string,
    seed: KanaData | null,
    fn: (page: Page) => Promise<void>,
  ) => {
    const ctx = await browser.newContext(contextOptions);
    const page = await ctx.newPage();
    try {
      if (seed) await seedKana(page, seed);
      await fn(page);
    } catch (e) {
      ev.check({
        flow,
        view,
        name,
        ok: false,
        detail: `중간에 멈춤: ${String(e).split("\n")[0].slice(0, 200)}`,
        shot: await ev
          .shot(page, `${tag}-error-${name.slice(0, 12)}`)
          .catch(() => undefined),
      });
    } finally {
      await ctx.close();
    }
  };

  // 1. 처음 온 사람: 오늘 할 것은 1일째 레슨, 목록은 25일
  await inPage("처음 오면 1일째 레슨을 권함", null, async (page) => {
    await page.goto("/kana");
    const today = page.locator("[data-today-step]");
    await today.waitFor({ timeout: 20_000 });
    const text = ((await today.textContent()) ?? "").trim();
    const listed = await page.locator('a[href^="/kana/lesson/d"]').count();
    ev.check({
      flow,
      view,
      name: "처음 오면 1일째 레슨을 권함",
      ok: text.includes("1일째 · あ행") && listed >= LESSONS.length,
      detail: `오늘 카드: ${text.slice(0, 60)} · 레슨 목록 링크 ${listed}개(과정 ${LESSONS.length}일)`,
      shot: await ev.shot(page, `${tag}-1-home-fresh`),
    });
  });

  // 2. 하루 레슨(실제 교재): 새 글자 → 섞어 복습 → 게임 → 입력 → 방금 들은 강의 낱말 읽기
  const lesson = LESSONS[DAY_TO_RUN - 1];
  await inPage(
    "하루 레슨을 끝까지 돌고 강의 낱말을 읽음",
    kanaThrough(DAY_TO_RUN - 1),
    async (page) => {
      await page.clock.install();
      await page.goto(`/kana/lesson/${lesson.id}`);
      await page
        .getByText(`소리 먼저 · 일무따 ${lesson.lecture}강`)
        .waitFor({ timeout: 20_000 });
      const intro = await ev.shot(page, `${tag}-2a-lesson-intro`);
      const typeShots: string[] = [];
      const run = await runLessonDay(page, `${DAY_TO_RUN}일째 끝!`, {
        onTypeScreen: async (screen) => {
          // 등장 움직임·단추 전환이 끝난 뒤 찍는다(도중에 찍으면 흐리거나 빈 화면으로 남는다)
          await page.evaluate(() =>
            Promise.all(
              document
                .getAnimations()
                .filter(
                  (a) =>
                    a.effect?.getTiming().iterations !==
                    Number.POSITIVE_INFINITY,
                )
                .map((a) => a.finished.catch(() => undefined)),
            ),
          );
          typeShots.push(
            await ev.shot(
              page,
              `${tag}-2${screen === "rules" ? "c-type-rules" : "d-type-word"}`,
            ),
          );
        },
      });
      const pct = Number(run.lectureText?.match(/\((\d+)%\)/)?.[1] ?? -1);
      ev.check({
        flow,
        view,
        name: "하루 레슨을 끝까지 돌고 강의 낱말을 읽음",
        ok:
          run.seen.join(",") === "game,mix,type,words,write" &&
          pct > 0 &&
          run.firstWordFrom === `일무따 ${lesson.lecture}강`,
        detail: `${DAY_TO_RUN}일째(${lesson.title}), 지난 단계 ${run.seen.join("·")}, 일무따 ${lesson.lecture}강 낱말 ${pct}% 읽힘, 첫 낱말 출처 ${run.firstWordFrom ?? "없음"} (소개 그림 ${intro})`,
        shot: await ev.shot(page, `${tag}-2b-lesson-done`),
      });
      // 입력 단계: わ행 날은 ん=nn·を=wo를 가르치고, 낱말 셋을 로마자로 쳐서 맞힌다.
      // 2주라 새 규칙을 쓰지 않는 낱말은 철자를 숨기고, 새 규칙 낱말(を·ん)은 보인다
      const hintsOk = run.typed.every(
        (t) => t.keysBefore === (t.hint === "always"),
      );
      ev.check({
        flow,
        view,
        name: "입력 단계가 그날 입력 규칙을 가르치고 낱말을 쳐서 맞힘",
        ok:
          run.typeRules.join(",") === "n,wo" &&
          run.typed.length === 3 &&
          run.typed.filter((t) => t.hint === "always").length >= 2 &&
          hintsOk,
        detail: `새 입력 규칙 ${run.typeRules.join("·") || "없음"}, 친 낱말 ${run.typed.length}개, 힌트 ${run.typed.map((t) => `${t.hint}${t.keysBefore ? "(보임)" : "(숨김)"}`).join(" ")} (그림 ${typeShots.join(", ")})`,
        shot: typeShots[0],
      });
    },
  );

  // 3. 과정 뒤 흐름과 주간 점검: 틀린 글자는 상자 0, 주별 그래프
  await inPage(
    "과정 뒤 오늘 할 것이 주간 점검부터 이끌고 그래프가 생김",
    kanaThrough(LESSONS.length),
    async (page) => {
      await page.clock.install();
      await page.goto("/kana");
      await page.locator("[data-today-step]").waitFor({ timeout: 20_000 });
      const steps = await page
        .locator("[data-flow-step]")
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-flow-step")));
      const homeShot = await ev.shot(page, `${tag}-3a-home-flow`);
      await page.locator("[data-today-step]").click();
      await page.getByRole("button", { name: "점검 시작" }).click();
      await answerQuiz(page, true);
      await page.getByRole("button", { name: /^다음/ }).click();
      for (let i = 0; i < 19; i++) {
        await answerQuiz(page);
        await page.clock.runFor(700);
      }
      await page.getByText("19 / 20").waitFor();
      const st = await kanaState(page);
      const missed = st.checks[0]?.missed[0];
      const box = missed ? st.cards[missed]?.box : undefined;
      const chart = await page
        .locator("svg[data-trend-weeks]")
        .locator("visible=true")
        .count();
      ev.check({
        flow,
        view,
        name: "과정 뒤 오늘 할 것이 주간 점검부터 이끌고 그래프가 생김",
        ok:
          steps.join(",") ===
            "check,review,pairs,dictation,drill,words,lecture" &&
          box === 0 &&
          chart === 1,
        detail: `오늘 할 것 ${steps.join("→")}, 일부러 틀린 글자 상자 ${box}, 보이는 주별 그래프 ${chart}개 (홈 그림 ${homeShot})`,
        shot: await ev.shot(page, `${tag}-3b-check-result`),
      });
    },
  );

  // 4. 헷갈리는 짝: 실제로 헷갈린 짝이 먼저, 나란히
  const confused = kanaThrough(LESSONS.length);
  confused.confusions = {
    "kata:n|kata:so": { miss: 3, last: Date.now() - 86_400_000 },
  };
  await inPage("헷갈린 짝을 먼저 나란히 견줌", confused, async (page) => {
    await page.goto("/kana/pairs");
    await page
      .getByText("직접 3번 헷갈렸던 짝이에요")
      .waitFor({ timeout: 20_000 });
    const cards = await page
      .locator("[data-pair-card]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-pair-card")));
    ev.check({
      flow,
      view,
      name: "헷갈린 짝을 먼저 나란히 견줌",
      ok: cards.join(",") === "kata:so,kata:n",
      detail: `나란히 놓인 글자 ${cards.join("·")}`,
      shot: await ev.shot(page, `${tag}-4-pairs`),
    });
  });

  // 5. 소리 듣고 쓰기: 본보기 없이 써서 통과
  await inPage("소리만 듣고 본보기 없이 씀", kanaThrough(2), async (page) => {
    await page.goto("/kana/dictation");
    const pad = page.getByLabel("받아쓰기 칸");
    await pad.waitFor({ timeout: 20_000 });
    await page
      .locator("svg[data-stroke-guide] path[data-stroke]")
      .first()
      .waitFor({ state: "attached", timeout: 20_000 });
    const blank = await ev.shot(page, `${tag}-5a-dictation-blank`);
    await traceGuide(page, pad);
    const ok = await page
      .getByText("혼자 떠올려 썼어요!")
      .waitFor({ timeout: 5_000 })
      .then(
        () => true,
        () => false,
      );
    ev.check({
      flow,
      view,
      name: "소리만 듣고 본보기 없이 씀",
      ok,
      detail: `빈 칸 그림 ${blank}, 통과 문구 ${ok ? "뜸" : "안 뜸"}`,
      shot: await ev.shot(page, `${tag}-5b-dictation-done`),
    });
  });

  // 6. 일무따 강 화면(실제 교재) 단어 단계 끝 가나로 읽기
  const lectureNo = 5;
  await inPage(
    "강 화면 단어 단계에서 가나로 읽기",
    kanaThrough(LESSONS.length),
    async (page) => {
      await page.goto(`/ilmuta/${lectureNo}?step=words`);
      const box = page.getByRole("region", { name: "가나로 읽기" });
      await box.waitFor({ timeout: 20_000 });
      await box.scrollIntoViewIfNeeded();
      await box.getByRole("button", { name: "가나로 읽어 보기" }).click();
      let n = 0;
      for (; n < 12; n++) {
        const kanaEl = box.locator("p[lang=ja]");
        if ((await kanaEl.count()) === 0) break;
        const kana = ((await kanaEl.textContent()) ?? "").trim();
        await box
          .getByRole("button", { name: readingHangul(kana) ?? "", exact: true })
          .click();
        if (n === 0) await ev.shot(page, `${tag}-6a-lecture-read`);
        await box.getByRole("button", { name: /^(다음|끝)$/ }).click();
      }
      const score = ((await box.textContent()) ?? "").match(/(\d+) \/ (\d+)/);
      const st = await kanaState(page);
      ev.check({
        flow,
        view,
        name: "강 화면 단어 단계에서 가나로 읽기",
        ok:
          n > 0 &&
          score?.[1] === String(n) &&
          score?.[2] === String(n) &&
          st.today.done.includes("lecture"),
        detail: `일무따 ${lectureNo}강 낱말 ${n}개를 가나로 읽음, 점수 ${score?.[0] ?? "없음"}, 오늘 할 것 적힘 ${st.today.done.includes("lecture")}`,
        shot: await ev.shot(page, `${tag}-6b-lecture-read-done`),
      });
    },
  );

  // 6-1. 레슨을 입력 단계에서 멈추고 나갔다가 가나 홈에서 이어 끝까지
  await inPage(
    "멈춘 레슨을 멈춘 단계부터 이어 끝냄",
    kanaThrough(DAY_TO_RUN - 1),
    async (page) => {
      await page.clock.install();
      await page.goto(`/kana/lesson/${lesson.id}`);
      const doneText = `${DAY_TO_RUN}일째 끝!`;
      const leave = new Error("여기서 나감");
      const first = await runLessonDay(page, doneText, {
        onTypeScreen: async (screen) => {
          if (screen === "word") throw leave;
        },
      }).catch((e: unknown) => e);
      if (first !== leave) throw first;
      const draft = (await kanaState(page)).drafts[lesson.id];
      await page.goto("/kana");
      const card = page.locator("[data-today-step=lesson]");
      await card.waitFor();
      const cardText = ((await card.textContent()) ?? "").trim();
      await ev.shot(page, `${tag}-6-resume-home`);
      await card.click();
      const notice = page.locator("[data-lesson-resumed]");
      await notice.waitFor();
      const step = await notice.getAttribute("data-lesson-resumed");
      const shot = await ev.shot(page, `${tag}-6-resume-lesson`);
      const rest = await runLessonDay(page, doneText);
      const st = await kanaState(page);
      ev.check({
        flow,
        view,
        name: "멈춘 레슨을 멈춘 단계부터 이어 끝냄",
        ok:
          draft?.step === "type" &&
          cardText.includes("하던 곳: 입력") &&
          step === "type" &&
          // 규칙 화면은 이미 봤으므로 건너뛰고 낱말 치기부터(그래서 seen에 type이 없다)
          rest.typed.length === 3 &&
          rest.seen.join() === "words" &&
          st.lessons[lesson.id] > 0 &&
          !st.drafts[lesson.id],
        detail: `멈춘 단계 ${draft?.step} · 이어 연 단계 ${step} · 그 뒤 친 낱말 ${rest.typed.length}개, 지난 단계 ${rest.seen.join("·")} · 끝난 뒤 남은 자리 ${st.drafts[lesson.id] ? "있음" : "없음"}`,
        shot,
      });
    },
  );

  // 7. 새 화면도 받아 두어 끊긴 채 열림
  await inPage("끊겨도 새 가나 화면이 열림", null, async (page) => {
    await page.goto("/kana");
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, {
      timeout: 20_000,
    });
    await page.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("sj-offline") ?? "{}").state?.kana
          ?.savedAt > 0,
      undefined,
      { timeout: 60_000 },
    );
    const ctx = page.context();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.clearBrowserCache");
    await ctx.setOffline(true);
    const urls = [
      "/kana/check",
      "/kana/pairs",
      "/kana/dictation",
      "/kana/drill",
      "/kana/game/words",
      `/kana/lesson/${LESSONS[0].id}`,
      `/kana/lesson/${LESSONS[LESSONS.length - 1].id}`,
    ];
    const bad: string[] = [];
    for (const url of urls) {
      const res = await page.goto(url);
      await page.waitForTimeout(400);
      const fallback = await page.locator("[data-offline-fallback]").count();
      if (res?.status() !== 200 || fallback > 0)
        bad.push(`${url}(${res?.status()})`);
    }
    ev.check({
      flow,
      view,
      name: "끊겨도 새 가나 화면이 열림",
      ok: bad.length === 0,
      detail: `${urls.length}개 중 안 열린 것 ${bad.length ? bad.join(", ") : "없음"}`,
      shot: await ev.shot(page, `${tag}-7-offline-last`),
    });
    await ctx.setOffline(false);
  });
}
