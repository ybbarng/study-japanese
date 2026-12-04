"use client";

import { useState } from "react";
import { KeyHelp } from "@/components/keyboard/key-help";
import { cardChar, getSound, hasAudio, parseCardId } from "@/lib/kana/data";
import { hintFor } from "@/lib/kana/hints";
import {
  groupMisses,
  type PairGroup,
  pairQuestions,
  pairQueue,
} from "@/lib/kana/pairs";
import { useKanaStore } from "@/lib/kana/store";
import { FlowNext } from "./flow-next";
import { type QuizResult, QuizRunner } from "./quiz-runner";
import { Glyph, PrimaryButton, Screen, SoundButton } from "./ui";

/** 한 번에 연습할 묶음 수 */
const GROUPS_PER_SESSION = 2;

/**
 * 헷갈리는 짝(/kana/pairs): 닮은 글자를 나란히 놓고 가르는 곳을 짚은 뒤, 묶음 안에서만 고르는 문제를 푼다.
 * 학습자가 실제로 헷갈린 짝이 먼저 나온다.
 */
export function PairsSession() {
  const data = useKanaStore();
  const answer = useKanaStore((st) => st.answer);
  const recordPairs = useKanaStore((st) => st.recordPairs);
  const [groups] = useState<PairGroup[]>(() =>
    pairQueue(useKanaStore.getState(), Date.now()).slice(0, GROUPS_PER_SESSION),
  );
  const [gi, setGi] = useState(0);
  const [phase, setPhase] = useState<"look" | "quiz" | "done">("look");
  const [results, setResults] = useState<QuizResult[]>([]);
  const group = groups[gi];

  if (!group)
    return (
      <Screen title="헷갈리는 짝">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-ink-soft">
            닮은 글자 짝을 모두 배우면 열려요. 레슨을 몇 개 더 해 봐요.
          </p>
          <FlowNext finished="pairs" />
        </div>
      </Screen>
    );

  if (phase === "done") {
    const correct = results.reduce((n, r) => n + r.correct, 0);
    const total = results.reduce((n, r) => n + r.total, 0);
    return (
      <Screen title="헷갈리는 짝">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="text-5xl font-bold text-accent">
            {correct} / {total}
          </p>
          <h2 className="text-2xl font-bold">짝 연습 끝!</h2>
          <p lang="ja" className="text-2xl tracking-widest">
            {groups.map((g) => g.cards.map(cardChar).join("·")).join("  ")}
          </p>
          <FlowNext finished="pairs" />
        </div>
      </Screen>
    );
  }

  const misses = groupMisses(group, data);
  const compare = (
    <div
      className="grid gap-3"
      style={{
        gridTemplateColumns: `repeat(${group.cards.length}, minmax(0, 1fr))`,
      }}
    >
      {group.cards.map((c) => {
        const sound = getSound(parseCardId(c).soundId);
        return (
          <div
            key={c}
            className="flex flex-col items-center gap-2 rounded-2xl bg-bg-raised p-3 text-center"
            data-pair-card={c}
          >
            <Glyph className="text-7xl lg:text-8xl">{cardChar(c)}</Glyph>
            <p className="text-lg font-bold">
              {sound.ko}{" "}
              <span className="text-sm text-ink-soft">{sound.romaji}</span>
            </p>
            {hasAudio(sound.id) && <SoundButton soundId={sound.id} />}
            <p className="hidden text-xs text-ink-soft lg:block">
              {hintFor(c)}
            </p>
          </div>
        );
      })}
    </div>
  );

  return (
    <Screen
      title={`헷갈리는 짝 ${gi + 1}/${groups.length}`}
      aside={
        <KeyHelp
          items={[
            { key: "1~3", label: "보기 고르기" },
            { key: "Enter", label: "틀린 뒤 다음 문제" },
          ]}
        />
      }
      asideLabel="키보드"
    >
      {phase === "look" ? (
        <div className="flex flex-1 flex-col gap-5 pt-3">
          {misses > 0 && (
            <p className="rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">
              직접 {misses}번 헷갈렸던 짝이에요
            </p>
          )}
          {compare}
          <p className="rounded-2xl border border-line p-4 text-sm leading-relaxed">
            {group.tip}
          </p>
          <PrimaryButton onClick={() => setPhase("quiz")}>
            골라 보기
          </PrimaryButton>
        </div>
      ) : (
        <QuizRunner
          key={group.id}
          questions={pairQuestions(group, Math.random, (c) =>
            hasAudio(parseCardId(c).soundId),
          )}
          onAnswer={(id, ok, picked) => answer(id, ok, picked)}
          onDone={(r) => {
            recordPairs(group.id, group.cards, r.missed.length === 0);
            setResults((x) => [...x, r]);
            if (gi + 1 < groups.length) {
              setGi(gi + 1);
              setPhase("look");
            } else setPhase("done");
          }}
        />
      )}
    </Screen>
  );
}
