"use client";

import { useState } from "react";

/**
 * 로그인 화면의 암호 칸. 오른쪽 눈 단추로 넣은 암호를 보였다 숨긴다(기본은 숨김).
 * 폰에서 긴 암호를 칠 때 틀린 글자를 직접 보고 고칠 수 있게
 */
export function PasswordField({
  invalid,
  describedBy,
}: {
  /** 방금 틀렸는지(입력 칸에 틀림을 알린다) */
  invalid: boolean;
  /** 칸 아래 안내 문구의 id */
  describedBy?: string;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        id="password"
        name="password"
        type={shown ? "text" : "password"}
        autoComplete="current-password"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        required
        placeholder="암호"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-14 w-full rounded-2xl border border-line bg-bg-raised pr-14 pl-5 text-lg text-ink outline-none placeholder:text-ink-faint focus:border-accent aria-invalid:border-accent"
      />
      <button
        type="button"
        aria-label={shown ? "암호 숨기기" : "암호 보기"}
        aria-pressed={shown}
        aria-controls="password"
        onClick={() => setShown((s) => !s)}
        className="absolute inset-y-0 right-1 my-auto flex size-12 items-center justify-center rounded-xl text-ink-faint hover:text-ink focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        <EyeIcon crossed={shown} />
      </button>
    </div>
  );
}

/** 지금 숨김이면 눈, 보이는 중이면 빗금 친 눈(누르면 될 일을 그린다) */
function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed ? <path d="M3 3l18 18" /> : null}
    </svg>
  );
}
