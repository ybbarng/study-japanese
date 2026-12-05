"use client";

import { useEffect, useState } from "react";
import {
  INSTALL_HINT_DISMISSED_KEY,
  type InstallPlatform,
  installHint,
} from "@/lib/shell/install-hint";

const HOW: Record<Exclude<InstallPlatform, "other">, string> = {
  android: "Chrome 오른쪽 위 ⋮ → “홈 화면에 추가”(또는 “앱 설치”)",
  ios: "Safari 아래 공유 단추 → “홈 화면에 추가”",
};

function readDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_HINT_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function isInstalled(): boolean {
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return (
    standalone ||
    matchMedia("(display-mode: standalone)").matches ||
    matchMedia("(display-mode: fullscreen)").matches
  );
}

/** 폰 브라우저로 열었을 때만 짧게 보이는 설치 안내. 설치한 앱·PC에서는 보이지 않고, 닫으면 기억한다 */
export function InstallHint() {
  // undefined: 아직 판정 전(서버 화면·첫 그림), null: 보이지 않음
  const [platform, setPlatform] = useState<InstallPlatform | null | undefined>(
    undefined,
  );

  useEffect(() => {
    setPlatform(
      installHint({
        installed: isInstalled(),
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints,
        dismissed: readDismissed(),
      }),
    );
  }, []);

  if (platform === undefined) return null;
  // 판정을 마쳤고 보이지 않음: 시험이 "아직 판정 전"과 가를 수 있게 숨은 표시만 둔다
  if (platform === null || platform === "other")
    return <span hidden data-install-hint="none" />;

  const close = () => {
    try {
      localStorage.setItem(INSTALL_HINT_DISMISSED_KEY, "1");
    } catch {
      // 저장할 수 없는 브라우저(사생활 보호 창)면 이번만 닫는다
    }
    setPlatform(null);
  };

  return (
    <aside
      aria-label="홈 화면에 설치"
      className="flex items-start gap-3 rounded-2xl bg-bg-raised px-4 py-3 text-sm"
    >
      <p className="min-w-0 flex-1">
        <span className="font-medium">홈 화면에 설치하면</span> 앱처럼 열리고
        잠금 화면에서 재생을 조작할 수 있어요.
        <span className="mt-1 block text-xs text-ink-soft">
          {HOW[platform]}
        </span>
      </p>
      <button
        type="button"
        onClick={close}
        aria-label="설치 안내 닫기"
        className="-m-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-faint active:bg-bg-sunken"
      >
        ✕
      </button>
    </aside>
  );
}
