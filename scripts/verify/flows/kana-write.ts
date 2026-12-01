// 가나 써 보기(/kana/write) 확인: 엉뚱한 선은 틀렸다고 하고, 거꾸로 그은 획은 방향을 짚고,
// 본보기 획순대로 쓰면 통과하는지. 지도: .claude/skills/verify-app/maps/kana-write.md
// 로그인하지 않은 방문자로 쓴다(진도는 이 브라우저에만 남고 서버에 쓰지 않는다).

import type { Page } from "@playwright/test";
import {
  drawStroke,
  guideStrokes,
  traceGuide,
} from "../../../e2e/helpers/strokes";
import type { Evidence } from "../evidence";

export async function kanaWriteFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
}) {
  const { page, ev, view } = opts;
  const flow = "kana-write";
  const tag = `${view}-kana-write`;
  await page.goto("/kana/write");
  const pad = page.getByLabel(/써 보기 칸$/);
  await pad.waitFor({ state: "visible", timeout: 20_000 });
  const char =
    (await pad.getAttribute("aria-label"))?.replace(/ 써 보기 칸$/, "") ?? "?";
  const strokes = (await guideStrokes(page)).length;
  const feedback = page
    .locator('p[aria-live="polite"]')
    .locator("visible=true")
    .first();
  // 단계를 바꾸면 쓰기 칸이 새로 그려진다. 단추가 눌린 상태가 되고 칸이 자리 잡은 뒤에 긋는다
  // (바로 그으면 획이 사라진 칸에 그어져 아무 안내도 뜨지 않았다)
  const stage = async (n: number) => {
    const b = page.getByRole("button", { name: new RegExp(`^${n} `) });
    await b.click();
    await b.and(page.locator('[aria-pressed="true"]')).waitFor();
    await page.waitForTimeout(400);
  };
  const clear = () => page.getByRole("button", { name: "지우기" }).click();
  const read = async () => ((await feedback.textContent()) ?? "").trim();

  ev.check({
    flow,
    view,
    name: "써 보기 칸과 본보기",
    ok: strokes > 0,
    detail: `글자 ${char}, 본보기 ${strokes}획`,
    shot: await ev.shot(page, `${tag}-1-open`),
  });
  if (strokes === 0) return;

  // 엉뚱한 선: 칸 아래 가장자리 가로선
  await stage(1);
  await drawStroke(page, pad, [
    [0.08, 0.96],
    [0.5, 0.96],
    [0.92, 0.96],
  ]);
  const wrong = await read();
  ev.check({
    flow,
    view,
    name: "엉뚱한 선은 틀렸다고 함",
    ok: !wrong.startsWith("좋아요") && !wrong.startsWith("다 썼어요"),
    detail: `안내: ${wrong}`,
    shot: await ev.shot(page, `${tag}-2-wrong-line`),
  });

  // 혼자 쓰기에서 첫 획을 거꾸로
  await clear();
  await stage(3);
  const first = (await guideStrokes(page))[0];
  await drawStroke(page, pad, [...first].reverse());
  const reversed = await read();
  ev.check({
    flow,
    view,
    name: "거꾸로 그은 획은 방향을 짚음",
    ok: /1번째 획의 방향이 거꾸로/.test(reversed),
    detail: `안내: ${reversed}`,
    shot: await ev.shot(page, `${tag}-3-reversed`),
  });

  // 혼자 쓰기에서 본보기 획순대로
  await clear();
  await traceGuide(page, pad);
  const right = await read();
  ev.check({
    flow,
    view,
    name: "획순대로 쓰면 통과",
    ok: right.startsWith("다 썼어요! 획순·방향 모두 맞았어요"),
    detail: `안내: ${right}`,
    shot: await ev.shot(page, `${tag}-4-pass`),
  });
}
