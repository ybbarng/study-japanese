import { audioUrl, hasAudio, SOUNDS } from "@/lib/kana/data";
import { LESSONS } from "@/lib/kana/lessons";
import type { FileGroup } from "./pack";

// 가나 화면(가나 홈·레슨·복습·써 보기·놀이)을 끊긴 곳에서도 쓰게 받아 둘 파일 목록. 화면을 모르는 순수 함수다.
// 강 묶음(pack.ts)과 달리 가나는 교재 출처와 상관없고 작아서(소리 71개 0.6MB 남짓) 처음 열 때 저절로 받는다
// (kana-manager.ts). 가나 → 일무따 다리 읽기(/kana/read/*)는 교재 문장을 서버에서 읽어 넣으므로 받지 않는다.
// 레슨 화면은 그날 강의 낱말(교재)을 서버에서 넣지만 몇 낱말뿐이라, 받을 때의 화면을 그대로 받아 둔다.

/** 가나 화면 주소. 레슨은 모두 담는다 */
export const KANA_PAGES: readonly string[] = [
  "/kana",
  "/kana/review",
  "/kana/write",
  "/kana/game/match",
  "/kana/game/rush",
  "/kana/game/words",
  "/kana/check",
  "/kana/pairs",
  "/kana/dictation",
  "/kana/drill",
  ...LESSONS.map((l) => `/kana/lesson/${l.id}`),
];

/** 가나 화면에서 가는 공용 화면(첫 화면·받아 둔 강 목록). 가나를 지워도 남긴다 */
export const KANA_SHARED_PAGES: readonly string[] = ["/", "/offline"];

/** 가나 소리 파일(기본·탁음·반탁음). 재생할 때 부르는 주소(audioUrl)와 같다 */
export const KANA_AUDIO: readonly string[] = SOUNDS.filter((s) =>
  hasAudio(s.id),
).map((s) => audioUrl(s.id));

/** 가나 화면이 받아 두는 파일(공용 화면 빼고). 지울 때도 이 목록을 지운다 */
export function kanaFiles(): FileGroup[] {
  return [
    { kind: "page", urls: [...KANA_PAGES] },
    { kind: "audio", urls: [...KANA_AUDIO] },
  ];
}

/**
 * 가나 화면에 나오는 글자(가나 글자·레슨 낱말·뜻·설명). 화면은 기기 진도를 읽은 뒤 그려서
 * 서버가 준 HTML에는 글이 거의 없다. 이 글로 받아 둘 글꼴 조각을 고른다(font-faces.ts)
 */
export function kanaText(): string {
  const chars = SOUNDS.flatMap((s) => [s.hira ?? "", s.kata ?? "", s.ko]);
  const lessons = LESSONS.flatMap((l) => [
    l.title,
    l.glyphs,
    ...l.words.flatMap((w) => [w.kana, w.meaning]),
    ...(l.notes ?? []).flatMap((n) => [n.title, n.body, n.example ?? ""]),
  ]);
  return [...chars, ...lessons].join("\n");
}

/** 받아 둔 기록. sha는 받을 때 떠 있던 빌드(/api/version) */
export interface KanaSaved {
  savedAt: number;
  sha: string | null;
}

/**
 * 가나를 (다시) 받을지: 받은 적 없거나, 빌드가 바뀌었거나(새 화면이 새 빌드 파일을 부른다),
 * 브라우저가 파일 일부를 지웠으면 받는다
 */
export function kanaNeedsSave(
  saved: KanaSaved | null,
  sha: string | null,
  seen: { present: number; total: number },
): boolean {
  if (!saved) return true;
  if (saved.sha !== sha) return true;
  return seen.present < seen.total;
}
