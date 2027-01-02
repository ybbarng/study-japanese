// 강 화면 확인: 강의가 실제로 재생되어 위치가 늘어나는지, "지금 하는 말" 칸이 재생 위치를 따라가는지,
// 낱말에 그림이 얼마나 붙는지. 일무따 강·일문따 과 둘 다 같은 판정을 한다.
// 지도: .claude/skills/verify-app/maps/lecture.md, maps/lecture-ilmunta.md, maps/pictures.md

import type { Locator, Page } from "@playwright/test";
import { drawCoverage, type PictureStatus } from "@/lib/pictures/no-draw";
import type { Evidence } from "../evidence";
import {
  advanced,
  cueCandidates,
  followPair,
  isFirstLecture,
  itemOfSrc,
  type LectureBook,
  lectureItem,
  matchedCue,
  type Segment,
  sampleCues,
  shownSegments,
  shownStatus,
} from "../judge";

interface Transcript {
  item: string;
  segments: Segment[];
  cards?: Record<
    string,
    { words: { ja: string; picture?: string; emoji?: string }[] }
  >;
}

export async function login(page: Page, password: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByPlaceholder("암호").fill(password);
  await page.getByRole("button", { name: "들어가기" }).click();
  const target = next.split("?")[0];
  await page.waitForURL((url) => url.pathname === target, { timeout: 20_000 });
}

/**
 * 화면이 쓰는 것과 같은 자막 API를 이 브라우저의 로그인 상태로 받는다.
 * 화면이 보낸 응답을 엿들으면 이미 받아 둔 자막(캐시)일 때 놓쳐서, 직접 받는다. 없으면 null
 */
export async function fetchTranscript(
  page: Page,
  book: string,
  item: string,
): Promise<Transcript | null> {
  const res = await page.request.get(`/api/transcripts/${book}/${item}`);
  if (res.status() !== 200) return null;
  const t = (await res.json()) as Transcript;
  return Array.isArray(t.segments) ? t : null;
}

const audio = (page: Page) =>
  page.evaluate(() => {
    const a = document.querySelector("audio");
    return a
      ? {
          t: a.currentTime,
          paused: a.paused,
          src: decodeURIComponent(a.currentSrc.split("/").pop() ?? ""),
          duration: a.duration,
        }
      : null;
  });

const seek = (page: Page, sec: number) =>
  page.evaluate((s) => {
    const a = document.querySelector("audio");
    if (a) a.currentTime = s;
  }, sec);

/** 칸의 글. 루비(읽는 법) 글은 빼고 읽는다 */
const shownText = (loc: Locator) =>
  loc.evaluate((el) => {
    const c = el.cloneNode(true) as HTMLElement;
    for (const r of c.querySelectorAll("rt, rp")) r.remove();
    return c.textContent ?? "";
  });

async function waitUntil(fn: () => Promise<boolean>, ms: number) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/**
 * 책마다 강의 화면을 열고 강의를 처음부터 트는 길. 일무따는 강 화면 강의 단계의 "강의 듣기",
 * 일문따는 과 화면의 "처음부터 듣기"(새 DB라 들은 강의가 없어 첫 강의부터 차례로)
 */
async function openAndPlay(
  page: Page,
  book: LectureBook,
  lesson: number,
  password: string,
) {
  if (book === "ilmuta") {
    await login(page, password, `/ilmuta/${lesson}?step=lecture`);
    await page
      .getByRole("button", { name: /강의 듣기/ })
      .first()
      .click();
    return;
  }
  await login(page, password, `/ilmunta/${lesson}`);
  await page
    .getByRole("region", { name: "강의와 예문" })
    .getByRole("button", { name: /처음부터 듣기/ })
    .click();
}

export async function lectureFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  book: LectureBook;
  lesson: number;
  password: string;
}) {
  const { page, ev, view, book, lesson, password } = opts;
  const flow = book === "ilmuta" ? "lecture" : "lecture-ilmunta";
  const tag = `${view}-${flow}-${lesson}`;
  await openAndPlay(page, book, lesson, password);

  // 1. 재생이 시작되는가
  const started = await waitUntil(async () => {
    const a = await audio(page);
    return !!a && !a.paused && a.t > 0;
  }, 20_000);
  const a0 = await audio(page);
  ev.check({
    flow,
    view,
    name: "강의 재생 시작",
    ok: started,
    detail: started
      ? `재생 중, 파일 ${a0?.src}, 길이 ${a0?.duration?.toFixed(0)}초`
      : `20초 안에 재생되지 않음(${JSON.stringify(a0)})`,
    shot: await ev.shot(page, `${tag}-1-start`),
  });
  if (!started || !a0) return;

  // 2. 재생 위치가 실제로 늘어나는가(소리가 받아지고 흐른다)
  const waited = 5;
  await new Promise((r) => setTimeout(r, waited * 1000));
  const a1 = await audio(page);
  const moved = !!a1 && advanced(a0.t, a1.t, waited);
  ev.check({
    flow,
    view,
    name: "재생 위치가 늘어남",
    ok: moved,
    detail: `${waited}초 기다리는 동안 ${a0.t.toFixed(1)}초 → ${a1?.t.toFixed(1)}초`,
    shot: await ev.shot(page, `${tag}-2-advancing`),
  });

  // 3. 지금 하는 말 칸이 재생 위치의 자막 줄을 보이는가
  // 재생 중인 파일 이름(L01.mp3 → L01, L01-01.MP3 → L01-01)이 곧 자막 항목이다.
  // 다른 항목으로 대신 판정하지 않는다
  const item = itemOfSrc(a0.src);
  const expected = lectureItem(book, lesson);
  const tr = await fetchTranscript(page, book, item);
  if (!isFirstLecture(book, lesson, item) || !tr || tr.segments.length === 0) {
    ev.check({
      flow,
      view,
      name: "강의 자막 받음",
      ok: false,
      detail: `재생 파일 ${a0.src}(기대 ${expected}), 자막 ${tr ? `${tr.segments.length}줄` : "못 받음"}`,
      shot: await ev.shot(page, `${tag}-3-no-transcript`),
    });
    return;
  }
  ev.log("transcript", { item: tr.item, segments: tr.segments.length });
  // 화면이 보이는 글(소책자 글·고친 글 포함)로 견준다
  const lines = shownSegments(tr as Parameters<typeof shownSegments>[0]);
  const region = page
    .getByRole("region", { name: "지금 하는 말" })
    .locator("visible=true")
    .first();
  const samples = sampleCues(lines, 3);
  if (samples.length === 0)
    ev.check({
      flow,
      view,
      name: "옮겨 볼 자막 줄",
      ok: false,
      detail: `자막 ${lines.length}줄 중 1.5초 넘는 줄이 없다`,
    });
  for (const [i, s] of samples.entries()) {
    await seek(page, s.start + Math.min(1, (s.end - s.start) / 2));
    await new Promise((r) => setTimeout(r, 1200));
    const at = (await audio(page))?.t ?? 0;
    const shown = await shownText(region).catch(() => "");
    const hit = matchedCue(shown, cueCandidates(lines, at));
    ev.log("cue-sample", {
      at,
      expectedStart: s.start,
      shown,
      hitStart: hit?.start ?? null,
    });
    ev.check({
      flow,
      view,
      name: `옮긴 자리의 자막 줄이 보임(${i + 1}/${samples.length})`,
      ok: !!hit,
      detail: hit
        ? `${at.toFixed(1)}초에 ${hit.start.toFixed(1)}초 시작 줄이 칸에 보임`
        : `${at.toFixed(1)}초에 칸 글이 그 자리 줄과 다름(칸 글 ${shown.length}자, events.jsonl)`,
      shot: await ev.shot(page, `${tag}-3-cue-${i + 1}`),
    });
  }

  // 4. 그냥 흘려 들을 때 다음 줄로 넘어가는가(재생을 따라감)
  const pair = followPair(lines);
  if (pair) {
    const [x, y] = pair;
    await seek(page, Math.max(x.start, x.end - 1.2));
    const reached = await waitUntil(
      async () => ((await audio(page))?.t ?? 0) > y.start + 1,
      12_000,
    );
    await new Promise((r) => setTimeout(r, 300));
    const at = (await audio(page))?.t ?? 0;
    const shown = await shownText(region).catch(() => "");
    const hit = matchedCue(shown, [y]);
    ev.log("cue-follow", { from: x.start, to: y.start, at, shown, reached });
    ev.check({
      flow,
      view,
      name: "흘려 들으면 다음 줄로 넘어감",
      ok: reached && !!hit,
      detail: `${x.start.toFixed(1)}초 줄 끝에서 흘려 ${at.toFixed(1)}초에 ${hit ? "다음 줄이 보임" : "다음 줄이 보이지 않음"}`,
      shot: await ev.shot(page, `${tag}-4-follow`),
    });
  } else
    ev.check({
      flow,
      view,
      name: "흘려 들으면 다음 줄로 넘어감",
      ok: true,
      detail: "이어지는 일본어 줄 짝이 없어 건너뜀",
    });

  await page.evaluate(() => document.querySelector("audio")?.pause());
}

/** 낱말 그림 비율: 화면이 받은 자막 카드의 낱말과, 강 화면 "회화에 나온 낱말" 목록 */
export async function picturesFlow(opts: {
  page: Page;
  ev: Evidence;
  view: string;
  lesson: number;
  minRate: number;
}) {
  const { page, ev, view, lesson, minRate } = opts;
  const flow = "pictures";
  type Mark = "picture" | "emoji" | "none";
  type Shown = { ja: string; status: PictureStatus };
  // 그리지 않는 낱말(인사말·문법어·추상어 등, no-draw-words.ts)은 분모에서 뺀다
  const judge = (words: Shown[]) => {
    const c = drawCoverage(words.map((w) => w.status));
    const n = (s: PictureStatus) => words.filter((w) => w.status === s).length;
    const missing = [
      ...new Set(words.filter((w) => w.status === "missing").map((w) => w.ja)),
    ];
    return {
      ok: c.total > 0 && c.rate >= minRate,
      detail: `낱말 ${c.total}개: 그린 그림 ${n("picture")}, 그림 문자 ${n("emoji")}, 그리지 않음 ${c.noDraw}, 빠짐 ${c.missing} → 그릴 대상 ${c.targets}개 중 붙음 ${(c.rate * 100).toFixed(0)}%, 기준 ${(minRate * 100).toFixed(0)}%${missing.length ? ` (빠진 낱말: ${missing.join(" ")})` : ""}`,
    };
  };

  const lecture = await fetchTranscript(
    page,
    "ilmuta",
    lectureItem("ilmuta", lesson),
  );
  const cardWords = Object.values(lecture?.cards ?? {}).flatMap((card) =>
    card.words.map(
      (w): Shown => ({
        ja: w.ja,
        status: shownStatus(
          w.ja,
          w.picture ? "picture" : w.emoji ? "emoji" : "none",
        ),
      }),
    ),
  );
  ev.check({
    flow,
    view,
    name: `강의 자막 카드 낱말의 그림(${lesson}강)`,
    ...judge(cardWords),
  });

  await page.goto(`/ilmuta/${lesson}?step=conversation`);
  // 제목을 품은 가장 가까운 구역(바깥 단계 구역까지 잡지 않게)
  const section = page
    .getByRole("heading", { name: "회화에 나온 낱말" })
    .locator("xpath=ancestor::section[1]");
  if ((await section.count()) === 0) {
    ev.check({
      flow,
      view,
      name: "회화 낱말 목록",
      ok: false,
      detail: '"회화에 나온 낱말" 구역이 없다',
      shot: await ev.shot(page, `${view}-pictures-${lesson}-missing`),
    });
    return;
  }
  await section.scrollIntoViewIfNeeded();
  // 그림 표는 따로 받아 오므로 그림이 나타날 때까지 잠깐 기다린다
  await page.waitForLoadState("networkidle").catch(() => {});
  const marks = await section.locator("li").evaluateAll((lis) =>
    lis.map((li) => ({
      ja: li.getAttribute("data-word") ?? "",
      mark: li.querySelector('img[src*="/pictures/words/"]')
        ? "picture"
        : li.querySelector("span[aria-hidden]")
          ? "emoji"
          : "none",
    })),
  );
  const domWords = marks.map(
    (m): Shown => ({ ja: m.ja, status: shownStatus(m.ja, m.mark as Mark) }),
  );
  const file = `${view}-pictures-${lesson}-conversation-words.png`;
  await section.screenshot({ path: ev.file(file) });
  ev.check({
    flow,
    view,
    name: `회화에 나온 낱말 화면의 그림(${lesson}강)`,
    ...judge(domWords),
    shot: file,
  });
}
