"use client";

import { useState } from "react";
import { playWord } from "@/components/kana/audio";
import { useChoiceKeys } from "@/components/keyboard/key-input";
import { recordAnswer } from "@/lib/activity/record";
import { cn } from "@/lib/cn";
import {
  type ContextReadQuestion,
  type ContextWord,
  makeContextRead,
} from "@/lib/kana/context-read";
import { useKanaHydrated, useKanaStore } from "@/lib/kana/store";

/**
 * 강 화면 단어 단계 끝의 "가나로 읽기": 이 강 낱말의 읽는 법(가나)만 보이고 한글 소리 넷 가운데 고른다.
 * 강의를 듣는 1분기 내내 가나를 맥락에서 꺼내 쓰게 한다. 끝내면 가나 홈의 오늘 할 것에 끝낸 것으로 적힌다.
 */
export function KanaReadPractice({ words }: { words: readonly ContextWord[] }) {
  const markDone = useKanaStore((st) => st.markDone);
  const hydrated = useKanaHydrated();
  const [questions, setQuestions] = useState<ContextReadQuestion[] | null>(
    null,
  );
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const available = makeContextRead(words, () => 0.5).length;
  const q = questions?.[i];
  const finished = questions !== null && i >= questions.length;

  const pick = (c: string) => {
    if (!q || picked) return;
    setPicked(c);
    const ok = c === q.answer;
    if (ok) setCorrect((n) => n + 1);
    // 낱말 글은 보내지 않는다(맞고 틀림·걸린 시간만)
    recordAnswer("ilmuta", "kana-read", ok);
    void playWord(q.kana);
  };
  const next = () => {
    if (!questions) return;
    if (i + 1 >= questions.length) markDone("lecture");
    setI(i + 1);
    setPicked(null);
  };

  useChoiceKeys(
    q?.choices.length ?? 0,
    (k) => {
      const c = q?.choices[k];
      if (c) pick(c);
    },
    !!q && !picked,
  );

  // 가나 기록을 읽어 오기 전에 적으면 빈 상태로 덮어쓴다. 읽어 온 뒤에만 보인다
  if (available === 0 || !hydrated) return null;

  return (
    <section
      aria-label="가나로 읽기"
      className="space-y-3 rounded-3xl border border-line p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold">가나로 읽기</h3>
        <span className="text-xs text-ink-faint">
          이 강 낱말 {available}개 · 한자·뜻 없이 가나만 보고
        </span>
      </div>
      {questions === null ? (
        <button
          type="button"
          onClick={() => setQuestions(makeContextRead(words, Math.random))}
          className="h-12 w-full rounded-2xl bg-accent font-bold text-white"
        >
          가나로 읽어 보기
        </button>
      ) : finished ? (
        <div className="space-y-3 text-center">
          <p className="text-2xl font-bold text-accent">
            {correct} / {questions.length}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuestions(makeContextRead(words, Math.random));
              setI(0);
              setCorrect(0);
            }}
            className="text-sm text-ink-soft underline"
          >
            한 번 더
          </button>
        </div>
      ) : q ? (
        <div className="space-y-4" data-kana-read={i}>
          <p className="text-center text-xs text-ink-faint">
            {i + 1} / {questions.length} · 어떻게 읽을까요?
          </p>
          <p lang="ja" className="text-center font-ja-serif text-5xl font-bold">
            {q.kana}
          </p>
          <p
            className={cn(
              "text-center text-sm text-ink-soft",
              picked ? "visible" : "invisible",
            )}
          >
            {q.word.ja !== q.kana && (
              <>
                <span lang="ja">{q.word.ja}</span> ·{" "}
              </>
            )}
            {q.word.ko}
          </p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {q.choices.map((c, k) => (
              <button
                key={c}
                type="button"
                onClick={() => pick(c)}
                className={cn(
                  "relative h-14 rounded-2xl border-2 border-transparent bg-bg-raised text-lg font-bold",
                  picked && c === q.answer && "border-good bg-good/15",
                  picked &&
                    c === picked &&
                    c !== q.answer &&
                    "border-accent bg-accent-soft",
                  picked && c !== picked && c !== q.answer && "opacity-40",
                )}
              >
                <kbd
                  aria-hidden
                  className="absolute top-1 left-2 hidden text-xs text-ink-faint lg:block"
                >
                  {k + 1}
                </kbd>
                {c}
              </button>
            ))}
          </div>
          {picked && (
            <button
              type="button"
              onClick={next}
              className="h-12 w-full rounded-2xl bg-accent font-bold text-white"
            >
              {i + 1 >= questions.length ? "끝" : "다음"}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
