"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useCachedAudio } from "@/components/offline/use-cached-audio";
import { cn } from "@/lib/cn";
import { isAutoScrolling } from "@/lib/player/auto-scroll";
import { usePlaybackClock } from "@/lib/player/clock";
import { type CollapseState, nextCollapse } from "@/lib/player/collapse";
import { usePlayerControls } from "@/lib/player/controls";
import { hasTrack, type Track } from "@/lib/player/queue";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { clock } from "@/lib/player/time";
import { FinishedNotice } from "./finished-notice";
import { PartBar, PartProgress, partUnit } from "./part-progress";

interface Props {
  /** 재생기에 아무것도 없을 때 큰 단추가 할 일(예: 이 강 강의부터 틀기) */
  idle: { label: string; onStart: () => void };
  /** 폰 위쪽(top: 내려 읽으면 한 줄로 접힌다) 또는 PC 곁칸 맨 위(panel) */
  variant: "top" | "panel";
  /** 펼쳤을 때 조작 아래에 붙일 것(폰: 지금 하는 말과 문장 카드) */
  children?: ReactNode;
  /** 한 줄로 접혔을 때도 아래에 붙일 것(폰: 작은 글의 지금 하는 말. 재생 중 자막이 늘 보이게) */
  collapsedChildren?: ReactNode;
  /** 이 강의 파일 전부. 다 들은 뒤 이어 들을 것을 정한다 */
  lessonTracks?: Track[];
  className?: string;
}

/** 이 화면에 재생기가 붙어 있는 동안 아래 막대를 감추게 알린다 */
function useHost() {
  useEffect(() => {
    usePlayerControls.setState((s) => ({ hosts: s.hosts + 1 }));
    return () => usePlayerControls.setState((s) => ({ hosts: s.hosts - 1 }));
  }, []);
}

/** 폰: 아래로 읽어 내려가면 접고, 위로 올리면 편다 */
function useCollapsed(enabled: boolean): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(false);
  const state = useRef<CollapseState>({ collapsed: false, anchorY: 0 });
  // 접고 펼 때 재생기 높이가 바뀌면 브라우저가 스크롤 위치를 보정한다(글 끝에서 접히면 문서가
  // 짧아져 위로 끌어올려진다). 그 움직임을 사람이 굴린 것으로 읽으면 접혔다 펴지기를 되풀이하므로,
  // 바꾼 직후 잠깐은 무시하고 기준만 다시 잡는다. 무시 창은 바꾸기로 정하는 바로 그때 켠다:
  // 그린 뒤(useEffect)에 켜면 느린 기기에서는 보정 스크롤이 먼저 와서 접히자마자 다시 펴진다
  const settleUntil = useRef(0);
  const apply = useCallback((next: CollapseState) => {
    if (next.collapsed !== state.current.collapsed)
      settleUntil.current = Date.now() + 350;
    state.current = next;
    setCollapsed(next.collapsed);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    // 재생기 높이가 바뀔 때 브라우저가 스크롤 위치를 보정하면(scroll anchoring) 굴려 가던
    // 부드러운 스크롤(단계 표·따라가기)이 중간에 끊긴다. 이 화면에서는 보정을 끈다
    const root = document.documentElement;
    const before = root.style.overflowAnchor;
    root.style.overflowAnchor = "none";
    const onScroll = () => {
      const y = window.scrollY;
      if (Date.now() < settleUntil.current) {
        state.current = { ...state.current, anchorY: y };
        return;
      }
      const next = nextCollapse(state.current, y);
      // 소리를 따라 저절로 위로 굴러간 것이면 펴지 않는다(문장이 바뀔 때마다 커졌다 작아졌다 한다).
      // 맨 위까지 올라왔으면 편다(더 올릴 수 없어 접힌 채 남는다)
      if (
        state.current.collapsed &&
        !next.collapsed &&
        y > 0 &&
        isAutoScrolling()
      ) {
        state.current = { ...state.current, anchorY: y };
        return;
      }
      apply(next);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      root.style.overflowAnchor = before;
    };
  }, [enabled, apply]);
  const open = () => {
    settleUntil.current = Date.now() + 350;
    apply({ collapsed: false, anchorY: window.scrollY });
  };
  return [enabled && collapsed, open];
}

/**
 * 강 화면 안에 붙은 재생기. 교재를 읽어 내려가는 동안에도 늘 보이고, 시간·진행 막대는 여기 한 곳에만 있다.
 * 큰 재생·멈춤 단추는 오른쪽(엄지 닿는 쪽). 5초 앞뒤, 이전·다음 트랙, A–B 구간 반복.
 * 한 문장 반복은 children(지금 하는 말)의 단추와 L 키로 건다.
 * 제목을 누르면 화면 전체 재생 화면(대기열·속도 설정)을 연다.
 */
export function InlinePlayer({
  idle,
  variant,
  children,
  collapsedChildren,
  lessonTracks,
  className,
}: Props) {
  useHost();
  const track = usePlayer((s) => currentTrack(s));
  const finished = usePlayer((s) => s.finished) && !!track?.part;
  const index = usePlayer((s) => s.index);
  const queueLength = usePlayer((s) => s.queue.length);
  const setExpanded = usePlayer((s) => s.setExpanded);
  const cueLooping = usePlayer(
    (s) =>
      !!s.cueLoop &&
      s.cueLoop.book === track?.book &&
      s.cueLoop.item === track?.item,
  );
  const ab = usePlayer((s) =>
    s.abLoop && s.abLoop.book === track?.book && s.abLoop.item === track?.item
      ? s.abLoop
      : null,
  );
  const handles = usePlayerControls((s) => s.handles);
  const paused = usePlayerControls((s) => s.paused);
  const gap = usePlayerControls((s) => s.gap);
  const pos = usePlaybackClock((s) => s.pos);
  // 길이를 모르면 0(NaN을 그대로 고르면 React가 서버 값이 매번 달라진다고 본다: NaN !== NaN)
  const duration = usePlaybackClock((s) =>
    Number.isFinite(s.duration) ? s.duration : 0,
  );
  const cached = useCachedAudio(track?.src);
  const [collapsed, open] = useCollapsed(variant === "top");

  const total = gap ?? duration;
  const max = Number.isFinite(total) && total > 0 ? total : 0;
  const playing = !!track && !paused;
  const press = () => (track ? handles?.toggle() : idle.onStart());
  const playLabel = track ? (playing ? "멈춤" : "재생") : idle.label;

  const bigButton = (
    <button
      type="button"
      onClick={press}
      aria-label={playLabel}
      title={track ? `${playLabel} (Space)` : idle.label}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-accent text-white active:opacity-80",
        collapsed ? "h-10 w-10 text-base" : "h-14 w-14 text-2xl",
      )}
    >
      {playing ? "❚❚" : "▶"}
    </button>
  );

  const time = (
    <span
      data-player-time
      className="shrink-0 text-xs text-ink-soft tabular-nums"
    >
      {track
        ? `${clock(pos)} / ${total > 0 ? clock(total) : "--:--"}`
        : "--:--"}
    </span>
  );

  const lesson = lessonTracks?.[0]?.part?.lesson;
  // 이 강 화면인데 다른 강(또는 노래 등)이 올라 있으면, 무엇이 나오는지와 이 강을 트는 길을 보인다
  const otherLesson =
    track && lesson && lessonTracks && !hasTrack(lessonTracks, track) ? (
      <p
        data-other-lesson
        className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-accent-soft py-1.5 pr-1.5 pl-3 text-sm"
      >
        <span className="min-w-0 truncate">
          지금은 {track.part?.lesson ?? "다른"} 소리가 나와요
        </span>
        <button
          type="button"
          onClick={idle.onStart}
          className="shrink-0 rounded-full bg-accent px-3 py-1 text-white active:opacity-80"
        >
          {lesson} 듣기
        </button>
      </p>
    ) : null;

  // PC 곁칸은 아래 자막 칸이 화면 안에 다 들어오게 줄 사이를 좁힌다
  const gapY = variant === "panel" ? "mt-1" : "mt-2";

  return (
    <div
      data-player-bar
      data-inline-player
      data-collapsed={collapsed ? "" : undefined}
      className={cn(
        variant === "top"
          ? "sticky top-0 z-30 -mx-5 border-b border-line bg-bg/95 px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 backdrop-blur"
          : "rounded-2xl bg-bg-raised p-4",
        className,
      )}
    >
      {collapsed ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={open}
            aria-label="재생기 펼치기"
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {track?.part ? (
                <span
                  data-part-no
                  className="mr-1.5 text-accent tabular-nums"
                  title="이 강 오디오 가운데 몇 번째인지"
                >
                  {track.part.index + 1}/{track.part.secs.length}
                </span>
              ) : null}
              {track?.title ?? idle.label}
            </span>
            {time}
          </button>
          {bigButton}
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="재생 화면 펼치기"
              disabled={!track}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate font-medium">
                {track?.title ?? idle.label}
              </p>
              <p className="truncate text-xs text-ink-soft">
                {cached ? (
                  <span className="mr-1.5 text-good" title="이 기기에 받아 둠">
                    ● 받아 둠
                  </span>
                ) : null}
                {!track
                  ? "눌러서 들으세요"
                  : gap
                    ? "따라 말해 보세요"
                    : (track.subtitle ?? `${index + 1} / ${queueLength}`)}
              </p>
            </button>
            {bigButton}
          </div>
          {otherLesson}
          <div className={cn(gapY, "flex items-center gap-2")}>
            <input
              type="range"
              min={0}
              max={max}
              step={0.1}
              value={Math.min(pos, max)}
              disabled={!track || !!gap}
              onChange={(e) => handles?.seek(Number(e.target.value))}
              className="h-1 min-w-0 flex-1 accent-[var(--accent)]"
              aria-label="재생 위치"
            />
            {time}
          </div>
          {track?.part ? (
            <PartProgress
              part={track.part}
              pos={gap ? 0 : pos}
              unit={partUnit(track.book)}
              className={gapY}
            />
          ) : null}
          <div className={cn(gapY, "flex flex-wrap items-center gap-1")}>
            <Small
              label="5초 뒤로"
              title="5초 뒤로 (←)"
              disabled={!track}
              onClick={() => handles?.seekBy(-5)}
            >
              −5
            </Small>
            <Small
              label="이전"
              title="이전 트랙 (Shift+←)"
              disabled={!track}
              onClick={() => handles?.prev()}
            >
              ⏮
            </Small>
            <Small
              label="다음"
              title="다음 트랙 (Shift+→)"
              disabled={!track}
              onClick={() => handles?.next()}
            >
              ⏭
            </Small>
            <Small
              label="5초 앞으로"
              title="5초 앞으로 (→)"
              disabled={!track}
              onClick={() => handles?.seekBy(5)}
            >
              +5
            </Small>
            <span className="flex-1" />
            <Chip
              active={!!ab}
              disabled={!track || !!gap}
              onClick={() => handles?.markAb()}
              title="구간 반복: 시작(A)과 끝(B)을 차례로 찍고, 한 번 더 누르면 풀려요"
            >
              {!ab
                ? "A–B"
                : ab.b === null
                  ? `A ${clock(ab.a)} · B 찍기`
                  : "A–B 구간 듣는 중"}
            </Chip>
            {/* 한 문장 반복은 아래 자막 칸의 "이 문장 반복"과 L 키로. 걸려 있으면 여기서도 보인다 */}
            {cueLooping ? (
              <Chip
                active
                disabled={false}
                onClick={() => handles?.loop()}
                title="한 문장 반복 풀기 (L)"
              >
                문장 반복 풀기
              </Chip>
            ) : null}
          </div>
          {finished ? (
            <FinishedNotice lessonTracks={lessonTracks} className="mt-3" />
          ) : (
            children
          )}
        </>
      )}
      {collapsed ? otherLesson : null}
      {collapsed && track?.part ? (
        <PartBar
          part={track.part}
          pos={gap ? 0 : pos}
          className="mt-1.5 h-0.5"
        />
      ) : collapsed ? (
        <div className="mt-1.5 h-0.5 bg-line">
          <div
            className="h-full bg-accent"
            style={{ width: `${max ? (Math.min(pos, max) / max) * 100 : 0}%` }}
          />
        </div>
      ) : null}
      {collapsed && finished ? (
        <FinishedNotice lessonTracks={lessonTracks} className="mt-2" />
      ) : collapsed ? (
        collapsedChildren
      ) : null}
    </div>
  );
}

function Small({
  label,
  title,
  disabled,
  onClick,
  children,
}: {
  label: string;
  title: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={title}
      disabled={disabled}
      className="grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm text-ink-soft hover:bg-bg-sunken hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function Chip({
  active,
  disabled,
  onClick,
  title,
  children,
}: {
  active: boolean;
  disabled: boolean;
  onClick: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      disabled={disabled}
      className={cn(
        "h-8 rounded-full px-3 text-xs disabled:opacity-40",
        active
          ? "bg-accent text-white"
          : "bg-bg-sunken text-ink-soft hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
