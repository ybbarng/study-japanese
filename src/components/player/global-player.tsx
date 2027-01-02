"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { recentSeek } from "@/components/context/use-cue-actions";
import { fetchTranscript } from "@/components/context/use-transcript";
import { isAdminClient } from "@/lib/auth/client";
import { transcriptCues } from "@/lib/context/cues";
import { abLoopStep, nextAbLoop } from "@/lib/player/ab-loop";
import { recoverAt } from "@/lib/player/broken-spot";
import { setPlaybackClock } from "@/lib/player/clock";
import { type PlayerHandles, usePlayerControls } from "@/lib/player/controls";
import { cueLoopStep, resolveLoopCue } from "@/lib/player/cue-loop";
import { playEndChime } from "@/lib/player/end-chime";
import {
  isCompleted,
  type ListenMeter,
  newMeter,
  resetPosition,
  tick,
} from "@/lib/player/listen-meter";
import { PreloadSlot, shouldPreload } from "@/lib/player/preload";
import {
  nextIndex,
  prevAction,
  shadowGapSec,
  type Track,
} from "@/lib/player/queue";
import { silenceWav } from "@/lib/player/silence";
import { currentTrack, usePlayer } from "@/lib/player/store";
import { enqueue, flushQueue } from "@/lib/sync/listen-queue";
import { NowPlaying } from "./now-playing";
import { ResumeNotice } from "./resume-notice";
import { ShortcutHelp } from "./shortcut-help";
import { usePlayerShortcuts } from "./use-player-shortcuts";
import { useResumeRecorder } from "./use-resume";
import { useWakeLock } from "./use-wake-lock";

/** 끊긴 소리를 다시 받기까지 기다리는 시간. 다 쓰면 멈춘 것으로 보인다 */
const RECOVER_AFTER_MS = [500, 2000, 5000, 15_000, 30_000];

/** 소리가 멎은 채 이만큼 더 받지 못하면 끊긴 것으로 보고 다시 받는다 */
const STALL_MS = 8000;

type Phase = { kind: "track" } | { kind: "gap"; total: number };

export function GlobalPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const s = usePlayer();
  const track = currentTrack(s);
  // 로그인 전에는 오디오를 받을 수 없으니 막대를 보이지 않는다
  const pathname = usePathname();
  const onLoginPage = pathname === "/login";
  const [phase, setPhase] = useState<Phase>({ kind: "track" });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const [pos, setPos] = useState(0);
  const [duration, setDuration] = useState(Number.NaN);
  const [paused, setPaused] = useState(true);
  const meter = useRef<ListenMeter>(newMeter());
  // 이어 들을 자리를 남기고 서버와 맞춘다(로직은 use-resume.ts)
  useResumeRecorder(audioRef);
  const startedAt = useRef<number>(0);
  const silenceUrl = useRef<string | null>(null);
  // src를 바꾸는 동안 브라우저가 보내는 멈춤 이벤트를 사용자 멈춤으로 보지 않는다
  const switching = useRef(false);
  // 미리 받아 둔 파일이면 이 기기 안의 주소(blob)로 튼다. 원래 주소는 data-src에 남긴다(use-resume이 견준다)
  const blobUrl = useRef<string | null>(null);
  const setSrc = useCallback(
    (a: HTMLAudioElement, src: string, preloaded: string | null = null) => {
      switching.current = true;
      a.dataset.src = src;
      a.src = preloaded ?? src;
      if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
      blobUrl.current = preloaded;
    },
    [],
  );
  const preload = useRef(new PreloadSlot());
  // <audio>에 올린 트랙. 대기열의 지금 트랙은 "다음"을 누르는 순간 먼저 바뀌므로 들은 기록은 이것에 적는다
  const loaded = useRef<{ token: number; track: Track } | null>(null);
  // 화면이 꺼진 채 브라우저가 재생을 거절했다: 돌아오면 이어 튼다
  const playOnReturn = useRef(false);
  const playNow = useCallback((a: HTMLAudioElement) => {
    const token = usePlayer.getState().loadToken;
    a.play().catch((e: unknown) => {
      // 그사이 다른 트랙을 올렸으면 앞 트랙의 거절은 상관없다
      if (usePlayer.getState().loadToken !== token) return;
      // 파일을 받지 못한 것은 사용자가 멈춘 것이 아니다. 다시 받는 일은 onError가 한다
      if (a.error || (e as { name?: string })?.name === "NotSupportedError")
        return;
      if (document.visibilityState === "hidden") playOnReturn.current = true;
      else usePlayer.getState().setPlaying(false);
    });
  }, []);

  // 받다가 끊겼을 때 이어 받을 자리와 다시 받기 차례
  const lastPos = useRef(0);
  const recovery = useRef<{ tries: number; timer: number | null }>({
    tries: 0,
    timer: null,
  });
  const stallTimer = useRef<number | null>(null);
  const endStall = useCallback(() => {
    if (stallTimer.current !== null) window.clearTimeout(stallTimer.current);
    stallTimer.current = null;
  }, []);
  const endRecovery = useCallback(() => {
    const r = recovery.current;
    if (r.timer !== null) window.clearTimeout(r.timer);
    r.timer = null;
    r.tries = 0;
    endStall();
  }, [endStall]);

  /** 새로 올린 파일의 길이를 안 뒤 그 자리로 옮긴다(불러오기 전에 옮기면 무시될 수 있다) */
  const dropSeekStart = useRef<() => void>(() => {});
  const seekWhenReady = useCallback((a: HTMLAudioElement, sec: number) => {
    dropSeekStart.current();
    dropSeekStart.current = () => {};
    lastPos.current = sec;
    if (sec <= 0) return;
    const seek = () => {
      a.currentTime = sec;
    };
    a.addEventListener("loadedmetadata", seek, { once: true });
    dropSeekStart.current = () => a.removeEventListener("loadedmetadata", seek);
  }, []);

  /** 지금 트랙을 원래 주소에서 다시 받아 그 자리부터 튼다 */
  const reload = useCallback(
    (a: HTMLAudioElement, at: number) => {
      const st = usePlayer.getState();
      const t = currentTrack(st);
      if (!t) return;
      endStall();
      setSrc(a, t.src);
      a.playbackRate = st.rate;
      seekWhenReady(a, at);
      playNow(a);
    },
    [endStall, setSrc, seekWhenReady, playNow],
  );

  // 지금 트랙의 들은 시간을 기록 대기열에 넣는다
  const finalize = useCallback(() => {
    const t = loaded.current?.track ?? currentTrack(usePlayer.getState());
    const a = audioRef.current;
    const listened = meter.current.listenedSec;
    meter.current = newMeter();
    // 다음 줄의 시작 시각은 다시 재생을 시작할 때 정한다(onPlay). 멈춘 채 앱을 숨겼다 이어 들은 줄이
    // 트랙을 처음 불러온 시각을 그대로 갖지 않아야 재생 기록이 회차를 시각으로 나눌 수 있다
    const started = startedAt.current || Date.now() - listened * 1000;
    startedAt.current = 0;
    // 들은 기록은 관리자(암호로 로그인한 사람)의 학습 기록이다. 방문자 재생은 남기지 않는다
    if (!t || listened < 1 || !isAdminClient()) return;
    enqueue({
      clientId: crypto.randomUUID(),
      book: t.book,
      item: t.item,
      kind: t.kind,
      startedAt: Math.round(started),
      listenedSec: Math.round(listened * 10) / 10,
      completed: isCompleted(listened, a?.duration ?? Number.NaN),
    });
    void flushQueue();
  }, []);

  // 한 문장 반복: 문장 끝에서 쉬는 동안의 타이머
  const loopTimer = useRef<number | null>(null);
  const endLoopPause = useCallback(() => {
    if (loopTimer.current !== null) window.clearTimeout(loopTimer.current);
    loopTimer.current = null;
    setPlaybackClock({ loopPause: null });
  }, []);

  // 트랙 불러오기 (loadToken이 바뀔 때마다). 파일이 끝나 다음으로 넘어갈 때는 다시 그리기를 기다리지 않고
  // 끝난 그 자리에서 부른다(advance): 화면이 꺼진 폰은 소리가 멎으면 곧 화면 일을 재운다
  const load = useCallback(() => {
    const a = audioRef.current;
    const st = usePlayer.getState();
    const t = currentTrack(st);
    if (!a || !t || loaded.current?.token === st.loadToken) return;
    endRecovery();
    endLoopPause();
    finalize();
    playOnReturn.current = false;
    setPhase({ kind: "track" });
    if (!st.wantPlaying && !st.startAt) {
      // 대기열만 바꿔 둔 것(ready)이다. 앞 파일을 내려 두면 재생을 누를 때 아래 effect가 jump로 올린다.
      // 여기서 미리 올리면 듣지도 않은 강의 이어 들을 자리가 남고 파일도 괜히 받는다
      loaded.current = null;
      dropSeekStart.current();
      lastPos.current = 0;
      a.removeAttribute("src");
      delete a.dataset.src;
      a.load();
      setPos(0);
      setDuration(Number.NaN);
      setPlaybackClock({
        book: null,
        item: null,
        pos: 0,
        duration: Number.NaN,
      });
      return;
    }
    loaded.current = { token: st.loadToken, track: t };
    setSrc(a, t.src, preload.current.take(t.src));
    a.playbackRate = st.rate;
    startedAt.current = Date.now();
    seekWhenReady(a, st.startAt?.token === st.loadToken ? st.startAt.sec : 0);
    if (st.wantPlaying) playNow(a);
  }, [endRecovery, endLoopPause, finalize, setSrc, seekWhenReady, playNow]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: loadToken·index가 바뀔 때만 새로 불러온다
  useEffect(() => {
    // 다시 열었을 때 남아 있던 대기열(loadToken 0)은 올리지 않는다. 0초로 올려 두면 이어 들을 자리를 덮는다.
    // 재생을 누르면 아래 effect가 jump로 멈췄던 자리부터 올린다
    if (s.loadToken > 0) load();
  }, [s.loadToken, s.index]);

  // 재생/멈춤 요청 맞추기
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !track) return;
    if (s.wantPlaying && a.paused) {
      // 다시 연 뒤 남아 있던 트랙을 처음 틀 때: 트랙 불러오기로 올려 멈췄던 자리부터 잇는다(이어 듣기)
      if (!a.src) {
        const st = usePlayer.getState();
        st.jump(st.index);
        return;
      }
      if (phaseRef.current.kind === "track" && a.dataset.src !== track.src)
        // 따라 말하기 무음으로 끝나 다른 것이 올라 있다
        reload(a, 0);
      else if (a.error) {
        // 받다가 실패한 채 멈춰 있다. play()만 불러서는 다시 받지 않는다
        endRecovery();
        reload(a, lastPos.current);
      } else playNow(a);
    } else if (!s.wantPlaying && !a.paused) {
      a.pause();
    }
  }, [s.wantPlaying, track, playNow, reload, endRecovery]);

  useEffect(() => {
    if (audioRef.current && phase.kind === "track")
      audioRef.current.playbackRate = s.rate;
  }, [s.rate, phase.kind]);

  // 자막 줄을 눌렀을 때: 지금 트랙의 그 위치로(따라 말하기 간격 중이면 무시).
  // 다시 그린 뒤(useEffect)가 아니라 요청이 store에 들어온 그 자리에서 옮긴다. 줄을 누르고 곧바로
  // L을 누르면 그 사이에 옮기기 전 위치로 반복을 골라, 옮긴 뒤 구간 밖이라며 반복이 풀렸다
  useEffect(
    () =>
      usePlayer.subscribe((st, prev) => {
        const req = st.seekRequest;
        const a = audioRef.current;
        const t = currentTrack(st);
        if (!req || req === prev.seekRequest || !a || !t) return;
        if (phaseRef.current.kind !== "track") return;
        if (a.error) {
          reload(a, req.sec);
          return;
        }
        if (!a.src) setSrc(a, t.src);
        a.currentTime = req.sec;
        if (a.paused)
          a.play().catch(() => usePlayer.getState().setPlaying(false));
      }),
    [setSrc, reload],
  );

  /** 다음 트랙으로. 마지막이면 멈춘다. ended는 파일이 저절로 끝났는지(손으로 넘긴 것은 "다 들음"이 아니다) */
  const goNext = useCallback(
    (ended: boolean) => {
      const st = usePlayer.getState();
      const n = nextIndex(st.index, st.queue.length, st.repeat);
      if (n === null) {
        if (ended) {
          // 한 코너만 듣고 멈춘 것이 아니라 강의 마지막 오디오까지 들었을 때만 울린다
          const part = currentTrack(st)?.part;
          if (part && part.index === part.secs.length - 1) playEndChime();
          st.finish();
        } else st.setPlaying(false);
        setPhase({ kind: "track" });
        return;
      }
      if (n === st.index) st.restart();
      else st.jump(n);
      load();
    },
    [load],
  );
  const advance = useCallback(() => goNext(false), [goNext]);

  const onEnded = useCallback(() => {
    const a = audioRef.current;
    const st = usePlayer.getState();
    const t = currentTrack(st);
    if (!a || !t) return;
    if (phase.kind === "gap") {
      goNext(true);
      return;
    }
    finalize();
    const gap = shadowGapSec(t, a.duration, st.shadowGap);
    if (gap > 0) {
      if (silenceUrl.current) URL.revokeObjectURL(silenceUrl.current);
      silenceUrl.current = URL.createObjectURL(
        new Blob([silenceWav(gap)], { type: "audio/wav" }),
      );
      setPhase({ kind: "gap", total: gap });
      a.playbackRate = 1;
      setSrc(a, silenceUrl.current);
      a.play().catch(() => goNext(true));
      return;
    }
    goNext(true);
  }, [phase.kind, goNext, finalize, setSrc]);

  // 자막을 보며 듣는 동안 화면이 저절로 꺼지지 않게(끊겨서 다시 받는 동안에도)
  useWakeLock(!!track && s.wantPlaying);

  // 다른 화면으로 가거나 앞으로 되감으면 "듣기 끝" 안내를 거둔다
  const clearFinished = useCallback(() => {
    if (usePlayer.getState().finished) usePlayer.setState({ finished: false });
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 화면이 바뀔 때마다 거둔다
  useEffect(() => clearFinished, [pathname, clearFinished]);

  // 받다가 끊기면(통신이 잠깐 나감) 소리가 말없이 멎는다. 듣던 자리부터 다시 받아 잇는다
  const onError = useCallback(() => {
    const r = recovery.current;
    const token = usePlayer.getState().loadToken;
    if (phaseRef.current.kind !== "track" || r.timer !== null) return;
    // 멈춰 있을 때 난 오류도 자리를 남겨 두면 재생을 누를 때 그 자리부터 연다
    if (audioRef.current)
      lastPos.current = recoverAt(audioRef.current, lastPos.current);
    if (!usePlayer.getState().wantPlaying) return;
    endStall();
    if (r.tries >= RECOVER_AFTER_MS.length) {
      r.tries = 0;
      usePlayer.getState().setPlaying(false);
      return;
    }
    r.timer = window.setTimeout(() => {
      r.timer = null;
      const a = audioRef.current;
      const st = usePlayer.getState();
      // 기다리는 사이 멈췄거나 다른 트랙으로 갔으면 그만둔다
      if (!a || !st.wantPlaying || st.loadToken !== token) return;
      // 또 실패하면 error가 다시 와서 다음 차례를 잡는다
      reload(a, lastPos.current);
    }, RECOVER_AFTER_MS[r.tries]);
    r.tries += 1;
  }, [endStall, reload]);

  // 전송이 끊겨도 브라우저는 30초 가까이 기다린 뒤에야 error를 준다. 그 전에 먼저 다시 받는다
  const onWaiting = useCallback(() => {
    if (stallTimer.current !== null) return;
    stallTimer.current = window.setTimeout(() => {
      stallTimer.current = null;
      const a = audioRef.current;
      if (a && !a.paused && a.readyState < 3) onError();
    }, STALL_MS);
  }, [onError]);

  /** 재생/멈춤 단추. 끊겨서 다시 받기를 기다리는 중에 누르면 기다리지 않고 바로 받는다 */
  const toggle = useCallback(() => {
    const st = usePlayer.getState();
    const a = audioRef.current;
    if (a?.error && st.wantPlaying) {
      endRecovery();
      reload(a, lastPos.current);
      return;
    }
    st.setPlaying(!st.wantPlaying);
  }, [endRecovery, reload]);

  /** 자막·맥락 화면이 읽는 재생 위치. 따라 말하기 간격 중에는 트랙을 비운다 */
  const publishClock = useCallback(
    (pos: number) => {
      const t = phase.kind === "track" ? track : undefined;
      setPlaybackClock({
        book: t?.book ?? null,
        item: t?.item ?? null,
        pos,
      });
    },
    [phase.kind, track],
  );

  /** 재생 위치가 바뀔 때마다: 문장 반복 중이면 끝에서 (쉬었다가) 처음으로 */
  const followLoop = useCallback(
    (a: HTMLAudioElement, pos: number) => {
      if (phase.kind !== "track" || !track || loopTimer.current !== null)
        return;
      const st = usePlayer.getState();
      const ab = abLoopStep(st.abLoop, {
        book: track.book,
        item: track.item,
        pos,
      });
      if (ab.kind === "clear") st.setAbLoop(null);
      if (ab.kind === "back") {
        a.currentTime = ab.to;
        return;
      }
      const step = cueLoopStep(
        st.cueLoop,
        { book: track.book, item: track.item, pos },
        st.shadowGap,
      );
      if (step.kind === "clear") st.setCueLoop(null);
      if (step.kind !== "back" || !st.cueLoop) return;
      const start = st.cueLoop.start;
      if (step.pauseSec === 0) {
        a.currentTime = start;
        return;
      }
      // 따라 말할 틈: 잠깐 멈췄다가 문장 처음부터. 이 멈춤은 사용자가 멈춘 것이 아니다
      switching.current = true;
      a.pause();
      setPlaybackClock({ loopPause: step.pauseSec });
      loopTimer.current = window.setTimeout(() => {
        loopTimer.current = null;
        setPlaybackClock({ loopPause: null });
        a.currentTime = start;
        if (usePlayer.getState().wantPlaying)
          a.play().catch(() => usePlayer.getState().setPlaying(false));
        else switching.current = false;
      }, step.pauseSec * 1000);
    },
    [phase.kind, track],
  );

  // 쉬는 중에 반복을 풀거나 다른 문장으로 옮기면: 쉬기를 그만두고 바로 이어 듣는다
  const cueLoop = s.cueLoop;
  // biome-ignore lint/correctness/useExhaustiveDependencies: 반복 구간이 바뀔 때만 따른다
  useEffect(() => {
    if (loopTimer.current === null) return;
    endLoopPause();
    const a = audioRef.current;
    if (cueLoop && a) a.currentTime = cueLoop.start;
    if (a && usePlayer.getState().wantPlaying)
      a.play().catch(() => usePlayer.getState().setPlaying(false));
  }, [cueLoop]);

  /** L 키: 지금(또는 방금) 듣는 자막 문장을 되풀이하거나 푼다 */
  const toggleLoopHere = useCallback(async () => {
    const st = usePlayer.getState();
    const t = currentTrack(st);
    const a = audioRef.current;
    if (!t || !a || phase.kind !== "track") return;
    if (st.cueLoop) {
      endLoopPause();
      st.setCueLoop(null);
      return;
    }
    const transcript = await fetchTranscript(t.book, t.item);
    if (!transcript) return;
    const cues = transcriptCues(transcript);
    // 자막 줄을 누른 직후(mp3가 줄 시작보다 조금 앞에 내려앉아도)는 그 줄을,
    // 막 다음 문장으로 넘어간 순간이면 화면에 보이던 앞 문장을 잡는다
    const i = resolveLoopCue(cues, a.currentTime, { seek: recentSeek() });
    if (i < 0) return;
    st.setCueLoop({
      book: t.book,
      item: t.item,
      start: cues[i].start,
      end: cues[i].end,
    });
  }, [phase.kind, endLoopPause]);

  /** A–B 구간: 지금 위치로 시작 찍기 → 끝 찍기 → 풀기 */
  const markAb = useCallback(() => {
    const st = usePlayer.getState();
    const t = currentTrack(st);
    const a = audioRef.current;
    if (!t || !a || phase.kind !== "track") return;
    endLoopPause();
    st.setAbLoop(
      nextAbLoop(st.abLoop, { book: t.book, item: t.item, pos: a.currentTime }),
    );
  }, [phase.kind, endLoopPause]);

  const prev = useCallback(() => {
    const a = audioRef.current;
    const st = usePlayer.getState();
    const action = prevAction(
      st.index,
      phase.kind === "gap" ? 0 : (a?.currentTime ?? 0),
    );
    if ("restart" in action) st.restart();
    else st.jump(action.index);
  }, [phase.kind]);

  const seekBy = useCallback((delta: number) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = Math.max(
      0,
      Math.min((a.duration || 0) - 0.1, a.currentTime + delta),
    );
  }, []);

  // 잠금 화면·알림·이어폰 버튼
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title:
        phase.kind === "gap" ? `따라 말하기 — ${track.title}` : track.title,
      artist: track.subtitle ?? "にほんご",
      album: "にほんご",
      artwork: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
    const st = usePlayer.getState();
    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ["play", () => st.setPlaying(true)],
      ["pause", () => st.setPlaying(false)],
      ["previoustrack", prev],
      ["nexttrack", advance],
      ["seekbackward", (d) => seekBy(-(d.seekOffset ?? 5))],
      ["seekforward", (d) => seekBy(d.seekOffset ?? 5)],
    ];
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // 지원하지 않는 동작
      }
    }
  }, [track, phase.kind, prev, advance, seekBy]);

  // 앱을 닫거나 다른 앱으로 넘어갈 때 기록을 보낸다
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        if (audioRef.current?.paused) finalize();
        void flushQueue();
      } else {
        const a = audioRef.current;
        if (playOnReturn.current && a?.paused) {
          playOnReturn.current = false;
          if (usePlayer.getState().wantPlaying) playNow(a);
        }
        // 화면이 꺼진 채 다시 연결되면 online 이벤트를 놓칠 수 있어, 돌아올 때도 보낸다
        void flushQueue();
      }
    };
    const onOnline = () => void flushQueue();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", finalize);
    window.addEventListener("online", onOnline);
    void flushQueue();
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", finalize);
      window.removeEventListener("online", onOnline);
    };
  }, [finalize, playNow]);

  // 화면 안 재생기(강 화면 위에 붙은 것)에 손잡이를 빌려준다. 손잡이는 한 번만 내주고
  // 부를 때마다 지금 그린 차례의 함수로 이어 준다(재생 위치가 바뀔 때마다 새로 내주지 않게)
  const live = useRef<PlayerHandles | null>(null);
  live.current = {
    toggle,
    prev,
    next: advance,
    seek: (t) => {
      if (audioRef.current) audioRef.current.currentTime = t;
    },
    seekBy,
    loop: () => void toggleLoopHere(),
    markAb,
  };
  useEffect(() => {
    usePlayerControls.setState({
      handles: {
        toggle: () => live.current?.toggle(),
        prev: () => live.current?.prev(),
        next: () => live.current?.next(),
        seek: (t) => live.current?.seek(t),
        seekBy: (d) => live.current?.seekBy(d),
        loop: () => live.current?.loop(),
        markAb: () => live.current?.markAb(),
      },
    });
    return () => usePlayerControls.setState({ handles: null });
  }, []);
  const gapTotal = phase.kind === "gap" ? phase.total : null;
  useEffect(() => {
    usePlayerControls.setState({ paused, gap: gapTotal });
  }, [paused, gapTotal]);

  // PC 키보드 단축키(재생 로직은 위 손잡이를 그대로 부른다)
  usePlayerShortcuts({
    hasTrack: !!track && !onLoginPage,
    // 화면의 paused는 다시 그린 뒤에야 바뀌어, 키를 빨리 두 번 누르면 놓친다. 원하는 상태를 바로 뒤집는다
    onToggle: toggle,
    onSeekBy: seekBy,
    onPrev: prev,
    onNext: advance,
    onLoop: () => void toggleLoopHere(),
  });

  return (
    <>
      <ShortcutHelp />
      {/* biome-ignore lint/a11y/useMediaCaption: 예문 글은 재생 화면에 따로 보인다 */}
      <audio
        ref={audioRef}
        preload="auto"
        onPlaying={() => {
          switching.current = false;
          endStall();
        }}
        onWaiting={onWaiting}
        onPlay={() => {
          setPaused(false);
          if (startedAt.current === 0) startedAt.current = Date.now();
          if (!usePlayer.getState().wantPlaying)
            usePlayer.getState().setPlaying(true);
        }}
        onPause={() => {
          setPaused(true);
          meter.current = resetPosition(meter.current);
          endStall();
          if (switching.current) return;
          // 받다가 끊기면 브라우저가 error 뒤에 pause도 보낸다. 사용자가 멈춘 것이 아니다
          if (audioRef.current?.error || recovery.current.timer !== null)
            return;
          if (usePlayer.getState().wantPlaying && !audioRef.current?.ended)
            usePlayer.getState().setPlaying(false);
        }}
        onSeeking={() => {
          meter.current = resetPosition(meter.current);
          clearFinished();
        }}
        onEnded={onEnded}
        onError={onError}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          if (phase.kind === "track")
            setPlaybackClock({ duration: e.currentTarget.duration });
        }}
        onSeeked={(e) => {
          publishClock(e.currentTarget.currentTime);
          if (phase.kind === "track")
            lastPos.current = e.currentTarget.currentTime;
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setPos(t);
          // 다시 받는 동안(0초)이 아니라 실제로 나아간 자리만 이어 들을 자리로 남긴다
          if (
            phase.kind === "track" &&
            !e.currentTarget.paused &&
            !e.currentTarget.seeking &&
            t > 0
          ) {
            lastPos.current = t;
            recovery.current.tries = 0;
          }
          if (
            phase.kind === "track" &&
            shouldPreload(t, e.currentTarget.duration)
          ) {
            const st = usePlayer.getState();
            const n = nextIndex(st.index, st.queue.length, st.repeat);
            if (n !== null && n !== st.index)
              preload.current.start(st.queue[n].src);
          }
          publishClock(t);
          if (phase.kind === "track") meter.current = tick(meter.current, t);
          followLoop(e.currentTarget, t);
        }}
      />
      {track && !onLoginPage ? <ResumeNotice /> : null}
      {track && !onLoginPage ? (
        <NowPlaying
          track={track}
          index={s.index}
          queueLength={s.queue.length}
          paused={paused}
          pos={pos}
          duration={duration}
          gap={phase.kind === "gap" ? phase.total : null}
          onToggle={toggle}
          onPrev={prev}
          onNext={advance}
          onSeek={(t) => {
            if (audioRef.current) audioRef.current.currentTime = t;
          }}
          onSeekBy={seekBy}
        />
      ) : null}
    </>
  );
}
