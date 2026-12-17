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
  // 칸이 먼저 보이고 획 데이터는 따로 받아 붙는다. 바로 읽으면 0획으로 읽혔다(2026-12-01)
  await page
    .locator("svg[data-stroke-guide] path[data-stroke]")
    .first()
    .waitFor({ state: "attached", timeout: 20_000 })
    .catch(() => {});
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

  // 혼자 쓰기에서 획마다 본보기의 시작점과 끝점만 직선으로 이은 엉터리 글자.
  // 획마다 안내를 모으고, 좋아요가 아니면 멈춘다
  const writeStraightened = async () => {
    const lines: string[] = [];
    for (const st of await guideStrokes(page)) {
      const [a, b] = [st[0], st[st.length - 1]];
      await drawStroke(
        page,
        pad,
        Array.from({ length: 14 }, (_, i) => [
          a[0] + ((b[0] - a[0]) * i) / 13,
          a[1] + ((b[1] - a[1]) * i) / 13,
        ]),
      );
      lines.push(await read());
      if (!lines[lines.length - 1].startsWith("좋아요")) break;
    }
    return lines;
  };

  // あ의 고리 획(3번째)처럼 굽은 획에서 모양이 다르다고 막혀야 한다(2026-12-01 학습자 점검 6차에서
  // 12글자 모두 통과하던 결함)
  await clear();
  await stage(3);
  const lines = await writeStraightened();
  const last = lines[lines.length - 1] ?? "";
  ev.check({
    flow,
    view,
    name: "직선으로 뭉갠 글자는 혼자 쓰기에서 통과하지 않음",
    ok: !last.startsWith("다 썼어요") && /자리나 모양이 달라/.test(last),
    detail: `${lines.length}획째 안내: ${last}`,
    shot: await ev.shot(page, `${tag}-4-straightened`),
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
    shot: await ev.shot(page, `${tag}-5-pass`),
  });

  // き: 앞 두 가로획은 거의 곧아 직선으로 그어도 맞고, 살짝 굽은 3번째 획(모양 거리로는 직선과
  // 가릴 수 없던 획)을 직선으로 그으면 막혀야 한다(2026-12-01 휨 규칙)
  await page
    .getByRole("button", { name: "か행" })
    .locator("visible=true")
    .first()
    .click();
  const ki = page
    .getByRole("button", { name: /^き \(/ })
    .locator("visible=true")
    .first();
  await ki.click();
  await ki.and(page.locator('[aria-pressed="true"]')).waitFor();
  await page.getByLabel("き 써 보기 칸").waitFor({ state: "visible" });
  await page.waitForTimeout(400);
  await stage(3);
  const kiLines = await writeStraightened();
  const kiLast = kiLines[kiLines.length - 1] ?? "";
  ev.check({
    flow,
    view,
    name: "き의 살짝 굽은 획을 직선으로 그으면 막힘",
    ok:
      kiLines.length === 3 &&
      kiLines.slice(0, 2).every((l) => l.startsWith("좋아요")) &&
      /3번째 획의 자리나 모양이 달라/.test(kiLast),
    detail: `${kiLines.length}획째 안내: ${kiLast}`,
    shot: await ev.shot(page, `${tag}-6-ki-straightened`),
  });

  await clear();
  await traceGuide(page, pad);
  const kiRight = await read();
  ev.check({
    flow,
    view,
    name: "き를 획순대로 쓰면 통과",
    ok: kiRight.startsWith("다 썼어요! 획순·방향 모두 맞았어요"),
    detail: `안내: ${kiRight}`,
    shot: await ev.shot(page, `${tag}-7-ki-pass`),
  });

  // 본보기가 안 보이면 작게·한쪽에 쓰기 쉽다. 크기와 자리는 틀린 것으로 치지 않는다(2026-12-17 사용자가 고름)
  const small = (await guideStrokes(page)).map((st) =>
    st.map(([x, y]): [number, number] => [0.08 + x * 0.5, 0.08 + y * 0.5]),
  );
  await clear();
  for (const st of small) await drawStroke(page, pad, st);
  const kiSmall = await read();
  ev.check({
    flow,
    view,
    name: "작게 치우쳐 쓴 き도 통과",
    ok: kiSmall.startsWith("다 썼어요! 획순·방향 모두 맞았어요"),
    detail: `안내: ${kiSmall}`,
    shot: await ev.shot(page, `${tag}-8-ki-small`),
  });

  await clear();
  await drawStroke(page, pad, small[1]);
  await drawStroke(page, pad, small[0]);
  const kiSwapped = await read();
  ev.check({
    flow,
    view,
    name: "작게 쓰면서 획순을 바꾸면 막힘",
    ok: /그건 1번째 획이에요/.test(kiSwapped),
    detail: `안내: ${kiSwapped}`,
    shot: await ev.shot(page, `${tag}-9-ki-small-swapped`),
  });
}
