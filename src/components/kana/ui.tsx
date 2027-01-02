"use client";

import { clsx } from "clsx";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { twMerge } from "tailwind-merge";
import { StickyPanel } from "@/components/shell/sticky-panel";
import { WORD_VOICE_NOTE, type WordVoice } from "@/lib/kana/voice";
import { PLAYER_BAR_SPACE } from "@/lib/player/bar-space";
import { usePlayer } from "@/lib/player/store";
import { canPlay, playSound, playWord, wordVoice } from "./audio";

export function cn(...args: Parameters<typeof clsx>) {
  return twMerge(clsx(...args));
}

/**
 * 가나 화면 한 장: 위에 돌아가기·제목, 가운데 내용, 아래 엄지 버튼 자리.
 * `aside`를 주면 PC(lg)에서 넓게 펴고 오른쪽에 곁칸을 둔다(폰에서는 그리지 않는다).
 *
 * 재생 막대(폰 MiniBar·PC DockBar)가 떠 있으면 화면 높이를 막대만큼 줄여, 맨 아래 단추가 막대 뒤에
 * 숨지 않게 한다. 그 높이를 `--bar`로 내려 주어 쓰기 칸처럼 화면 높이로 크기를 잡는 것도 함께 줄인다.
 * `footer`는 내용 아래에 이어 둔다. 화면 아래에 띄우면(sticky) 내용이 길 때 글·단추를 덮는다.
 */
export function Screen({
  title,
  back = "/kana",
  progress,
  children,
  footer,
  aside,
  asideLabel,
}: {
  title?: string;
  back?: string;
  progress?: number;
  children: ReactNode;
  footer?: ReactNode;
  aside?: ReactNode;
  asideLabel?: string;
}) {
  const barVisible = usePlayer((s) => s.queue.length > 0);
  const body = (
    <>
      <main className="flex flex-1 flex-col px-5 pb-4">{children}</main>
      {footer && (
        <footer
          className={cn(
            "px-5 pt-2",
            barVisible
              ? "pb-3"
              : "pb-[max(env(safe-area-inset-bottom),1.25rem)]",
          )}
        >
          {footer}
        </footer>
      )}
    </>
  );
  return (
    <div
      className={cn(
        "mx-auto flex min-h-[calc(100dvh-var(--bar))] max-w-md flex-col lg:max-w-3xl lg:pt-6",
        aside && "lg:max-w-6xl lg:px-5",
      )}
      style={
        { "--bar": barVisible ? PLAYER_BAR_SPACE : "0px" } as CSSProperties
      }
    >
      <header className="flex items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),1rem)]">
        <Link
          href={back}
          aria-label="돌아가기"
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-xl text-ink-soft active:bg-bg-raised"
        >
          ←
        </Link>
        {progress !== undefined ? (
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-raised">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        ) : (
          <h1 className="flex-1 truncate text-sm text-ink-soft">{title}</h1>
        )}
      </header>
      {aside ? (
        <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-1 flex-col">{body}</div>
          <aside
            aria-label={asideLabel}
            // 곁칸 높이는 StickyPanel이 막대 위에 맞춘다. 여기 아래 여백을 크게 두면 화면이 그만큼 길어져
            // 왼쪽 맨 아래 글이 막대 뒤로 밀린다
            className="hidden pt-3 pr-5 lg:block"
          >
            {/* 곁칸이 화면(재생 막대가 뜨면 막대 위)보다 길면 곁칸 안에서만 내린다 */}
            <StickyPanel className="overflow-y-auto overscroll-contain">
              {aside}
            </StickyPanel>
          </aside>
        </div>
      ) : (
        body
      )}
    </div>
  );
}

export function PrimaryButton({
  children,
  className,
  ...props
}: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={cn(
        "h-14 w-full rounded-2xl bg-accent text-lg font-bold text-white transition active:scale-[0.98] disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "h-14 w-full rounded-2xl bg-bg-raised text-lg font-medium text-ink transition active:scale-[0.98] disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** 글자·낱말 소리 버튼. 소리 파일이 없으면 흐려지고 `onUnavailable`을 부른다. */
export function SoundButton({
  soundId,
  word,
  autoPlay = false,
  size = "md",
  onUnavailable,
}: {
  soundId?: string;
  word?: string;
  autoPlay?: boolean;
  size?: "md" | "lg";
  onUnavailable?: () => void;
}) {
  const [state, setState] = useState<"idle" | "playing" | "none">(
    soundId && !canPlay(soundId) ? "none" : "idle",
  );
  const voice = useWordVoice(!soundId && !!word);

  const play = async () => {
    setState("playing");
    const r = soundId
      ? await playSound(soundId)
      : word
        ? await playWord(word)
        : "missing";
    // 다른 소리에 끊긴 것(skipped)은 다시 누르면 되니 그대로 둔다
    setState(r === "missing" ? "none" : "idle");
    if (r === "missing") onUnavailable?.();
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: 글자가 바뀔 때만 자동 재생한다
  useEffect(() => {
    if (soundId && !canPlay(soundId)) {
      setState("none");
      onUnavailable?.();
      return;
    }
    setState("idle");
    if (autoPlay) void play();
  }, [soundId, word]);

  const button = (
    <button
      type="button"
      onClick={play}
      aria-label="소리 듣기"
      className={cn(
        "flex items-center justify-center rounded-full bg-bg-raised text-ink transition active:scale-95",
        size === "lg" ? "h-24 w-24 text-4xl" : "h-12 w-12 text-xl",
        state === "playing" && "bg-accent-soft text-accent",
        state === "none" && "opacity-40",
      )}
    >
      {state === "none" ? "🔇" : "🔊"}
    </button>
  );
  if (!word) return button;
  // 낱말 소리는 어떻게 낸 소리인지 곁에 적는다(글자 소리를 이은 것이면 실제 높낮이와 다르다)
  return (
    <span className="inline-flex flex-col items-center gap-1">
      {button}
      <span className="max-w-[14rem] text-center text-xs text-ink-faint">
        {WORD_VOICE_NOTE[voice]}
      </span>
    </span>
  );
}

/** 낱말 소리를 지금 기기에서 어떻게 내는지. 음성 목록은 늦게 차서 바뀔 때 다시 본다 */
export function useWordVoice(enabled: boolean): WordVoice {
  const [voice, setVoice] = useState<WordVoice>("joined");
  useEffect(() => {
    if (!enabled) return;
    const update = () => setVoice(wordVoice());
    update();
    if (typeof speechSynthesis === "undefined") return;
    speechSynthesis.addEventListener("voiceschanged", update);
    return () => speechSynthesis.removeEventListener("voiceschanged", update);
  }, [enabled]);
  return voice;
}

/** PC에서 보기 왼쪽 위에 붙이는 키 표시(1~4 키나 글자 키로 고른다). 폰에서는 감춘다 */
export function ChoiceKey({ n, label }: { n?: number; label?: string }) {
  return (
    <kbd
      aria-hidden
      className="absolute top-2 left-2 hidden rounded-md border border-line px-1.5 font-mono text-xs text-ink-faint lg:block"
    >
      {label ?? n}
    </kbd>
  );
}

/** 큰 일본어 글자 */
/** 크게 보이는 낱말의 글자 크기. 여섯 글자부터는 줄여야 좁은 폰에서도 한 줄에 들어간다 */
export function wordTextSize(kana: string): string {
  return [...kana].length > 5 ? "text-5xl" : "text-6xl";
}

export function Glyph({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      lang="ja"
      className={cn("font-ja-serif font-bold leading-none", className)}
    >
      {children}
    </span>
  );
}
