"use client";

import { useEffect, useRef, useState } from "react";
import { type CardId, cardChar, getSound, parseCardId } from "@/lib/kana/data";
import {
  baseTargetMs,
  type DrillStat,
  goalMs,
  judgeTyping,
  speedOf,
  typedCard,
} from "@/lib/kana/drill";
import { romajiToKana } from "@/lib/kana/text";
import s from "./kana.module.css";
import {
  Correction,
  DrillSound,
  GoalBar,
  type ItemOutcome,
  SpeedFlash,
} from "./speed-drill-parts";
import { cn, SecondaryButton } from "./ui";

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

/**
 * 빠르게 쓰기 자판 한 문제: 소리를 듣고 로마자(또는 일본어 입력기)로 친다.
 * 맞는 글자가 되는 순간 맞음이라 확인 단추가 없다. 틀리면 정답을 보이고 한 번 더 치게 한다.
 * 입력 칸 안에서 스페이스를 누르면 소리를 다시 낸다(로마자에는 빈칸이 없다).
 */
export function KeysItem({
  id,
  stat,
  keypad,
  onKeypad,
  onOutcome,
  onNext,
}: {
  id: CardId;
  stat: DrillStat | undefined;
  keypad: boolean;
  onKeypad: (on: boolean) => void;
  /** 첫 시도의 결과(한 번만) */
  onOutcome: (o: ItemOutcome) => void;
  /** 다음 문제로 */
  onNext: () => void;
}) {
  const { script, soundId } = parseCardId(id);
  const target = cardChar(id);
  const sound = getSound(soundId);
  const base = baseTargetMs(id, "keys", 0);
  const [goal] = useState(() => goalMs(base, stat));
  const [startedAt] = useState(() => Date.now());
  const [raw, setRaw] = useState("");
  const [phase, setPhase] = useState<"answer" | "right" | "fix" | "fixed">(
    "answer",
  );
  const [took, setTook] = useState(0);
  const [shake, setShake] = useState(0);
  const [replay, setReplay] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const reported = useRef(false);

  useEffect(() => {
    if (!keypad) inputRef.current?.focus();
  }, [keypad]);

  const report = (o: Omit<ItemOutcome, "base" | "goal">) => {
    if (reported.current) return;
    reported.current = true;
    onOutcome({ ...o, base, goal });
  };

  // 맞힌 뒤·고쳐 친 뒤 잠깐 보이고 다음으로
  // biome-ignore lint/correctness/useExhaustiveDependencies: 단계가 바뀔 때만
  useEffect(() => {
    if (phase !== "right" && phase !== "fixed") return;
    const t = setTimeout(onNext, phase === "right" ? 450 : 700);
    return () => clearTimeout(t);
  }, [phase]);

  const wrong = (typed: string) => {
    report({
      correct: false,
      ms: Date.now() - startedAt,
      picked: typed ? typedCard(typed, script) : undefined,
    });
    setRaw("");
    setShake((n) => n + 1);
    setPhase("fix");
    setReplay((n) => n + 1);
  };

  const judge = (next: string, submit: boolean) => {
    if (phase !== "answer" && phase !== "fix") return;
    const v = judgeTyping(next, target, script, submit);
    if (v === "typing") return;
    if (v === "right") {
      if (phase === "answer") {
        const ms = Date.now() - startedAt;
        setTook(ms);
        report({ correct: true, ms });
        setPhase("right");
      } else setPhase("fixed");
      return;
    }
    if (phase === "answer") wrong(next);
    else {
      // 고쳐 치다 또 틀리면 지우고 다시
      setRaw("");
      setShake((n) => n + 1);
    }
  };

  const change = (next: string) => {
    setRaw(next);
    judge(next, false);
  };

  const press = (k: string) => {
    if (k === "⌫") setRaw((r) => r.slice(0, -1));
    else change(raw + k);
  };

  const done = phase === "right" || phase === "fixed";

  return (
    <div
      className="flex flex-1 flex-col gap-4 pt-2 lg:grid lg:grid-cols-2 lg:items-center lg:gap-10"
      data-drill-card={id}
      data-drill-phase={phase}
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-ink-soft">
          소리를 듣고 <b>{script === "hira" ? "히라가나" : "가타카나"}</b>로
          쳐요
        </p>
        <DrillSound id={id} play={replay} show={phase === "fix"} />
        {phase === "answer" && <GoalBar goal={goal} run={id} />}
        <div className="flex min-h-[8rem] items-center justify-center">
          {phase === "right" && (
            <SpeedFlash id={id} speed={speedOf(took, goal)} ms={took} />
          )}
          {(phase === "fix" || phase === "fixed") && (
            <Correction
              id={id}
              text={
                phase === "fixed"
                  ? "좋아요, 이 글자는 다음에 더 자주 나와요"
                  : `${sound.ko} · ${sound.input[0]} — 한 번 더 쳐 보세요`
              }
            />
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div
          key={shake}
          className={cn(
            "rounded-2xl border-2 bg-bg-sunken px-4 py-3",
            shake > 0 && phase !== "fixed" ? s.shake : "",
            done
              ? "border-good"
              : phase === "fix"
                ? "border-accent"
                : "border-line",
          )}
        >
          <input
            ref={inputRef}
            lang="ja"
            value={raw}
            readOnly={keypad || done}
            inputMode={keypad ? "none" : "text"}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            // biome-ignore lint/a11y/noAutofocus: 문제가 뜨자마자 쳐야 하는 놀이다
            autoFocus={!keypad}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                judge(raw, true);
              } else if (e.key === " ") {
                e.preventDefault();
                setReplay((n) => n + 1);
              }
            }}
            placeholder="로마자로 쳐요 (예: ka)"
            className="w-full bg-transparent text-2xl outline-none placeholder:text-base placeholder:text-ink-faint"
            aria-label="빠르게 쓰기 입력 칸"
          />
          {/[a-z]/i.test(raw) && (
            <p lang="ja" className="pt-1 text-xl text-accent">
              {romajiToKana(raw, script)}
            </p>
          )}
        </div>
        <p className="hidden text-xs text-ink-faint lg:block">
          스페이스: 소리 다시 · Enter: 내기
        </p>

        {keypad && (
          <div className="flex flex-col gap-1.5">
            {[...KEY_ROWS, "⌫"].map((row) => (
              <div key={row} className="flex justify-center gap-1.5">
                {[...row].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className={cn(
                      "h-11 flex-1 rounded-lg bg-bg-raised font-mono text-lg active:bg-accent-soft",
                      k === "⌫" && "max-w-24",
                    )}
                  >
                    {k}
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => onKeypad(!keypad)}
          className="text-sm text-ink-soft underline"
        >
          {keypad ? "기기 자판으로 치기" : "화면 로마자 버튼으로 치기"}
        </button>
        {phase === "answer" && (
          <SecondaryButton onClick={() => wrong("")}>
            모르겠어요 · 정답 보기
          </SecondaryButton>
        )}
      </div>
    </div>
  );
}
