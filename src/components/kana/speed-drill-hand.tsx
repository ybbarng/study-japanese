"use client";

import { useEffect, useRef, useState } from "react";
import {
  InkCanvas,
  type InkHandle,
  toLayoutUnits,
} from "@/components/writing/ink-canvas";
import { StrokeGuide } from "@/components/writing/stroke-guide";
import { useStrokeLayout } from "@/components/writing/use-stroke-layout";
import { WriteBox } from "@/components/writing/write-box";
import { type CardId, cardChar, getSound, parseCardId } from "@/lib/kana/data";
import {
  baseTargetMs,
  type DrillStat,
  goalMs,
  HAND_MISS_LIMIT,
  handCorrect,
  speedOf,
} from "@/lib/kana/drill";
import { strokeFeedback } from "@/lib/writing/practice";
import { judgeFreeStroke, judgeStroke } from "@/lib/writing/stroke-check";
import {
  Correction,
  DrillSound,
  GoalBar,
  type ItemOutcome,
  SpeedFlash,
} from "./speed-drill-parts";
import { cn, SecondaryButton } from "./ui";

/**
 * 빠르게 쓰기 손 쓰기 한 문제: 본보기 없이 소리만 듣고 쓴다(채점은 소리 듣고 쓰기와 같은 획마다 채점).
 * 획 데이터가 붙은 때부터 시간을 잰다(받는 시간을 학습자 시간으로 세지 않게).
 * 한두 획 삐끗하면 그 획만 지우고 다시 긋는다. 세 번째로 틀리거나 "모르겠어요"를 누르면 틀림으로 적고
 * 흐린 본보기를 띄워 한 번 따라 쓰게 한다.
 */
export function HandItem({
  id,
  stat,
  onOutcome,
  onNext,
}: {
  id: CardId;
  stat: DrillStat | undefined;
  onOutcome: (o: ItemOutcome) => void;
  onNext: () => void;
}) {
  const { script, soundId } = parseCardId(id);
  const sound = getSound(soundId);
  const char = cardChar(id);
  const guide = useStrokeLayout(char);
  const ink = useRef<InkHandle>(null);
  const total = guide.layout?.strokes.length ?? 0;
  const base = baseTargetMs(id, "hand", total);
  // 문제를 낼 때의 기록으로 목표를 정한다(답을 적으면 기록이 바뀌어도 이 문제의 목표는 그대로)
  const [stat0] = useState(stat);
  const goal = goalMs(base, stat0);
  const startedAt = useRef<number | null>(null);
  const reported = useRef(false);
  const [done, setDone] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [phase, setPhase] = useState<"answer" | "right" | "fix" | "fixed">(
    "answer",
  );
  const [took, setTook] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [replay, setReplay] = useState(0);

  useEffect(() => {
    if (guide.layout && startedAt.current === null) {
      startedAt.current = Date.now();
      setReplay((n) => n + 1);
    }
  }, [guide.layout]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만
  useEffect(() => {
    if (phase !== "right" && phase !== "fixed") return;
    const t = setTimeout(onNext, phase === "right" ? 500 : 700);
    return () => clearTimeout(t);
  }, [phase]);

  // PC: 스페이스로 소리 다시
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " " && !e.repeat) {
        e.preventDefault();
        setReplay((n) => n + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const elapsed = () => Date.now() - (startedAt.current ?? Date.now());

  const report = (correct: boolean) => {
    if (reported.current) return;
    reported.current = true;
    onOutcome({ correct, ms: elapsed(), base, goal });
  };

  const giveUp = () => {
    report(false);
    setPhase("fix");
    setDone(0);
    setFeedback(null);
    ink.current?.clear();
    setReplay((n) => n + 1);
  };

  const onStroke = () => {
    const layout = guide.layout;
    const pad = ink.current;
    const box = pad?.box();
    if (!layout || !box || phase === "right" || phase === "fixed") return;
    const written = toLayoutUnits(pad?.strokes() ?? [], box, layout.size);
    const v =
      phase === "fix"
        ? judgeStroke(written[done], guide.points, done, layout.size)
        : judgeFreeStroke(written, guide.points, layout.size);
    const f = strokeFeedback(v, done, total);
    if (!f.ok) {
      ink.current?.removeLast();
      setFeedback(f.text);
      if (phase === "answer") {
        const m = mistakes + 1;
        setMistakes(m);
        if (!handCorrect(m, false)) giveUp();
      }
      return;
    }
    setFeedback(null);
    const next = done + 1;
    setDone(next);
    if (next < total) return;
    if (phase === "answer") {
      const ms = elapsed();
      setTook(ms);
      report(true);
      setPhase("right");
    } else setPhase("fixed");
  };

  const showGhost = phase === "fix" || phase === "fixed";

  return (
    <div
      className="flex flex-1 flex-col gap-3 pt-2 lg:grid lg:grid-cols-2 lg:items-center lg:gap-10"
      data-drill-card={id}
      data-drill-phase={phase}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-ink-soft">
          소리를 듣고 <b>{script === "hira" ? "히라가나" : "가타카나"}</b>로
          써요
        </p>
        <DrillSound id={id} play={replay} />
        {phase === "answer" && guide.layout && <GoalBar goal={goal} run={id} />}
        <div className="flex min-h-[6rem] items-center justify-center lg:min-h-[8rem]">
          {phase === "right" && (
            <SpeedFlash id={id} speed={speedOf(took, goal)} ms={took} />
          )}
          {(phase === "fix" || phase === "fixed") && (
            <Correction
              id={id}
              text={
                phase === "fixed"
                  ? "좋아요, 이 글자는 다음에 더 자주 나와요"
                  : `${sound.ko} · ${sound.romaji} — 흐린 본보기를 따라 한 번 더 써요`
              }
            />
          )}
        </div>
        <p
          aria-live="polite"
          className={cn(
            "min-h-[1.25rem] text-sm",
            feedback ? "text-accent" : "text-ink-faint",
          )}
        >
          {phase === "answer"
            ? (feedback ??
              (mistakes > 0
                ? `고쳐 쓴 획 ${mistakes} / ${HAND_MISS_LIMIT}`
                : "빈 칸에 획순대로 빠르게"))
            : ""}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <WriteBox className="max-w-[20rem] lg:max-w-[min(28rem,calc(100dvh-18rem-var(--bar,0px)))]">
          {guide.layout ? (
            <div className="absolute inset-0 text-ink">
              <StrokeGuide
                layout={guide.layout}
                ghost={showGhost ? 0.18 : 0}
                next={phase === "fix" ? done : null}
              />
            </div>
          ) : null}
          <InkCanvas
            ref={ink}
            label="빠르게 쓰기 칸"
            disabled={!guide.layout || phase === "right" || phase === "fixed"}
            resetKey={`${id}:${showGhost}`}
            onStroke={onStroke}
          />
        </WriteBox>
        {phase === "answer" && (
          <SecondaryButton onClick={giveUp} disabled={!guide.layout}>
            모르겠어요 · 글자 보기
          </SecondaryButton>
        )}
      </div>
    </div>
  );
}
