"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import { buildGrids } from "@/lib/appendix/grid";
import type { AppendixItem, AppendixLine } from "@/lib/appendix/schema";
import { cn } from "@/lib/cn";
import type { Track } from "@/lib/player/queue";
import { usePlayer } from "@/lib/player/store";
import { clock as formatTime } from "@/lib/player/time";
import { AppendixGrid } from "./appendix-grid";
import { useAppendixPlayback } from "./use-appendix-playback";

export interface BackToLecture {
  label: string;
  href: string;
  tracks: Track[];
  fromSec: number;
}

interface Props {
  item: AppendixItem;
  track: Track;
  /** 강의에서 넘어왔으면 그 강의 그 자리로 돌아가는 길 */
  back?: BackToLecture;
}

/** 손으로 화면을 굴린 뒤 이만큼은 지금 줄을 따라 굴리지 않는다 */
const HOLD_MS = 4000;

/**
 * 부록 오디오 하나의 화면. 소리를 따라 지금 줄(일본어·읽는 법·뜻)이 크게 뜨고, 줄이나 표 칸을 누르면
 * 그 자리부터 듣는다. 폰은 지금 줄 칸이 위에 붙고, PC는 오른쪽 칸에 붙어 왼쪽을 표·목록으로 넓게 쓴다.
 */
export function AppendixView({ item, track, back }: Props) {
  const { at, playing, toggle, playLine } = useAppendixPlayback(
    track,
    item.lines,
  );
  const grids = useMemo(() => buildGrids(item.lines), [item.lines]);
  const listRef = useRef<HTMLOListElement>(null);
  const heldUntil = useRef(0);

  useEffect(() => {
    const hold = () => {
      heldUntil.current = Date.now() + HOLD_MS;
    };
    window.addEventListener("wheel", hold, { passive: true });
    window.addEventListener("touchmove", hold, { passive: true });
    return () => {
      window.removeEventListener("wheel", hold);
      window.removeEventListener("touchmove", hold);
    };
  }, []);

  // 지금 줄이 화면 밖이면 목록을 그 줄로 굴린다(손으로 굴리는 중이면 기다린다)
  useEffect(() => {
    if (at < 0 || Date.now() < heldUntil.current) return;
    const el = listRef.current?.querySelector<HTMLElement>(
      `[data-line="${at}"]`,
    );
    if (!el) return;
    const box = el.getBoundingClientRect();
    if (
      box.top < window.innerHeight * 0.3 ||
      box.bottom > window.innerHeight * 0.85
    )
      el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [at]);

  const play = (i: number) => {
    heldUntil.current = 0;
    playLine(i);
  };
  const current = at >= 0 ? item.lines[at] : null;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_28rem]">
      <div className="sticky top-0 z-10 -mx-5 bg-bg/95 px-5 pt-2 pb-3 backdrop-blur lg:top-8 lg:col-start-2 lg:row-start-1 lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        {back ? (
          <BackCard back={back} className="mb-3 hidden lg:block" />
        ) : null}
        <button
          type="button"
          onClick={toggle}
          aria-pressed={playing}
          className={cn(
            "flex w-full items-center gap-3 rounded-2xl p-3 text-left active:opacity-80 lg:p-4",
            playing
              ? "bg-bg-raised ring-1 ring-accent"
              : "bg-accent text-white",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg",
              playing ? "bg-accent text-white" : "bg-white/20",
            )}
          >
            {playing ? "❚❚" : "▶"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">
              {playing ? "듣는 중 · 누르면 멈춤" : "부록 오디오 듣기"}
            </span>
            <span
              className={cn(
                "block text-xs",
                playing ? "text-ink-faint" : "opacity-80",
              )}
            >
              {formatTime(item.durationSec)} · 줄이나 표 칸을 누르면 그 자리부터
            </span>
          </span>
        </button>
        <NowLine line={current} onReplay={() => at >= 0 && play(at)} />
      </div>

      <div className="mt-4 flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1 lg:mt-0">
        {back ? <BackCard back={back} className="lg:hidden" /> : null}
        {grids.length > 0 ? (
          <div className="flex flex-col gap-5">
            {grids.map((g) => (
              <AppendixGrid key={g.table} grid={g} at={at} onPlay={play} />
            ))}
          </div>
        ) : null}

        <section aria-label="부록 줄 목록">
          <h3 className="mb-2 text-sm text-ink-faint">
            들리는 차례 · 줄을 누르면 그 말부터
          </h3>
          <ol
            ref={listRef}
            className="flex flex-col gap-1 lg:grid lg:grid-cols-2 lg:gap-2"
          >
            {item.lines.map((line, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: 같은 글이 두 번 나올 수 있어 차례를 열쇠로 쓴다
                key={i}
                data-line={i}
                className={cn(line.heading && "lg:col-span-2")}
              >
                <LineButton
                  line={line}
                  current={i === at}
                  onPlay={() => play(i)}
                />
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}

function LineButton({
  line,
  current,
  onPlay,
}: {
  line: AppendixLine;
  current: boolean;
  onPlay: () => void;
}) {
  if (line.heading)
    return (
      <button
        type="button"
        onClick={onPlay}
        aria-current={current ? "true" : undefined}
        className={cn(
          "mt-3 block w-full rounded-xl px-3 py-1.5 text-left text-sm font-medium",
          current
            ? "bg-accent-soft text-ink"
            : "text-ink-soft hover:bg-bg-raised",
        )}
      >
        {line.ja}
      </button>
    );
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-current={current ? "true" : undefined}
      className={cn(
        "flex h-full w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left transition-colors",
        current ? "bg-accent-soft" : "bg-bg-raised/60 hover:bg-bg-raised",
      )}
    >
      <span className="min-w-0 flex-1">
        <span lang="ja" className="block font-ja-serif text-xl leading-snug">
          {line.ja}
        </span>
        {line.reading ? (
          <span lang="ja" className="block text-sm text-ink-soft">
            {line.reading}
          </span>
        ) : null}
      </span>
      {line.ko ? (
        <span className="max-w-[45%] shrink-0 text-right text-sm text-ink-soft">
          {line.ko}
        </span>
      ) : null}
    </button>
  );
}

/** 지금 들리는 줄을 크게. 아직 틀지 않았으면 안내 */
function NowLine({
  line,
  onReplay,
}: {
  line: AppendixLine | null;
  onReplay: () => void;
}) {
  return (
    <section
      aria-label="지금 줄"
      aria-live="polite"
      className="mt-3 rounded-2xl bg-bg-sunken p-4 lg:mt-4 lg:min-h-[14rem] lg:p-6"
    >
      {line ? (
        <button
          type="button"
          onClick={onReplay}
          title="이 줄 다시 듣기"
          className="block w-full text-left active:opacity-60"
        >
          {line.heading ? (
            <p className="text-lg font-medium">{line.ja}</p>
          ) : (
            <>
              <p
                lang="ja"
                className="font-ja-serif text-3xl leading-tight lg:text-5xl"
              >
                {line.ja}
              </p>
              {line.reading ? (
                <p
                  lang="ja"
                  className="mt-1 text-base text-ink-soft lg:mt-2 lg:text-xl"
                >
                  {line.reading}
                </p>
              ) : null}
              {line.ko ? (
                <p className="mt-1 text-sm lg:mt-3 lg:text-lg">{line.ko}</p>
              ) : null}
            </>
          )}
          <p className="mt-2 hidden text-xs text-ink-faint lg:block">
            누르면 이 줄을 다시 듣습니다
          </p>
        </button>
      ) : (
        <p className="text-sm text-ink-faint">
          오디오를 틀면 지금 나오는 말이 여기에 크게 뜹니다.
        </p>
      )}
    </section>
  );
}

function BackCard({
  back,
  className,
}: {
  back: BackToLecture;
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        usePlayer.getState().playQueue(back.tracks, 0, back.fromSec);
        router.push(back.href);
      }}
      className={cn(
        "block w-full rounded-2xl border border-accent px-4 py-3 text-left text-sm active:opacity-80",
        className,
      )}
    >
      <span className="font-medium text-accent">← {back.label}</span>
      <span className="block text-xs text-ink-soft">
        {formatTime(back.fromSec)}부터 강의를 이어 듣습니다
      </span>
    </button>
  );
}
