"use client";

import Link from "next/link";
import { useIsAdmin } from "@/lib/auth/client";

// 폰에는 왼쪽 탐색이 없으므로, 탐색에만 있던 자리(낱말 사전)도 여기서 닿게 한다.
const TOOLS = [
  {
    href: "/buzz",
    label: "버즈챌린지",
    sub: "분기 목표 진도와 인증",
  },
  {
    href: "/stats",
    label: "통계",
    sub: "공부한 날·시간대·강의·가나 기록",
  },
  {
    href: "/words",
    label: "낱말 사전",
    sub: "배운 낱말을 찾고 예문 듣기",
  },
  { href: "/songs", label: "노래로 배우기", sub: "외워 부르는 노래의 낱말" },
  { href: "/kana/write", label: "써 보기", sub: "가나를 획순대로 따라 쓰기" },
  {
    href: "/ime",
    label: "일본어 입력기 켜는 법",
    sub: "폰·맥에서 일본어 치기",
  },
  { href: "/offline", label: "받아 둔 강", sub: "데이터 없이 걸으며 듣기" },
  { href: "/lab/player", label: "재생 시험", sub: "잠금 화면 조작 확인" },
];

/** 아래 "도구" 묶음 */
export function Tools() {
  const isAdmin = useIsAdmin();
  return (
    <section aria-label="도구">
      <h2 className="pb-2 text-sm text-ink-faint">도구</h2>
      {/* 폰 띠(max-w-md)와 PC 곁칸 모두 좁아서 네 칸이면 이름이 세 줄로 꺾인다. 언제나 두 칸 */}
      <ul className="grid grid-cols-2 gap-2">
        {TOOLS.map((t, i) => (
          // 앞 두 칸(버즈챌린지·통계)은 두 칸 너비로: 내 기록을 보는 곳이고, 나머지 여섯 칸이 빈자리 없이 맞는다
          <li key={t.href} className={i < 2 ? "col-span-2" : undefined}>
            <Link
              href={t.href}
              className="block h-full rounded-2xl bg-bg-raised p-3 active:bg-bg-sunken"
            >
              <span className="block text-sm font-medium">{t.label}</span>
              <span className="mt-1 block text-xs text-ink-faint">{t.sub}</span>
            </Link>
          </li>
        ))}
        {/* 폰에는 왼쪽 탐색의 설정 자리가 없어 여기서 닿게 한다(로그아웃도 설정 화면에 있다). PC는 탐색에 있다 */}
        {isAdmin && (
          <li className="col-span-2 lg:hidden">
            <Link
              href="/settings"
              className="block h-full rounded-2xl bg-bg-raised p-3 active:bg-bg-sunken"
            >
              <span className="block text-sm font-medium">설정</span>
              <span className="mt-1 block text-xs text-ink-faint">
                자료 공개·로그아웃
              </span>
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
