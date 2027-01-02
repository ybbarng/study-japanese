"use client";

import { type ReactNode, useMemo } from "react";
import { CueTapLine } from "@/components/word-tap/cue-tap-line";
import { CueWordTaps } from "@/components/word-tap/cue-word-taps";
import { cn } from "@/lib/cn";
import {
  type ContextCue,
  cueText,
  type Transcript,
  transcriptCues,
} from "@/lib/context/cues";
import {
  shownText,
  spokenMeanings,
  spokenPart,
} from "@/lib/context/spoken-part";
import { asidesAt } from "@/lib/ilmuta/lecture-asides";
import { usePlaybackClock, usePositionOf } from "@/lib/player/clock";
import { resolveLoopCue } from "@/lib/player/cue-loop";
import { stageLoops, stageView } from "@/lib/player/follow";
import {
  CueExtras,
  CueHeadline,
  CuePictureStrip,
  type CueSize,
  SpokenText,
  tapSentencesOf,
} from "./cue-card";
import { LectureAsideLink } from "./lecture-aside-link";
import { LoopButton } from "./loop-button";
import { SteadyBox } from "./steady-box";
import { recentSeek, useCueActions } from "./use-cue-actions";

interface Props {
  transcript: Transcript | null;
  /** 이 자막의 오디오(재생기에 올라 있을 때만 따라 움직인다) */
  book: string;
  item: string;
  /** PC 곁칸은 card, PC 가운데 칸처럼 넓은 곳은 stage, 폰 전체 화면 재생기는 full */
  size?: "card" | "stage" | "full";
  /** 맨 위에 붙일 머리(지금 무엇을 듣는지) */
  heading?: ReactNode;
  /** 아직 이 오디오가 재생기에 없을 때 보일 안내 */
  idle?: string;
  /**
   * 폰 위에 붙은 재생기 안처럼 좁은 곳: 붙든 일본어 줄(읽는 법·뜻)과 지금 한국어 말만.
   * 낱말 칩·앞뒤 말·안내 글은 뺀다(교재를 가리지 않게)
   */
  compact?: boolean;
  /**
   * 폰 재생기가 한 줄로 접혔을 때: 붙든 일본어 줄(뜻을 맞췄으면 뜻까지)과 지금 한국어 말을
   * 작은 글로. 읽어 내려가는 동안에도 지금 무슨 말이 나오는지 늘 보이게 한다
   */
  lines?: boolean;
  className?: string;
}

/**
 * 재생 중 지금 위치의 맥락. 일본어 줄은 크게(소책자 문장과 맞췄으면 정확한 글·읽는 법·뜻·낱말)
 * 보이고, 강사가 한국어로 풀이하는 동안에도 다음 일본어 줄이 나올 때까지 남겨 읽을 시간을 준다.
 * 지금 하는 한국어 말과 앞뒤 말은 그 아래에 작게. 자막 파일이 없으면 아무것도 그리지 않는다.
 */
export function LectureContext({
  transcript,
  book,
  item,
  size = "card",
  heading,
  idle = "강의를 틀면 여기에 지금 하는 말이 자막으로 따라 나와요.",
  compact = false,
  lines = false,
  className,
}: Props) {
  const cues = useMemo(
    () => (transcript ? transcriptCues(transcript) : []),
    [transcript],
  );
  const usual = useMemo(() => usualLetters(cues), [cues]);
  const pos = usePositionOf(book, item);
  const loopPause = usePlaybackClock((s) => s.loopPause);
  const actions = useCueActions(book, item, cues);
  if (cues.length === 0) return null;

  const full = size === "full";
  const frame = cn(
    "rounded-2xl",
    compact
      ? "bg-bg-sunken px-3 py-2"
      : full || size === "card"
        ? "bg-bg-sunken p-5"
        : "bg-bg-sunken p-6 xl:p-8",
    className,
  );

  if (pos === null && (compact || lines)) return null;
  if (pos !== null && lines) {
    const v = stageView(cues, pos);
    const held = v.held >= 0 ? cues[v.held] : null;
    const now = v.at >= 0 && v.at !== v.held ? cues[v.at] : null;
    const meaning =
      held?.card?.whole && held.card.sentences.length > 0
        ? spokenMeanings(held).join(" ")
        : null;
    const aside = asidesAt(book, item, pos).length > 0;
    // 세 줄 자리를 늘 비워 두어 자막이 바뀌거나 잠깐 비어도 아래 교재 글이 밀리지 않는다. 더 긴 자막은
    // 줄이지 않고, 자리는 그대로 둔 채 바탕을 깐 칸이 교재 위로 더 내려온다(글자 폭 어림으로 강의 시간의 1~9%).
    // 칸은 재생기 바깥 여백(InlinePlayer top의 px-4 pb-2)과 아래 줄까지 덮어 재생기가 늘어난 것처럼 보인다
    return (
      <section
        aria-live="polite"
        aria-label="지금 하는 말"
        data-lines
        className={cn("text-sm leading-snug", className)}
      >
        <div className={aside ? "min-h-[4.25rem]" : "relative h-[4.25rem]"}>
          <div
            data-lines-text
            className={cn(
              "break-words",
              // 아래에 교재로 가는 길 단추가 있을 때는 덮지 않게 자리를 차지하며 늘어난다
              !aside &&
                "absolute inset-x-[-1rem] top-0 min-h-[calc(100%+0.5rem+1px)] border-b border-line bg-bg px-4 pb-2",
            )}
          >
            {held ? (
              <p data-held-cue>
                <span lang="ja" className="font-ja-serif text-base text-accent">
                  {/* 접혀도 지금 줄의 낱말을 눌러 볼 수 있게(구간 전체를 소책자 문장과 맞춘 줄만: 그때 글이 같다) */}
                  <CueTapLine
                    sentences={meaning ? tapSentencesOf(held) : []}
                    part={spokenPart(held)}
                    fallback={
                      <SpokenText
                        text={cueText(held)}
                        part={spokenPart(held)}
                      />
                    }
                  />
                </span>
                {meaning ? (
                  <span className="ml-2 text-ink-soft">{meaning}</span>
                ) : null}
              </p>
            ) : null}
            {now ? (
              <p data-current-cue className="text-ink-soft">
                {shownText(now)}
              </p>
            ) : null}
          </div>
        </div>
        <LectureAsideLink book={book} item={item} pos={pos} className="mt-1" />
      </section>
    );
  }
  if (pos === null)
    return (
      <section aria-label="지금 하는 말" className={frame}>
        {heading}
        <p className="text-sm text-ink-faint">{idle}</p>
      </section>
    );

  const view = stageView(cues, pos);
  const current = view.at >= 0 ? cues[view.at] : null;
  // 지금 줄이 일본어면 그 줄이 큰 칸의 주인공, 한국어 풀이 중이면 방금 나온 일본어 줄을 붙든다
  const held = view.held >= 0 ? cues[view.held] : null;
  const heldIsCurrent = view.held === view.at;
  const focus = held ?? current;
  const prev =
    view.prev >= 0 && view.prev !== view.held ? cues[view.prev] : null;
  const next = view.next >= 0 ? cues[view.next] : null;
  // 반복 단추는 지금 들리는 줄을 잡는다(L 키와 같은 규칙). 그래서 지금 줄 바로 아래에 둔다:
  // 지금 줄이 일본어면 큰 글 아래, 한국어 설명 중이면 그 설명 줄 아래.
  // 붙든 일본어 줄과 지금 설명이 함께 보이면 단추를 둘로 나누고 무엇을 반복하는지 적는다(stageLoops)
  // 두 줄이 다르면 늘 둘로 나누고, 지금 말 단추는 화면의 지금 줄을 그대로 잡는다(hereCue).
  // 말 없는 틈에 지금 말 반복이 잡을 줄이 붙든 일본어 줄 그 자체면 하나로(같은 구간을 되풀이하는 두 단추는 헷갈린다)
  const loops = stageLoops(
    view,
    resolveLoopCue(cues, pos, { seek: recentSeek() }),
  );
  const hereCue = loops.hereCue >= 0 ? cues[loops.hereCue] : null;
  const heldLoop =
    held && loops.held ? (
      <LoopButton
        label="이 일본어 반복"
        hint=""
        active={actions.isLooping(held)}
        onClick={() => actions.toggle(held)}
      />
    ) : null;
  const pause =
    loopPause && actions.looping ? (
      <span className="animate-pulse text-accent">따라 말해 보세요</span>
    ) : null;
  const loopRow = focus ? (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {compact || full ? heldLoop : null}
      <LoopButton
        label={loops.hereLabel}
        active={
          actions.looping && !(held && loops.held && actions.isLooping(held))
        }
        onClick={
          hereCue ? () => actions.toggleExact(hereCue) : actions.toggleHere
        }
      />
      {pause}
    </div>
  ) : null;

  // 폰: 자막 글(일본어 줄과 지금 말)을 위에 모으고 낱말·그림·단추는 그 아래에 둔다. 글이 길어도 줄이지 않고
  // 줄을 바꾼다. 지금 말은 두 줄 자리를 늘 비워 두어, 두 줄까지는 말이 바뀌어도 아래 단추가 오르내리지 않는다
  if (compact || full)
    return (
      <section aria-live="polite" aria-label="지금 하는 말" className={frame}>
        <SteadyBox>
          {heading}
          {held ? (
            <button
              type="button"
              data-held-cue
              onClick={() => actions.seek(held)}
              title="이 말부터 다시 듣기"
              className="block w-full break-words text-left active:opacity-60"
            >
              <CueHeadline
                cue={held}
                size={full ? fullSize(held, usual) : "list"}
                detail
              />
            </button>
          ) : null}
          <div className={cn(held && "mt-1", full ? "min-h-13" : "min-h-10")}>
            {current && !heldIsCurrent ? (
              <button
                type="button"
                data-current-cue
                onClick={() => actions.seek(current)}
                title="이 말부터 다시 듣기"
                className="block w-full break-words text-left text-sm text-ink-soft"
              >
                {full ? (
                  // 한국어 말로 적힌 줄에도 소책자 문장이 맞은 것이 있어 읽는 법·뜻까지 그린다
                  <CueHeadline cue={current} size="list" detail />
                ) : (
                  shownText(current)
                )}
              </button>
            ) : null}
          </div>
          {full ? (
            <>
              {/* 잠깐만 뜨는 길이라 낱말·그림 아래로 밀리지 않게 자막 글 바로 밑에 */}
              <LectureAsideLink
                book={book}
                item={item}
                pos={pos}
                className="mt-2"
              />
              {held ? <CueExtras cue={held} /> : null}
              {current && !heldIsCurrent ? <CueExtras cue={current} /> : null}
            </>
          ) : null}
          {/* 큰 글은 "다시 듣기" 단추 안이라, 분석 있는 문장은 낱말 단추 줄을 따로 둔다 */}
          {held && !full ? (
            <>
              <CueWordTaps
                sentences={tapSentencesOf(held)}
                part={spokenPart(held)}
              />
              <CuePictureStrip cue={held} />
            </>
          ) : null}
          {loopRow}
          {full ? null : (
            <LectureAsideLink
              book={book}
              item={item}
              pos={pos}
              className="mt-2"
            />
          )}
          {full && prev ? (
            <Dim cue={prev} tag="앞" onSeek={actions.seek} wrap />
          ) : null}
          {full && next ? (
            <Dim cue={next} tag="다음" onSeek={actions.seek} wrap />
          ) : null}
        </SteadyBox>
      </section>
    );

  return (
    <section aria-live="polite" aria-label="지금 하는 말" className={frame}>
      {heading}
      <LectureAsideLink book={book} item={item} pos={pos} className="mb-4" />
      {held ? (
        <div
          data-held-cue
          data-current-cue={heldIsCurrent ? "" : undefined}
          className={cn(!heldIsCurrent && "opacity-90")}
        >
          <p className="mb-1 text-xs text-ink-faint">
            {heldIsCurrent ? "지금 일본어" : "방금 나온 일본어"}
          </p>
          <button
            type="button"
            onClick={() => actions.seek(held)}
            title="이 말부터 다시 듣기"
            className="block w-full text-left active:opacity-60"
          >
            <CueHeadline
              cue={held}
              size={
                size === "stage" || size === "card"
                  ? headlineSize(held, size)
                  : size
              }
              detail
            />
          </button>
          <CueExtras cue={held} />
          {heldLoop ? <div className="mt-3">{heldLoop}</div> : null}
        </div>
      ) : null}

      {held && heldIsCurrent ? loopRow : null}

      <div
        className={cn(
          held && "mt-4 border-t border-line pt-3",
          size === "stage" && "min-h-[7.5rem]",
        )}
      >
        {/* 앞뒤 줄은 "앞"·"다음"을 붙여, 앞 일본어 줄과 다음 한국어 줄이 한 문장과 그 뜻처럼 읽히지 않게 */}
        {prev ? <Dim cue={prev} tag="앞" onSeek={actions.seek} /> : null}
        {current && !heldIsCurrent && held ? (
          <p className="mt-2 text-xs text-ink-faint">지금 말</p>
        ) : null}
        {current && !heldIsCurrent ? (
          <button
            type="button"
            data-current-cue
            onClick={() => actions.seek(current)}
            title="이 말부터 다시 듣기"
            className="block w-full text-left active:opacity-60"
          >
            <CueHeadline
              cue={current}
              size={held ? (size === "stage" ? "card" : "list") : size}
              detail
            />
          </button>
        ) : !current ? (
          <p className="py-1 text-ink-faint">…</p>
        ) : null}
        {current && !heldIsCurrent ? <CueExtras cue={current} /> : null}
        {held && heldIsCurrent ? null : loopRow}
        {next ? <Dim cue={next} tag="다음" onSeek={actions.seek} /> : null}
      </div>
      <p className="mt-3 text-xs text-ink-faint">
        못 알아들었으면 자막을 눌러 그 말부터 다시 들으세요.
      </p>
    </section>
  );
}

/** 붙든 일본어 줄을 [stage, card, list]로 보일 가장 긴 글자 수(뜻까지). 넘으면 한 단계씩 작게 */
const HEADLINE_LIMIT = {
  /** 폰 전체 화면 */
  full: [20, 34, 70],
  /** PC 가운데 칸 */
  stage: [60, 110, Number.POSITIVE_INFINITY],
  /** PC 곁칸. 늘 card로 적다가, 아래 「지금 말」을 화면 밖으로 밀 만큼 긴 줄만 작게 */
  card: [0, 70, Number.POSITIVE_INFINITY],
} as const;

/**
 * 큰 칸의 일본어 줄 크기. 긴 줄은 작게 적어 스크롤 없이 다 보이게 한다.
 * 지금 말의 길이는 보지 않는다: 설명이 바뀔 때마다 붙든 일본어 줄 크기가 바뀌면 안 된다
 */
function headlineSize(
  cue: ContextCue,
  place: keyof typeof HEADLINE_LIMIT,
): CueSize {
  return sizeFor(headlineLetters(cue), place);
}

/**
 * 폰 전체 화면의 크기. 줄마다 따로 정하면 글자가 자꾸 커졌다 작아져 어지럽다. 이 오디오에서 흔한 길이로
 * 한 크기를 정해 두고, 그 크기로 다 안 들어가는 드문 줄만 작게 한다
 */
function fullSize(cue: ContextCue, usual: number): CueSize {
  return sizeFor(Math.max(usual, headlineLetters(cue)), "full");
}

/** 일본어 줄 열에 아홉이 이 길이 안에 든다 */
function usualLetters(cues: ContextCue[]): number {
  const letters = cues
    .filter((c) => c.lang === "ja")
    .map(headlineLetters)
    .sort((a, b) => a - b);
  return letters[Math.floor(letters.length * 0.9)] ?? 0;
}

function headlineLetters(cue: ContextCue): number {
  const meaning = cue.card?.whole ? spokenMeanings(cue).join("") : "";
  return shownText(cue).length + meaning.length;
}

function sizeFor(letters: number, place: keyof typeof HEADLINE_LIMIT): CueSize {
  const [stage, card, list] = HEADLINE_LIMIT[place];
  if (letters <= stage) return "stage";
  if (letters <= card) return "card";
  return letters <= list ? "list" : "small";
}

function Dim({
  cue,
  tag,
  onSeek,
  wrap = false,
}: {
  cue: ContextCue;
  /** 앞 줄인지 다음 줄인지 */
  tag: "앞" | "다음";
  onSeek: (cue: ContextCue) => void;
  /** 줄이지 않고 줄을 바꿔 다 보일지(폰 전체 화면: 자막 전체 목록이 곁에 없다) */
  wrap?: boolean;
}) {
  return (
    <button
      type="button"
      data-dim={tag === "앞" ? "prev" : "next"}
      onClick={() => onSeek(cue)}
      title="이 말부터 다시 듣기"
      className="my-2 flex w-full items-baseline gap-2 text-left text-sm text-ink-faint active:opacity-60"
    >
      <span className="w-8 shrink-0 rounded bg-bg-raised px-1 text-center text-[11px] leading-5">
        {tag}
      </span>
      <span lang={cue.lang} className={cn("min-w-0", !wrap && "truncate")}>
        {shownText(cue)}
      </span>
    </button>
  );
}
