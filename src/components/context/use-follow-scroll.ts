"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { endAutoScroll, markAutoScroll } from "@/lib/player/auto-scroll";
import { FOLLOW_HOLD_MS, needsScroll } from "@/lib/player/follow";
import { covered } from "./covered";

const SCROLL_KEYS = [
  "PageUp",
  "PageDown",
  "Home",
  "End",
  "ArrowUp",
  "ArrowDown",
];

/** 부드럽게 굴리기와 재생기 접힘이 끝날 만한 때 */
const SETTLE_MS = [700, 1400];

const noteEl = (target: string | null) =>
  target
    ? document.querySelector<HTMLElement>(`[data-note="${CSS.escape(target)}"]`)
    : null;

function inView(el: HTMLElement | null): boolean {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  const cov = covered();
  return (
    r.height > 0 &&
    r.bottom > cov.top &&
    r.top < window.innerHeight - cov.bottom
  );
}

function scrollToNote(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const cov = covered();
  const view = {
    height: window.innerHeight,
    coveredTop: cov.top,
    coveredBottom: cov.bottom,
  };
  if (!needsScroll(r, view)) return;
  // 지금 문장을 가리지 않는 띠의 위쪽 1/3쯤에 둔다
  const band = window.innerHeight - cov.top - cov.bottom;
  const offset = Math.max(
    window.innerHeight * 0.12,
    cov.top + Math.max(16, (band - r.height) / 3),
  );
  markAutoScroll();
  window.scrollTo({
    top: Math.max(0, window.scrollY + r.top - offset),
    behavior: "smooth",
  });
}

/**
 * 지금 짚는 글(data-note)이 바뀌면 화면을 굴려 보이게 한다.
 * 손으로 굴려 다른 곳을 읽으러 갔으면(짚던 글이 화면 밖) 더 끌어오지 않고, 지금 자리로 가는 길만 알린다(away).
 * 짚는 글이 다시 화면에 들어오거나 그 길을 누르면 다시 따라간다.
 */
export function useFollowScroll(
  target: string | null,
  {
    rest,
    atStart,
  }: {
    /** 같은 내용을 더 크게 보이는 칸이 화면에 있어 굴리지 않아도 되는지 */
    rest: boolean;
    /** 아직 짚은 글이 없을 때, 소리를 따라 보던 자리에 있는지 */
    atStart: boolean;
  },
) {
  const heldUntil = useRef(0);
  // 마지막으로 따라간 뒤 손으로 굴렸는지
  const touched = useRef(false);
  // 따라가던 중인데 방금 손을 대서 이번 글로는 굴리지 않았는지. 다음 글에서 다시 따라간다
  const skipped = useRef(false);
  const last = useRef<string | null>(null);
  const start = useRef(atStart);
  start.current = atStart;
  const [away, setAway] = useState<"up" | "down" | null>(null);

  const rejoin = useCallback(() => {
    touched.current = false;
    heldUntil.current = 0;
    setAway(null);
    const el = noteEl(last.current);
    if (el) scrollToNote(el);
  }, []);

  useEffect(() => {
    const hold = () => {
      heldUntil.current = Date.now() + FOLLOW_HOLD_MS;
      touched.current = true;
      skipped.current = false;
      endAutoScroll();
    };
    const onKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.includes(e.key)) hold();
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element)) return;
      // 단계 표로 다른 구역을 보러 간 것도 손으로 굴린 것과 같다
      if (e.target.closest("[data-step]")) hold();
      // 여기서 음성을 새로 틀었거나 다른 바퀴로 옮겼으면 그 소리를 따라간다
      else if (e.target.closest("[data-play-card], [data-part-steps]")) {
        touched.current = false;
        heldUntil.current = 0;
        setAway(null);
      }
    };
    window.addEventListener("wheel", hold, { passive: true });
    window.addEventListener("touchmove", hold, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("wheel", hold);
      window.removeEventListener("touchmove", hold);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick, true);
    };
  }, []);

  useEffect(() => {
    if (!target) return;
    const before = last.current;
    last.current = target;
    const el = noteEl(target);
    if (!el || rest) {
      setAway(null);
      return;
    }
    const wasFollowing =
      !touched.current ||
      skipped.current ||
      inView(el) ||
      (before ? inView(noteEl(before)) : start.current);
    if (!wasFollowing) {
      setAway(el.getBoundingClientRect().top < 0 ? "up" : "down");
      return;
    }
    setAway(null);
    skipped.current = Date.now() < heldUntil.current;
    if (skipped.current) return;
    touched.current = false;
    scrollToNote(el);
    // 굴리는 동안 위 재생기가 접히면 아래 글이 통째로 올라가 짚은 글이 재생기 밑에 숨는다. 멎은 뒤 다시 잰다
    const timers = SETTLE_MS.map((ms) =>
      window.setTimeout(() => {
        if (!touched.current) scrollToNote(el);
      }, ms),
    );
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
  }, [target, rest]);

  // 손으로 굴려 지금 자리로 돌아왔으면 길을 거둔다
  useEffect(() => {
    if (!away) return;
    const check = () => {
      if (inView(noteEl(last.current))) setAway(null);
    };
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, [away]);

  return { away, rejoin };
}
