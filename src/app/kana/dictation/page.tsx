import type { Metadata } from "next";
import { DictationSession } from "@/components/kana/dictation-session";
import { Hydrated } from "@/components/kana/hydrated";

export const metadata: Metadata = { title: "소리 듣고 쓰기 · かな" };

export default function DictationPage() {
  return (
    <Hydrated>
      <DictationSession />
    </Hydrated>
  );
}
