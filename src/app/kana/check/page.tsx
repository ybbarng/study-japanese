import type { Metadata } from "next";
import { CheckSession } from "@/components/kana/check-session";
import { Hydrated } from "@/components/kana/hydrated";

export const metadata: Metadata = { title: "주간 점검 · かな" };

export default function CheckPage() {
  return (
    <Hydrated>
      <CheckSession />
    </Hydrated>
  );
}
