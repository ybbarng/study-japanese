"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { recordAnswer } from "@/lib/activity/record";
import type { StepPos } from "@/lib/kana/lesson-draft";
import type { Word } from "@/lib/kana/lessons";
import {
  kanaToRomaji,
  romajiToKana,
  sameKana,
  scriptOf,
} from "@/lib/kana/text";
import { showKeys, showKeysButton, type TypeHint } from "@/lib/kana/typing";
import s from "./kana.module.css";
import { cn, Glyph, PrimaryButton, SecondaryButton, wordTextSize } from "./ui";

const KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

export interface TypeResult {
  /** 처음 친 답이 맞은 낱말 수 */
  correct: number;
  total: number;
}

const HIDDEN_NOTE: Record<TypeHint, string> = {
  always: "",
  "after-miss": "철자를 떠올려 쳐 보세요 · 틀리면 칠 철자가 보여요",
  "on-request": "철자를 떠올려 쳐 보세요",
};

/**
 * 보여 준 낱말을 쳐 본다. 일본어 입력기(로마자 입력)로 쳐도 되고,
 * 입력기가 없으면 영문 자판이나 화면 로마자 버튼으로 쳐도 가나로 바꿔 준다.
 * 낱말마다 로마자 힌트 단계(`hints`)에 따라 칠 철자를 보이거나 숨긴다.
 */
export function TypeStep({
  words,
  hints,
  onDone,
  onProgress,
  start,
  onPos,
}: {
  words: Word[];
  /** 낱말마다 힌트 단계. 없으면 늘 보인다 */
  hints?: TypeHint[];
  onDone: (result: TypeResult) => void;
  onProgress: (f: number) => void;
  /** 멈췄던 낱말(lesson-draft.ts) */
  start?: StepPos;
  onPos?: (pos: StepPos) => void;
}) {
  const [i, setI] = useState(Math.min(start?.i ?? 0, words.length - 1));
  const [raw, setRaw] = useState("");
  const [keypad, setKeypad] = useState(false);
  const [state, setState] = useState<"typing" | "right" | "wrong">("typing");
  const [misses, setMisses] = useState(0);
  const [requested, setRequested] = useState(false);
  const [correct, setCorrect] = useState(start?.correct ?? 0);
  const inputRef = useRef<HTMLInputElement>(null);
  const word = words[i];
  const script = scriptOf(word.kana);
  const hint = hints?.[i] ?? "always";
  const keys = kanaToRomaji(word.kana, true);
  const keysShown = showKeys(hint, misses, requested);

  useEffect(() => onProgress(i / words.length), [i, words.length, onProgress]);

  // PC(마우스·키보드)에서는 낱말이 바뀔 때마다(i) 입력 칸에 바로 친다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 낱말이 바뀔 때마다 다시 맞춘다
  useEffect(() => {
    if (window.matchMedia?.("(pointer: fine)").matches)
      inputRef.current?.focus();
  }, [i]);

  const preview = romajiToKana(raw, script);
  const finalText = romajiToKana(raw, script, true);

  const advance = (gotIt: number) => {
    if (i + 1 >= words.length) {
      onDone({ correct: gotIt, total: words.length });
      return;
    }
    setI(i + 1);
    onPos?.({ i: i + 1, correct: gotIt });
    setRaw("");
    setMisses(0);
    setRequested(false);
    setState("typing");
  };

  const check = () => {
    if (state === "right") return;
    if (sameKana(finalText, word.kana)) {
      // 활동 기록: 낱말 하나를 다 친 때. 처음 친 답이 맞았는지·틀린 횟수·힌트 단계(낱말 글은 보내지 않는다)
      recordAnswer("kana", "type", misses === 0, { misses, hint });
      const gotIt = correct + (misses === 0 ? 1 : 0);
      setCorrect(gotIt);
      setState("right");
      setTimeout(() => advance(gotIt), 800);
    } else {
      setMisses(misses + 1);
      setState("wrong");
    }
  };

  const press = (k: string) => {
    setState("typing");
    if (k === "⌫") setRaw((r) => r.slice(0, -1));
    else setRaw((r) => r + k);
  };

  return (
    <div className="flex flex-1 flex-col">
      <p className="text-center text-sm text-ink-soft">
        보이는 낱말을 로마자로 쳐 보세요 · {i + 1} / {words.length}
      </p>
      <div
        key={i}
        className={cn(
          "flex flex-col items-center gap-2 py-6",
          s.enter,
          state === "right" && s.pop,
        )}
        data-type-word={word.kana}
        data-type-hint={hint}
      >
        <Glyph className={wordTextSize(word.kana)}>{word.kana}</Glyph>
        <p className="text-ink-soft">{word.meaning}</p>
        <div className="flex h-7 items-center text-sm text-ink-faint">
          {keysShown ? (
            <span
              className="font-mono text-lg tracking-wider text-ink-soft"
              data-type-keys
            >
              {keys}
            </span>
          ) : showKeysButton(hint, misses, requested) ? (
            <button
              type="button"
              onClick={() => setRequested(true)}
              className="underline"
            >
              칠 철자 보기
            </button>
          ) : (
            HIDDEN_NOTE[hint]
          )}
        </div>
      </div>

      <div
        className={cn(
          "rounded-2xl border-2 bg-bg-sunken px-4 py-3",
          state === "wrong"
            ? cn("border-accent", s.shake)
            : state === "right"
              ? "border-good"
              : "border-line",
        )}
      >
        <input
          ref={inputRef}
          lang="ja"
          value={raw}
          readOnly={keypad}
          inputMode={keypad ? "none" : "text"}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => {
            setRaw(e.target.value);
            setState("typing");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) check();
          }}
          placeholder="여기에 입력"
          className="w-full bg-transparent text-2xl outline-none placeholder:text-ink-faint"
          aria-label="입력 칸"
        />
        {/[a-z]/i.test(raw) && (
          <p lang="ja" className="pt-1 text-xl text-accent">
            {preview}
          </p>
        )}
      </div>
      <p className="h-6 pt-1 text-sm text-accent">
        {state === "wrong" && "다시 한번 확인해 보세요"}
        {state === "right" && <span className="text-good">맞았어요!</span>}
      </p>

      {keypad && (
        <div className="flex flex-col gap-1.5 pt-1">
          {[...KEY_ROWS, "-⌫"].map((row) => (
            <div key={row} className="flex justify-center gap-1.5">
              {[...row].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => press(k)}
                  className={cn(
                    "h-11 flex-1 rounded-lg bg-bg-raised font-mono text-lg active:bg-accent-soft",
                    (k === "⌫" || k === "-") && "max-w-24",
                  )}
                >
                  {k}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="mt-auto flex flex-col gap-3 pt-4">
        <button
          type="button"
          onClick={() => {
            setKeypad(!keypad);
            if (keypad) inputRef.current?.focus();
          }}
          className="text-sm text-ink-soft underline"
        >
          {keypad ? "폰 자판으로 치기" : "입력기가 없어요 · 화면 로마자 버튼"}
        </button>
        <Link
          href="/ime"
          className="text-center text-xs text-ink-faint underline"
        >
          일본어 입력기 켜는 법
        </Link>
        <div className="flex gap-3">
          <SecondaryButton
            className="w-28 shrink-0"
            onClick={() => advance(correct)}
          >
            넘기기
          </SecondaryButton>
          <PrimaryButton onClick={check} disabled={raw.trim() === ""}>
            확인
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
