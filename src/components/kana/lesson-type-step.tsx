"use client";

import { useMemo, useState } from "react";
import type { StepPos } from "@/lib/kana/lesson-draft";
import { LESSONS, type Lesson } from "@/lib/kana/lessons";
import type { Rng } from "@/lib/kana/quiz";
import {
  pickTypeWords,
  rulesBefore,
  rulesOfLesson,
  type TypeHint,
  type TypingRule,
  typeHintFor,
  usesRule,
} from "@/lib/kana/typing";
import s from "./kana.module.css";
import { type TypeResult, TypeStep } from "./type-step";
import { cn, PrimaryButton } from "./ui";

const HINT_TEXT: Record<TypeHint, string> = {
  always: "로마자 힌트: 칠 철자가 처음부터 보여요(1주).",
  "after-miss":
    "로마자 힌트: 철자를 먼저 떠올려 쳐 보고, 틀리면 칠 철자가 보여요(2주). 오늘 새 규칙을 쓰는 낱말은 처음부터 보여요.",
  "on-request":
    "로마자 힌트: 철자를 떠올려 쳐요. 틀리면 '칠 철자 보기' 단추가 나와요(3주부터). 오늘 새 규칙을 쓰는 낱말은 틀리면 철자가 보여요.",
};

/**
 * 하루 레슨의 "입력" 단계: 첫 화면에서 그날 새로 배우는 입력 규칙(nn·っ·요음·ー 등)을 보이고,
 * 그날 배운 글자로 된 레슨 낱말 몇 개를 로마자로 쳐서 가나로 만든다.
 */
export function LessonTypeStep({
  lesson,
  day,
  rng,
  onProgress,
  onDone,
  start,
  onPos,
}: {
  lesson: Lesson;
  /** 과정의 날(1~25). 힌트를 줄이는 기준 */
  day: number;
  onProgress: (f: number) => void;
  onDone: (result: TypeResult) => void;
  /** 낱말을 고르는 난수. 이어 할 때 같은 낱말이 나오게 레슨 씨앗으로 만든 것을 준다 */
  rng: Rng;
  /** 멈췄던 낱말(lesson-draft.ts). 있으면 규칙 화면을 건너뛴다 */
  start?: StepPos;
  onPos?: (pos: StepPos) => void;
}) {
  const [phase, setPhase] = useState<"rules" | "typing">(
    start ? "typing" : "rules",
  );
  const [words] = useState(() => pickTypeWords(lesson, rng));
  const rules = useMemo(() => rulesOfLesson(lesson), [lesson]);
  const earlier = useMemo(() => rulesBefore(LESSONS, lesson.id), [lesson.id]);
  const hints = useMemo(
    () =>
      words.map((w) =>
        typeHintFor(
          day,
          rules.some((r) => usesRule(w.kana, r)),
        ),
      ),
    [words, rules, day],
  );

  if (phase === "typing")
    return (
      <TypeStep
        words={words}
        hints={hints}
        onProgress={onProgress}
        onDone={onDone}
        start={start}
        onPos={onPos}
      />
    );

  return (
    <div className={cn("flex flex-1 flex-col gap-4", s.enter)} data-type-rules>
      <div className="text-center">
        <h2 className="text-xl font-bold">입력 · 로마자로 가나 치기</h2>
        <p className="pt-1 text-sm text-ink-soft">
          주말에 문장을 쓸 때는 폰·컴퓨터의 일본어 입력기에 로마자를 쳐서 가나를
          만들어요. 오늘 배운 글자로 된 낱말 {words.length}개를 쳐 봐요.
        </p>
      </div>

      {rules.length > 0 ? (
        rules.map((r) => <RuleCard key={r.id} rule={r} />)
      ) : (
        <p className="rounded-2xl bg-bg-raised px-4 py-3 text-sm text-ink-soft">
          오늘은 새 입력 규칙이 없어요. 오늘 글자도 소리대로 자음 + 모음으로
          쳐요.
        </p>
      )}

      <p className="text-sm text-ink-faint">
        {HINT_TEXT[typeHintFor(day, false)]}
      </p>

      {earlier.length > 0 && (
        <details className="rounded-2xl border border-line px-4 py-2 text-sm">
          <summary className="cursor-pointer text-ink-soft">
            지난 입력 규칙 다시 보기 ({earlier.length})
          </summary>
          <ul className="space-y-2 pt-2">
            {earlier.map((r) => (
              <li key={r.id}>
                <span className="font-bold">{r.title}</span>{" "}
                <Examples rule={r} />
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-auto pt-2">
        <PrimaryButton
          onClick={() => {
            setPhase("typing");
            onPos?.({ i: 0 });
          }}
        >
          쳐 보기
        </PrimaryButton>
      </div>
    </div>
  );
}

function RuleCard({ rule }: { rule: TypingRule }) {
  return (
    <section
      className="rounded-2xl bg-bg-raised px-4 py-3"
      data-type-rule={rule.id}
    >
      <h3 className="font-bold">{rule.title}</h3>
      <p className="pt-1 text-sm text-ink-soft">{rule.body}</p>
      <div className="pt-2">
        <Examples rule={rule} />
      </div>
    </section>
  );
}

function Examples({ rule }: { rule: TypingRule }) {
  return (
    <span className="inline-flex flex-wrap gap-x-4 gap-y-1">
      {rule.examples.map((ex) => (
        <span
          key={`${ex.keys}-${ex.kana}`}
          className={cn(
            "inline-flex items-center gap-1.5",
            ex.wrong && "text-ink-faint",
          )}
        >
          <kbd className="rounded border border-line px-1.5 font-mono">
            {ex.keys}
          </kbd>
          <span aria-hidden>→</span>
          <span lang="ja" className={cn("text-lg", ex.wrong && "line-through")}>
            {ex.kana}
          </span>
          {ex.wrong && <span className="text-xs">(다른 글자가 돼요)</span>}
        </span>
      ))}
    </span>
  );
}
