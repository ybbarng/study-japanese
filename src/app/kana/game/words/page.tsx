import type { Metadata } from "next";
import { Hydrated } from "@/components/kana/hydrated";
import { WordGame } from "@/components/kana/word-game";

export const metadata: Metadata = { title: "낱말 놀이 · かな" };

export default function WordGamePage() {
  return (
    <Hydrated>
      <WordGame />
    </Hydrated>
  );
}
