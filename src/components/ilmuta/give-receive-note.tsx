"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import {
  CLOSENESS_LABEL,
  chooseGiveVerb,
  GIVE_EXAMPLES,
  GIVE_QUESTIONS,
  type GiveQuestion,
  type GiveVerb,
  pastForm,
} from "@/lib/ilmuta/give-receive";

/**
 * 51·52강 あげる·くれる 정리. 강사가 책 칼럼을 보라고 하는 대신, 세션이 강의 설명을 바탕으로 쓴 정리와
 * 지은 예문, 그리고 동사를 직접 골라 보는 연습을 둔다. 강의의 그 시각에 지금 하는 말 칸이 이리로 이끈다.
 */
export function GiveReceiveNote() {
  return (
    <section
      id="give-receive"
      aria-labelledby="give-receive-title"
      className="scroll-mt-28 rounded-2xl border border-line bg-bg-raised p-4 lg:scroll-mt-8 lg:p-6"
    >
      <h3 id="give-receive-title" className="text-lg font-bold">
        <span lang="ja" className="font-ja-serif">
          あげる
        </span>
        와{" "}
        <span lang="ja" className="font-ja-serif">
          くれる
        </span>{" "}
        정리
      </h3>
      <p className="mt-1 text-sm text-ink-soft">
        둘 다 우리말로는 &quot;주다&quot;입니다. 누가 누구에게 주는지,
        <strong className="text-ink"> 받는 쪽이 나에게 얼마나 가까운지</strong>
        로 고릅니다.
      </p>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <Rule
          title="나·내 쪽으로 오면 くれる"
          body="받는 사람이 나, 또는 내 가족·내 편이면 くれる. '(남이) 나에게 주다'라는 느낌입니다."
          sample="田中さんが わたしに くれた"
        />
        <Rule
          title="나·내 쪽에서 나가면 あげる"
          body="주는 사람이 나이면 받는 사람이 내 가족이어도 あげる. 내 쪽 사람이 남에게 줄 때도 あげる."
          sample="わたしが 弟に あげた"
        />
        <Rule
          title="남끼리는 누가 더 가까운가"
          body="둘 다 내가 아니면, 받는 사람이 주는 사람보다 나에게 가까울 때 くれる, 아니면 あげる. 둘 다 남이면 あげる."
          sample="先生が 妹に くれた"
        />
      </div>
      <p className="mt-3 text-xs text-ink-faint">
        주는 사람에는 は·が, 받는 사람에는 に를 붙입니다. 내가 남에게 줄 때는
        くれる를 쓰지 않습니다(×わたしが 田中さんに くれた).
      </p>

      <h4 className="mt-6 text-sm font-medium text-ink-faint">지은 예문</h4>
      <ul className="mt-2 grid gap-2 lg:grid-cols-2">
        {GIVE_EXAMPLES.map((e) => (
          <li key={e.ja} className="rounded-xl bg-bg-sunken px-3 py-2">
            <p lang="ja" className="font-ja-serif text-lg leading-snug">
              {e.ja}
            </p>
            <p lang="ja" className="text-xs text-ink-faint">
              {e.reading}
            </p>
            <p className="text-sm">{e.ko}</p>
            <p className="mt-1 text-xs text-accent">
              {CLOSENESS_LABEL[e.giver]} → {CLOSENESS_LABEL[e.receiver]} ·{" "}
              {e.why}
            </p>
          </li>
        ))}
      </ul>

      <h4 className="mt-6 text-sm font-medium text-ink-faint">
        골라 보기 · 빈칸에 들어갈 말
      </h4>
      <ol className="mt-2 grid gap-2 lg:grid-cols-2">
        {GIVE_QUESTIONS.map((q) => (
          <li key={q.ja}>
            <Question q={q} />
          </li>
        ))}
      </ol>
    </section>
  );
}

function Rule({
  title,
  body,
  sample,
}: {
  title: string;
  body: string;
  sample: string;
}) {
  return (
    <div className="rounded-xl bg-bg-sunken p-3">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-ink-soft">{body}</p>
      <p lang="ja" className="mt-2 font-ja-serif text-accent">
        {sample}
      </p>
    </div>
  );
}

function Question({ q }: { q: GiveQuestion }) {
  const [picked, setPicked] = useState<GiveVerb | null>(null);
  const answer = chooseGiveVerb(q.giver, q.receiver);
  const verbs: GiveVerb[] = ["あげる", "くれる"];
  return (
    <div className="rounded-xl bg-bg-sunken px-3 py-2" data-give-question>
      <p lang="ja" className="font-ja-serif text-lg">
        {picked ? q.ja.replace("＿＿", pastForm(answer)) : q.ja}
      </p>
      <p className="text-sm text-ink-soft">{q.ko}</p>
      <div className="mt-2 flex gap-2">
        {verbs.map((v) => (
          <button
            key={v}
            type="button"
            lang="ja"
            onClick={() => setPicked(v)}
            aria-pressed={picked === v}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              picked === null && "border-line hover:border-accent",
              picked !== null && v === answer && "border-good text-good",
              picked === v && v !== answer && "border-warn text-warn",
              picked !== null &&
                v !== answer &&
                picked !== v &&
                "border-line opacity-50",
            )}
          >
            {pastForm(v)}
          </button>
        ))}
      </div>
      {picked ? (
        <p
          className={cn(
            "mt-1 text-xs",
            picked === answer ? "text-good" : "text-warn",
          )}
        >
          {picked === answer ? "맞아요. " : `${pastForm(answer)}가 맞아요. `}
          {CLOSENESS_LABEL[q.giver]} → {CLOSENESS_LABEL[q.receiver]}
        </p>
      ) : null}
    </div>
  );
}
