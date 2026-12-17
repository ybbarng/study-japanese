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
import { pickDictation } from "@/lib/kana/maintain";
import { useKanaStore } from "@/lib/kana/store";
import { strokeFeedback } from "@/lib/writing/practice";
import { judgeFreeStroke, judgeStroke } from "@/lib/writing/stroke-check";
import { FlowNext } from "./flow-next";
import s from "./kana.module.css";
import {
  cn,
  Glyph,
  PrimaryButton,
  Screen,
  SecondaryButton,
  SoundButton,
} from "./ui";

/**
 * 소리 듣고 쓰기(/kana/dictation): 소리만 듣고 본보기 없이 글자를 써서 꺼낸다(가장 어려운 방향).
 * 획마다 순서·방향·모양을 채점하고, 막히면 "글자 보기"로 본보기를 띄워 따라 쓴다(그 글자는 틀린 것으로 적는다).
 */
export function DictationSession() {
  const [items] = useState<CardId[]>(() =>
    pickDictation(useKanaStore.getState()),
  );
  const [i, setI] = useState(0);
  const [scores, setScores] = useState<boolean[]>([]);
  const markDone = useKanaStore((st) => st.markDone);

  if (items.length === 0)
    return (
      <Screen title="소리 듣고 쓰기">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-ink-soft">글자를 몇 자 배우면 열려요.</p>
          <FlowNext finished="dictation" />
        </div>
      </Screen>
    );

  if (i >= items.length) {
    const ok = scores.filter(Boolean).length;
    return (
      <Screen title="소리 듣고 쓰기">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className={cn("text-5xl font-bold text-accent", s.pop)}>
            {ok} / {items.length}
          </p>
          <h2 className="text-2xl font-bold">받아쓰기 끝!</h2>
          <p lang="ja" className="text-3xl tracking-widest">
            {items.map((c, k) => (
              <span key={c} className={scores[k] ? "text-good" : "text-accent"}>
                {cardChar(c)}
              </span>
            ))}
          </p>
          <FlowNext finished="dictation" />
        </div>
      </Screen>
    );
  }

  return (
    <Screen progress={i / items.length}>
      <DictationItem
        key={items[i]}
        id={items[i]}
        position={`${i + 1} / ${items.length}`}
        onNext={(ok) => {
          const next = [...scores, ok];
          setScores(next);
          if (i + 1 >= items.length) markDone("dictation");
          setI(i + 1);
        }}
      />
    </Screen>
  );
}

function DictationItem({
  id,
  position,
  onNext,
}: {
  id: CardId;
  position: string;
  onNext: (ok: boolean) => void;
}) {
  const { script, soundId } = parseCardId(id);
  const sound = getSound(soundId);
  const char = cardChar(id);
  const guide = useStrokeLayout(char);
  const ink = useRef<InkHandle>(null);
  const answer = useKanaStore((st) => st.answer);
  const recordWrite = useKanaStore((st) => st.recordWrite);
  const [done, setDone] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showText, setShowText] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const total = guide.layout?.strokes.length ?? 0;
  const complete = total > 0 && done >= total;
  const recorded = useRef(false);

  useEffect(() => {
    if (!complete || recorded.current) return;
    recorded.current = true;
    const ok = mistakes === 0 && !revealed;
    answer(id, ok);
    recordWrite(id, ok);
  }, [complete, mistakes, revealed, id, answer, recordWrite]);

  const onStroke = () => {
    const layout = guide.layout;
    const pad = ink.current;
    const box = pad?.box();
    if (!layout || !box || complete) return;
    const written = toLayoutUnits(pad?.strokes() ?? [], box, layout.size);
    const v = revealed
      ? judgeStroke(written[done], guide.points, done, layout.size)
      : judgeFreeStroke(written, guide.points, layout.size);
    const f = strokeFeedback(v, done, total);
    setFeedback(f);
    if (!f.ok) {
      ink.current?.removeLast();
      setMistakes((m) => m + 1);
      return;
    }
    setDone(done + 1);
  };

  const reveal = () => {
    setRevealed(true);
    ink.current?.clear();
    setDone(0);
    setFeedback(null);
  };

  return (
    <div className="flex flex-1 flex-col gap-4 pt-2 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-ink-faint">{position}</p>
        <p className="text-sm text-ink-soft">
          소리를 듣고 <b>{script === "hira" ? "히라가나" : "가타카나"}</b>로
          써요
        </p>
        <SoundButton
          soundId={soundId}
          autoPlay
          size="lg"
          onUnavailable={() => setShowText(true)}
        />
        {showText || complete || revealed ? (
          <p className="text-2xl font-bold">
            {sound.ko}{" "}
            <span className="text-base text-ink-soft">{sound.romaji}</span>
          </p>
        ) : (
          <button
            type="button"
            onClick={() => setShowText(true)}
            className="text-sm text-ink-faint underline"
          >
            글로 보기
          </button>
        )}
        {complete && (
          <div className={cn("flex flex-col items-center gap-1", s.pop)}>
            <Glyph className="text-7xl text-good">{char}</Glyph>
            <p className="text-sm text-ink-soft">
              {mistakes === 0 && !revealed
                ? "혼자 떠올려 썼어요!"
                : revealed
                  ? "본보기를 보고 썼어요. 이 글자는 복습에 먼저 나와요"
                  : `틀린 획 ${mistakes}번을 고쳐 썼어요. 복습에 먼저 나와요`}
            </p>
          </div>
        )}
        <p
          aria-live="polite"
          className={cn(
            "min-h-[1.5rem] text-sm",
            feedback
              ? feedback.ok
                ? "text-good"
                : "text-accent"
              : "text-ink-faint",
          )}
        >
          {complete ? "" : (feedback?.text ?? "빈 칸에 획순대로 써요")}
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <WriteBox className="max-w-[22rem] lg:max-w-[min(30rem,calc(100dvh-16rem-var(--bar,0px)))]">
          {guide.layout ? (
            <div className="absolute inset-0 text-ink">
              <StrokeGuide
                layout={guide.layout}
                ghost={revealed ? 0.18 : 0}
                next={revealed && !complete ? done : null}
              />
            </div>
          ) : null}
          <InkCanvas
            ref={ink}
            label="받아쓰기 칸"
            disabled={complete || !guide.layout}
            resetKey={`${id}:${revealed}`}
            onStroke={onStroke}
          />
        </WriteBox>
        {complete ? (
          <PrimaryButton onClick={() => onNext(mistakes === 0 && !revealed)}>
            다음 →
          </PrimaryButton>
        ) : (
          <SecondaryButton onClick={reveal} disabled={revealed}>
            {revealed ? "본보기를 따라 써요" : "모르겠어요 · 글자 보기"}
          </SecondaryButton>
        )}
      </div>
    </div>
  );
}
