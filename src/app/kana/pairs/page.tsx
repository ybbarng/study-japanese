import type { Metadata } from "next";
import { Hydrated } from "@/components/kana/hydrated";
import { PairsSession } from "@/components/kana/pairs-session";

export const metadata: Metadata = { title: "헷갈리는 짝 · かな" };

export default function PairsPage() {
  return (
    <Hydrated>
      <PairsSession />
    </Hydrated>
  );
}
