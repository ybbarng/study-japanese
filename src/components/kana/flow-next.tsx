"use client";

import Link from "next/link";
import { useState } from "react";
import { afterStep, type FlowStepId } from "@/lib/kana/daily";
import { useKanaStore } from "@/lib/kana/store";
import { PrimaryButton, SecondaryButton } from "./ui";

/**
 * 오늘 할 것 한 단계를 끝낸 화면의 아래 단추: 남은 단계가 있으면 그리로, 없으면 가나 홈.
 * 학습자가 다음에 무엇을 할지 고르지 않아도 하루 몫이 이어진다.
 */
export function FlowNext({ finished }: { finished: FlowStepId }) {
  const data = useKanaStore();
  const [now] = useState(() => Date.now());
  const next = afterStep(data, now, finished);
  return (
    <div className="flex w-full flex-col gap-3 pt-6">
      {next ? (
        <Link href={next.href} className="block">
          <PrimaryButton tabIndex={-1}>
            {/* 단계 이름이 길어도 폰에서 가장자리에 붙지 않게 두 줄로 */}
            <span className="block">오늘 할 것 이어서 →</span>
            <span className="block px-2 text-sm font-normal opacity-85">
              {next.title}
            </span>
          </PrimaryButton>
        </Link>
      ) : (
        <p className="text-center text-sm text-good">오늘 할 것을 다 했어요</p>
      )}
      <Link href="/kana" className="block">
        <SecondaryButton tabIndex={-1}>가나 홈</SecondaryButton>
      </Link>
    </div>
  );
}
