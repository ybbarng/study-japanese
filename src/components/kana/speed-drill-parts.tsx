"use client";

import { useEffect, useState } from "react";
import { type CardId, cardChar, getSound, parseCardId } from "@/lib/kana/data";
import type { Speed } from "@/lib/kana/drill";
import { canPlay, playSound, playWord } from "./audio";
import s from "./kana.module.css";
import { cn, Glyph } from "./ui";

/** 한 문제에서 부품이 판에 알리는 것: 첫 시도의 맞음과 걸린 시간 */
export interface ItemOutcome {
  correct: boolean;
  ms: number;
  /** 그 글자의 기본 목표 시간 */
  base: number;
  goal: number;
  picked?: CardId;
}

/**
 * 글자 소리를 낸다. 소리 파일이 있으면 그것, 없으면(요음·외래어 조합) 기기 음성으로 글자를 읽는다.
 * 둘 다 못 내면 false(화면이 한글 소리를 글로 보인다).
 */
export async function playCard(id: CardId): Promise<boolean> {
  const { soundId } = parseCardId(id);
  if (canPlay(soundId)) {
    const r = await playSound(soundId);
    return r !== "missing";
  }
  const r = await playWord(cardChar(id));
  return r !== "missing";
}

/** 소리 듣기 단추와, 소리를 못 냈을 때의 한글 소리 */
export function DrillSound({
  id,
  play,
  show,
}: {
  id: CardId;
  /** 바뀔 때마다 소리를 낸다(문제 시작·다시 듣기) */
  play: number;
  /** 정답을 보일 때는 소리를 글로도 */
  show?: boolean;
}) {
  const [silent, setSilent] = useState(false);
  const [again, setAgain] = useState(0);
  const sound = getSound(parseCardId(id).soundId);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 문제가 바뀌거나 다시 듣기를 누를 때만 낸다
  useEffect(() => {
    let live = true;
    void playCard(id).then((ok) => {
      if (live && !ok) setSilent(true);
    });
    return () => {
      live = false;
    };
  }, [id, play, again]);
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        aria-label="소리 다시 듣기"
        onClick={() => setAgain((n) => n + 1)}
        className={cn(
          "flex h-20 w-20 items-center justify-center rounded-full bg-bg-raised text-3xl transition active:scale-95 lg:h-24 lg:w-24",
          silent && "opacity-60",
        )}
      >
        {silent ? "🔇" : "🔊"}
      </button>
      <p className="min-h-[2rem] text-2xl font-bold" data-drill-heard>
        {silent || show ? sound.ko : ""}
        {show && (
          <span className="pl-2 font-mono text-base text-ink-soft">
            {sound.romaji}
          </span>
        )}
      </p>
    </div>
  );
}

/** 목표 시간이 줄어드는 막대. 목표 안에 맞히면 빛난다 */
export function GoalBar({ goal, run }: { goal: number; run: string }) {
  return (
    <div
      className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-bg-raised"
      aria-hidden
    >
      <div
        key={run}
        className={cn("h-full rounded-full bg-accent", s.drain)}
        style={{ animationDuration: `${goal}ms` }}
      />
    </div>
  );
}

/** 맞힌 뒤 잠깐 보이는 글자와 빠르기 */
export function SpeedFlash({
  id,
  speed,
  ms,
}: {
  id: CardId;
  speed: Speed;
  ms: number;
}) {
  return (
    <div
      className={cn("flex flex-col items-center gap-1", s.pop)}
      data-drill-speed={speed}
    >
      <Glyph
        className={cn(
          "rounded-3xl px-4 py-2 text-7xl",
          speed === "fast" ? cn("text-accent", s.glow) : "text-good",
        )}
      >
        {cardChar(id)}
      </Glyph>
      <p className="text-sm text-ink-soft">
        {(ms / 1000).toFixed(1)}초 ·{" "}
        {speed === "fast"
          ? "목표 안! ✨"
          : speed === "ok"
            ? "좋아요"
            : "맞았어요 · 조금 더 빠르게"}
      </p>
    </div>
  );
}

/** 틀렸을 때: 정답 글자를 크게 보이고 한 번 더 쓰게 한다 */
export function Correction({ id, text }: { id: CardId; text: string }) {
  return (
    <div
      className={cn("flex flex-col items-center gap-1", s.enter)}
      data-drill-correction
    >
      <p className="text-sm text-accent">정답은</p>
      <Glyph className="text-7xl text-accent">{cardChar(id)}</Glyph>
      <p className="text-sm text-ink-soft">{text}</p>
    </div>
  );
}
