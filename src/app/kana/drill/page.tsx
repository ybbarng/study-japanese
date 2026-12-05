import type { Metadata } from "next";
import { Suspense } from "react";
import { Hydrated } from "@/components/kana/hydrated";
import { SpeedDrill } from "@/components/kana/speed-drill";

export const metadata: Metadata = { title: "빠르게 쓰기 · かな" };

// 주소 꼬리(?lesson=·?flow=)는 브라우저에서 읽어 화면을 정적으로 두고 끊긴 채로도 연다
export default function DrillPage() {
  return (
    <Suspense>
      <Hydrated>
        <SpeedDrill />
      </Hydrated>
    </Suspense>
  );
}
