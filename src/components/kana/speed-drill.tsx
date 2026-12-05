"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type CardId, cardChar, getSound, parseCardId } from "@/lib/kana/data";
import {
  bestId,
  type DrillPool,
  type DrillPrefs,
  type DrillResult,
  type DrillScope,
  drillPool,
  parseDrillQuery,
  parsePrefs,
  pickNext,
  roundLength,
  summarize,
} from "@/lib/kana/drill";
import { LESSON_BY_ID, LESSONS } from "@/lib/kana/lessons";
import { useKanaStore } from "@/lib/kana/store";
import { FlowNext } from "./flow-next";
import s from "./kana.module.css";
import { HandItem } from "./speed-drill-hand";
import { KeysItem } from "./speed-drill-keys";
import type { ItemOutcome } from "./speed-drill-parts";
import { DrillSetup } from "./speed-drill-setup";
import { cn, Glyph, PrimaryButton, Screen, SecondaryButton } from "./ui";

const PREFS_KEY = "kana-drill-prefs";

function loadPrefs(): DrillPrefs {
  try {
    return parsePrefs(window.localStorage.getItem(PREFS_KEY));
  } catch {
    return parsePrefs(null);
  }
}

function savePrefs(p: DrillPrefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    // 저장 못 해도 이번 화면에서는 고른 대로 쓴다
  }
}

type Played = DrillResult & { goal: number };

/**
 * 빠르게 쓰기(/kana/drill). 고르기 → 판(시간 판 또는 문제 수 판) → 결과.
 * `?lesson=d05`는 레슨 끝 "더 해 보기"(그날 글자 + 앞날 글자, 짧은 판), `?flow=1`은 오늘 할 것 단계.
 * 주소 꼬리는 브라우저에서 읽는다(끊긴 채 열어도 받아 둔 같은 화면을 쓰게). `window.location`은
 * 레슨 끝 단추로 옮겨 올 때 아직 앞 주소라(2026-12-05 e2e에서 겪음) `useSearchParams`로 읽는다.
 */
export function SpeedDrill() {
  const params = useSearchParams();
  const query = parseDrillQuery(params.toString());
  const [prefs, setPrefs] = useState<DrillPrefs>(loadPrefs);
  const lessons = useKanaStore((st) => st.lessons);
  const bests = useKanaStore((st) => st.bests);
  const drills = useKanaStore((st) => st.drills);
  const recordDrill = useKanaStore((st) => st.recordDrill);
  const recordBest = useKanaStore((st) => st.recordBest);
  const markDone = useKanaStore((st) => st.markDone);

  const short = query?.short ?? false;
  const scope: DrillScope =
    query?.scope ??
    (prefs.scopeKind === "custom" ? prefs.custom : { kind: "auto" });
  const pool: DrillPool = drillPool(scope, { lessons }, prefs.mode);
  const best = bestId(prefs.mode, prefs.format, short);

  const [phase, setPhase] = useState<"setup" | "play" | "over">("setup");
  const [round, setRound] = useState<{
    pool: DrillPool;
    mode: DrillPrefs["mode"];
    format: DrillPrefs["format"];
  } | null>(null);
  const [current, setCurrent] = useState<{ id: CardId; n: number } | null>(
    null,
  );
  const [played, setPlayed] = useState<Played[]>([]);
  const [left, setLeft] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [keypad, setKeypad] = useState(false);
  const startedAt = useRef(0);
  const endAt = useRef(0);
  const playedRef = useRef<Played[]>([]);

  const changePrefs = (p: DrillPrefs) => {
    setPrefs(p);
    savePrefs(p);
  };

  const next = (prev?: CardId, r = round) => {
    if (!r) return;
    const stats = useKanaStore.getState().drills[r.mode];
    setCurrent((c) => ({
      id: pickNext(r.pool, stats, Math.random, prev),
      n: (c?.n ?? 0) + 1,
    }));
  };

  const start = () => {
    const r = { pool, mode: prefs.mode, format: prefs.format };
    setRound(r);
    setPlayed([]);
    playedRef.current = [];
    setNewBest(false);
    setCurrent(null);
    startedAt.current = Date.now();
    const len = roundLength(r.format, short);
    if (r.format === "timed") {
      endAt.current = startedAt.current + len;
      setLeft(len);
    }
    setPhase("play");
    next(undefined, r);
  };

  const finish = (completed: boolean) => {
    if (!round) return;
    // 한 문제도 안 쓰고 그만두면 기록 없이 고르는 화면으로
    if (playedRef.current.length === 0) {
      setPhase("setup");
      return;
    }
    setPhase("over");
    markDone("drill");
    const sum = summarize(playedRef.current);
    if (round.format === "timed") setNewBest(recordBest(best, sum.correct));
    else if (completed)
      setNewBest(recordBest(best, Date.now() - startedAt.current, false));
  };

  // 시간 판의 남은 시간
  // biome-ignore lint/correctness/useExhaustiveDependencies: 판이 시작될 때만 시계를 건다
  useEffect(() => {
    if (phase !== "play" || round?.format !== "timed") return;
    const t = setInterval(() => {
      const l = endAt.current - Date.now();
      if (l <= 0) {
        clearInterval(t);
        setLeft(0);
        finish(true);
      } else setLeft(l);
    }, 100);
    return () => clearInterval(t);
  }, [phase]);

  const onOutcome = (o: ItemOutcome) => {
    if (!current || !round || phase !== "play") return;
    const r: Played = {
      id: current.id,
      correct: o.correct,
      ms: o.ms,
      base: o.base,
      goal: o.goal,
      picked: o.picked,
    };
    recordDrill(round.mode, r);
    playedRef.current = [...playedRef.current, r];
    setPlayed(playedRef.current);
  };

  const onNext = () => {
    if (!round || phase !== "play") return;
    if (
      round.format === "count" &&
      playedRef.current.length >= roundLength("count", short)
    ) {
      finish(true);
      return;
    }
    next(current?.id);
  };

  const lesson =
    query?.scope.kind === "lesson"
      ? LESSON_BY_ID.get(query.scope.lessonId)
      : undefined;
  const fixedScope = lesson
    ? `${LESSONS.indexOf(lesson) + 1}일째 글자(${lesson.glyphs})와 앞날 글자 · 오늘 글자가 더 자주`
    : query?.flow
      ? "배운 글자 자동 · 느리거나 틀린 글자가 더 자주"
      : null;
  const bestText =
    bests[best] === undefined
      ? null
      : prefs.format === "timed"
        ? `최고 기록 ${bests[best]}자`
        : `최고 기록 ${(bests[best] / 1000).toFixed(1)}초`;

  if (phase === "setup" || !round)
    return (
      <Screen title="빠르게 쓰기">
        <DrillSetup
          prefs={prefs}
          onPrefs={changePrefs}
          pool={pool.cards}
          short={short}
          fixedScope={fixedScope}
          best={bestText}
          onStart={start}
        />
      </Screen>
    );

  if (phase === "over") {
    const sum = summarize(played);
    return (
      <Screen title="빠르게 쓰기">
        <div
          className="flex flex-1 flex-col items-center justify-center gap-4 text-center"
          data-drill-over
        >
          {newBest && (
            <p
              className={cn(
                "rounded-full bg-accent px-4 py-1 font-bold text-white",
                s.pop,
              )}
            >
              새 최고 기록!
            </p>
          )}
          <p className={cn("text-6xl font-bold", s.pop)} data-drill-score>
            {sum.correct} / {sum.total}
          </p>
          <p className="text-ink-soft">
            목표 안 ✨ {sum.fast}자
            {sum.avgMs > 0 && ` · 평균 ${(sum.avgMs / 1000).toFixed(1)}초`}
            {round.format === "count" &&
              ` · 다 쓴 시간 ${((Date.now() - startedAt.current) / 1000).toFixed(0)}초`}
          </p>
          <CharList
            title="틀린 글자 · 다음 판과 복습에 먼저 나와요"
            ids={sum.missed}
            tone="miss"
          />
          <CharList
            title="맞혔지만 느렸던 글자 · 더 자주 나와요"
            ids={sum.slowest}
            tone="slow"
          />
        </div>
        <div className="flex flex-col gap-3 pt-4 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
          <PrimaryButton onClick={start}>한 판 더</PrimaryButton>
          <SecondaryButton onClick={() => setPhase("setup")}>
            방식·범위 바꾸기
          </SecondaryButton>
          {query?.flow ? (
            <FlowNext finished="drill" />
          ) : (
            <Link href="/kana" className="block">
              <SecondaryButton tabIndex={-1}>가나 홈</SecondaryButton>
            </Link>
          )}
        </div>
      </Screen>
    );
  }

  const len = roundLength(round.format, short);
  const correct = played.filter((r) => r.correct).length;
  const fast = played.filter((r) => r.correct && r.ms <= r.goal).length;
  const progress = round.format === "timed" ? left / len : played.length / len;
  const stats = drills[round.mode];
  return (
    <Screen progress={progress}>
      <div className="flex items-center justify-between pt-3 text-sm">
        <span
          className="font-mono text-2xl font-bold"
          data-drill-correct={correct}
        >
          {correct}
        </span>
        <span className="text-ink-soft">목표 안 ✨ {fast}</span>
        <span className="font-mono text-ink-soft">
          {round.format === "timed"
            ? `${Math.ceil(left / 1000)}초`
            : `${Math.min(played.length + 1, len)} / ${len}`}
        </span>
      </div>
      {current &&
        (round.mode === "hand" ? (
          <HandItem
            key={current.n}
            id={current.id}
            stat={stats[current.id]}
            onOutcome={onOutcome}
            onNext={onNext}
          />
        ) : (
          <KeysItem
            key={current.n}
            id={current.id}
            stat={stats[current.id]}
            keypad={keypad}
            onKeypad={setKeypad}
            onOutcome={onOutcome}
            onNext={onNext}
          />
        ))}
      <div className="pt-3 pb-[max(env(safe-area-inset-bottom),1rem)] text-center">
        <button
          type="button"
          onClick={() => finish(false)}
          className="text-sm text-ink-faint underline"
        >
          여기까지 하기
        </button>
      </div>
    </Screen>
  );
}

function CharList({
  title,
  ids,
  tone,
}: {
  title: string;
  ids: CardId[];
  tone: "miss" | "slow";
}) {
  if (ids.length === 0) return null;
  return (
    <div className="pt-2" data-drill-list={tone}>
      <p className="text-sm text-ink-faint">{title}</p>
      <p className="flex flex-wrap justify-center gap-3 pt-2">
        {ids.map((c) => (
          <span key={c} className="flex flex-col items-center">
            <Glyph
              className={cn("text-4xl", tone === "miss" ? "text-accent" : "")}
            >
              {cardChar(c)}
            </Glyph>
            <span className="text-xs text-ink-soft">
              {getSound(parseCardId(c).soundId).ko}
            </span>
          </span>
        ))}
      </p>
    </div>
  );
}
