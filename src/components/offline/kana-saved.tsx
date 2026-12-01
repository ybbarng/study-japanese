"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { offlineSupported } from "@/lib/offline/browser";
import { inspectKana, removeKana, saveKana } from "@/lib/offline/kana-manager";
import { formatBytes } from "@/lib/offline/size";
import { useOffline } from "@/lib/offline/store";

type Seen = { present: number; total: number; bytes: number };

/** 받아 둔 강 목록 위의 가나 화면 한 줄: 받은 크기, 받기·지우기 */
export function KanaSaved() {
  const saved = useOffline((s) => s.kana);
  const job = useOffline((s) => s.kanaJob);
  const version = useOffline((s) => s.version);
  const [seen, setSeen] = useState<Seen | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: 받거나 지운 뒤(version) 다시 센다
  useEffect(() => {
    if (!offlineSupported()) {
      setSupported(false);
      return;
    }
    setSupported(true);
    let cancelled = false;
    void inspectKana().then((r) => {
      if (!cancelled) setSeen(r);
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  if (!supported) return null;

  let status: string;
  let canSave = false;
  if (job?.phase === "running")
    status = `받는 중 · 소리 ${job.progress.done}/${job.progress.total}`;
  else if (job?.phase === "error") {
    status = job.message ?? "받다가 멈춤";
    canSave = true;
  } else if (!seen) status = "…";
  else if (saved && seen.present === seen.total)
    // 강과 함께 쓰는 빌드 파일·글꼴은 빼고 센다
    status = `받아 둠 · 화면·소리 ${formatBytes(seen.bytes)}`;
  else if (saved) {
    status = `일부만 · ${seen.present}/${seen.total}`;
    canSave = true;
  } else {
    status = "받지 않음 · 가나 화면을 열면 저절로 받습니다";
    canSave = true;
  }

  return (
    <section
      aria-label="가나 화면 받아 두기"
      className="flex items-center gap-3 rounded-2xl bg-bg-raised px-4 py-3"
    >
      <Link href="/kana" className="min-w-0 flex-1">
        <span className="block truncate">
          <span className="text-sm text-accent">가나</span>{" "}
          <span>가나 홈·레슨·복습·써 보기</span>
        </span>
        <span className="text-sm text-ink-soft">{status}</span>
      </Link>
      {canSave ? (
        <button
          type="button"
          onClick={() => {
            useOffline.getState().setKanaAuto(true);
            void saveKana();
          }}
          className="shrink-0 rounded-full bg-accent px-3 py-2 text-sm font-bold text-white"
        >
          받기
        </button>
      ) : null}
      {saved ? (
        <button
          type="button"
          onClick={() => void removeKana()}
          aria-label="가나 화면 지우기"
          className="shrink-0 rounded-full border border-line px-3 py-2 text-sm text-ink-soft"
        >
          지우기
        </button>
      ) : null}
    </section>
  );
}
