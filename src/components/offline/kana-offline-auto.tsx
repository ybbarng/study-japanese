"use client";

import { useEffect } from "react";
import { maybeSaveKana } from "@/lib/offline/kana-manager";

/** 첫 화면을 그린 뒤 이만큼 지나 한가할 때 받는다(가나 화면 첫 표시를 늦추지 않게) */
const DELAY_MS = 2000;

/**
 * 화면에 보이지 않는다. 가나 화면을 열면 가나 화면·소리·획 데이터·글꼴 조각을 저절로 받아 둔다
 * (kana-manager.ts). service worker가 늦게 화면을 맡으면 그때 다시 본다
 */
export function KanaOfflineAuto() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const idle =
          window.requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 0));
        idle(() => void maybeSaveKana());
      }, DELAY_MS);
    };
    schedule();
    navigator.serviceWorker?.addEventListener("controllerchange", schedule);
    window.addEventListener("online", schedule);
    return () => {
      clearTimeout(timer);
      navigator.serviceWorker?.removeEventListener(
        "controllerchange",
        schedule,
      );
      window.removeEventListener("online", schedule);
    };
  }, []);
  return null;
}
