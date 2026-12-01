import type { ReactNode } from "react";
import { KanaOfflineAuto } from "@/components/offline/kana-offline-auto";

/** 가나 화면 공통: 열면 가나 화면을 저절로 받아 둔다(끊긴 곳에서도 가나 복습·써 보기) */
export default function KanaLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <KanaOfflineAuto />
    </>
  );
}
