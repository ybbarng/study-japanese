// 확인 스크립트(scripts/verify/run.ts)가 화면에서 읽은 값을 판정하는 순수 함수.
// 브라우저·서버 없이 시험한다(judge.test.ts).

import { type Transcript, transcriptCues } from "@/lib/context/cues";
import { shownText } from "@/lib/context/spoken-part";
import { noDrawKind, type PictureStatus } from "@/lib/pictures/no-draw";

export interface Segment {
  start: number;
  end: number;
  text: string;
  lang: "ja" | "ko";
}

/**
 * 자막 응답을 화면에 보이는 글의 줄로 바꾼다. 화면과 같은 함수(transcriptCues·cueText)를 써서,
 * 받아 적은 글 대신 소책자 글·고친 글(교정 파일)이 뜨는 줄도 화면 글로 견준다.
 * (받아 적은 글로 견주면 교정된 줄에서 화면이 맞는데도 틀렸다고 판정했다)
 */
export function shownSegments(t: Transcript): Segment[] {
  return transcriptCues(t).map((c) => ({
    start: c.start,
    end: c.end,
    lang: c.lang,
    text: shownText(c),
  }));
}

/** 견주기 전에 빈칸·문장부호를 지운다(화면은 줄바꿈·루비 때문에 띄어쓰기가 달라진다) */
export function normalize(text: string): string {
  return text.replace(/[\s　、。，．,.!?！？「」『』（）()…・~〜ー-]/g, "");
}

/**
 * 재생 위치 `t`에서 "지금 하는 말" 칸에 나올 수 있는 줄들.
 * 화면은 지금 줄과, 한국어 설명 중이면 방금 나온 일본어 줄을 붙들어 보인다(lecture-context.tsx stageView).
 * 그래서 시작이 t 이전인 마지막 줄과 그 앞 일본어 줄 하나를 후보로 둔다.
 */
export function cueCandidates(segments: Segment[], t: number): Segment[] {
  const started = segments.filter((s) => s.start <= t);
  if (started.length === 0) return [];
  const current = started[started.length - 1];
  const out = [current];
  const lastJa = [...started].reverse().find((s) => s.lang === "ja");
  if (lastJa && lastJa !== current) out.push(lastJa);
  return out;
}

/** 칸 글에 후보 줄의 앞부분(빈칸·부호 뺀 8자)이 들어 있는지. 들어 있으면 그 줄, 없으면 null */
export function matchedCue(
  shown: string,
  candidates: Segment[],
): Segment | null {
  const s = normalize(shown);
  if (!s) return null;
  for (const c of candidates) {
    const head = normalize(c.text).slice(0, 8);
    if (head && s.includes(head)) return c;
  }
  return null;
}

/**
 * 재생이 다음 줄로 넘어가는지 볼 자리: 바로 이어지는(틈 3초 안) 서로 다른 두 줄.
 * 일본어 줄 짝을 먼저 찾고, 없으면(강의는 한국어 설명이 대부분이다) 언어와 상관없이 다음 줄이
 * 2.5초 넘는 짝을 고른다. 자막 가운데쯤(시작 30%~80%)에서 고른다. 없으면 null
 */
export function followPair(segments: Segment[]): [Segment, Segment] | null {
  const from = Math.floor(segments.length * 0.3);
  const to = Math.min(Math.floor(segments.length * 0.8), segments.length - 1);
  const differ = (a: Segment, b: Segment) =>
    normalize(a.text).slice(0, 8) !== normalize(b.text).slice(0, 8);
  const find = (ok: (a: Segment, b: Segment) => boolean) => {
    for (let i = from; i < to; i++) {
      const a = segments[i];
      const b = segments[i + 1];
      if (b.start - a.end < 3 && differ(a, b) && ok(a, b)) return [a, b];
    }
    return null;
  };
  return (find(
    (a, b) => a.lang === "ja" && b.lang === "ja" && b.end - b.start >= 2,
  ) ?? find((_, b) => b.end - b.start >= 2.5)) as [Segment, Segment] | null;
}

/** 자막 전체에서 고르게 일본어 줄 `n`개(앞·가운데·끝 쪽) */
export function sampleJa(segments: Segment[], n: number): Segment[] {
  const ja = segments.filter((s) => s.lang === "ja" && s.end - s.start >= 1.5);
  if (ja.length <= n) return ja;
  return Array.from(
    { length: n },
    (_, i) => ja[Math.floor(((i + 0.5) * ja.length) / n)],
  );
}

/**
 * 옮겨 볼 자막 줄 `n`개. 일본어 줄(`sampleJa`)을 먼저 쓰고, 일본어 줄이 하나도 없으면
 * (한국어 설명만 있는 강의) 1.5초 넘는 줄을 언어와 상관없이 고르게 고른다
 */
export function sampleCues(segments: Segment[], n: number): Segment[] {
  const ja = sampleJa(segments, n);
  if (ja.length > 0) return ja;
  const any = segments.filter((s) => s.end - s.start >= 1.5);
  if (any.length <= n) return any;
  return Array.from(
    { length: n },
    (_, i) => any[Math.floor(((i + 0.5) * any.length) / n)],
  );
}

/**
 * 화면에서 읽은 낱말 표시를 그릴 대상 기준 상태로 바꾼다. 화면에 그림이 없을 때만
 * 그리지 않는 표(no-draw-words.ts)를 보고, 표에 있으면 분모에서 뺄 "noDraw"로 둔다
 */
export function shownStatus(
  ja: string,
  mark: "picture" | "emoji" | "none",
): PictureStatus {
  if (mark !== "none") return mark;
  return noDrawKind(ja) ? "noDraw" : "missing";
}

export type LectureBook = "ilmuta" | "ilmunta";

/**
 * 강의를 처음부터 틀었을 때 먼저 나올 강의 자막 항목 이름. 일무따는 강마다 강의 하나(`L01`),
 * 일문따는 과마다 강의 여럿이라 첫 강의(`L01-01`)다. 자막 API와 오디오 파일 이름이 같다.
 */
export function lectureItem(book: LectureBook, lesson: number): string {
  const no = String(lesson).padStart(2, "0");
  return book === "ilmuta" ? `L${no}` : `L${no}-01`;
}

/** item이 그 과의 첫 강의인가. 일문따에는 첫 강의를 더 나눈 과가 있다(`L28-01-01`) */
export function isFirstLecture(
  book: LectureBook,
  lesson: number,
  item: string,
): boolean {
  const first = lectureItem(book, lesson);
  return item === first || (book === "ilmunta" && item === `${first}-01`);
}

/** 재생 중인 파일 주소의 끝 이름에서 확장자를 뺀 자막 항목 이름(`L01-01.MP3` → `L01-01`) */
export function itemOfSrc(src: string): string {
  return src.replace(/\.[^.]+$/, "");
}

/** 재생 위치가 실제로 늘어났는지: `waited`초 기다리는 동안 그 절반 넘게 나아갔으면 참 */
export function advanced(t0: number, t1: number, waited: number): boolean {
  return t1 - t0 >= waited * 0.5;
}

export interface AppendixLineLike {
  start: number;
  end: number;
  ja: string;
  heading?: boolean;
}

/**
 * 부록 화면에서 옮겨 볼 줄: 머리 줄이 아니고 1초 넘는 줄 가운데 앞·가운데·끝 쪽 n개(줄 번호).
 * 바로 다음 줄이 있어야 "흘려 들으면 넘어감"도 같은 줄로 볼 수 있다
 */
export function sampleAppendixLines(
  lines: AppendixLineLike[],
  n: number,
): number[] {
  const ok = lines
    .map((l, i) => ({ l, i }))
    .filter(
      ({ l, i }) => !l.heading && l.end - l.start > 1 && i < lines.length - 1,
    )
    .map(({ i }) => i);
  if (ok.length <= n) return ok;
  return Array.from(
    { length: n },
    (_, k) => ok[Math.round((k * (ok.length - 1)) / Math.max(1, n - 1))],
  );
}

/** "지금 줄" 칸 글에 그 줄의 일본어가 있는지(빈칸·문장부호는 무시) */
export function showsLine(shown: string, line: AppendixLineLike): boolean {
  const want = normalize(line.ja);
  return want.length > 0 && normalize(shown).includes(want);
}

/** 재생 위치가 그 줄 시작 무렵(앞 0.5초 ~ 뒤 1.5초)인지: 줄을 눌러 그 자리로 옮겼는지 */
export function nearStart(t: number, line: AppendixLineLike): boolean {
  return t >= line.start - 0.5 && t <= line.start + 1.5;
}
