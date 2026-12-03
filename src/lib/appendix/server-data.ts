import { connection } from "next/server";
import { visibleBooks } from "@/lib/context/server";
import { lessonLabel } from "@/lib/ilmuta/labels";
import { ilmutaMediaUrl } from "@/lib/ilmuta/media";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import type { Track } from "@/lib/player/queue";
import { loadIlmuta } from "@/lib/textbook/load";
import { loadIlmutaAppendix } from "./load";
import { type AppendixPart, groupByPart, idFromSlug, neighbors } from "./parts";
import type { AppendixItem } from "./schema";

// 부록 화면(서버 컴포넌트)이 쓰는 데이터. 요청 때마다 읽는다(빌드 때 굳히지 않는다).

export type AppendixIndexLoad =
  | { kind: "missing" }
  | { kind: "closed" }
  | { kind: "ok"; parts: AppendixPart[] };

/** 이 출처를 닫아 두었으면 방문자에게는 부록 글을 보이지 않는다 */
export async function loadAppendixIndex(): Promise<AppendixIndexLoad> {
  await connection();
  const canSee = await visibleBooks();
  if (!canSee("ilmuta")) return { kind: "closed" };
  const data = loadIlmutaAppendix();
  if (!data) return { kind: "missing" };
  return { kind: "ok", parts: groupByPart(data.items) };
}

export interface AppendixBack {
  label: string;
  href: string;
  tracks: Track[];
  fromSec: number;
}

export interface AppendixPageData {
  item: AppendixItem;
  track: Track;
  prev: AppendixItem | null;
  next: AppendixItem | null;
  back: AppendixBack | null;
}

export type AppendixPageLoad =
  | { kind: "missing" }
  | { kind: "closed" }
  | { kind: "notFound" }
  | { kind: "ok"; data: AppendixPageData };

export function appendixTrack(item: AppendixItem): Track {
  return {
    book: "ilmuta",
    item: item.id,
    kind: "extra",
    src: ilmutaMediaUrl(item.file),
    title: `부록 · ${item.title}`,
    subtitle: "일무따 특별 부록",
  };
}

/** `?from=45&t=416`: 강의에서 넘어왔으면 그 강의 그 자리로 돌아가는 길 */
function backTo(
  from: string | undefined,
  t: string | undefined,
): AppendixBack | null {
  if (!from || !/^\d{1,2}$/.test(from)) return null;
  const lesson = loadIlmuta()?.lessons.find((l) => l.no === Number(from));
  if (!lesson) return null;
  const sec = t && /^\d{1,5}$/.test(t) ? Number(t) : 0;
  return {
    label: `${lessonLabel(lesson.no)} 강의로 돌아가기`,
    href: `/ilmuta/${lesson.no}?step=lecture`,
    tracks: lessonQueue(lesson),
    fromSec: Math.min(sec, lesson.lecture.durationSec),
  };
}

export async function loadAppendixPage(
  slug: string,
  query: { from?: string; t?: string },
): Promise<AppendixPageLoad> {
  await connection();
  const id = idFromSlug(slug);
  if (!id) return { kind: "notFound" };
  const canSee = await visibleBooks();
  if (!canSee("ilmuta")) return { kind: "closed" };
  const data = loadIlmutaAppendix();
  if (!data) return { kind: "missing" };
  const item = data.items.find((i) => i.id === id);
  if (!item) return { kind: "notFound" };
  return {
    kind: "ok",
    data: {
      item,
      track: appendixTrack(item),
      ...neighbors(data.items, id),
      back: backTo(query.from, query.t),
    },
  };
}
