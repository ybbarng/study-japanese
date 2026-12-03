import type { AppendixItem } from "./schema";

// 특별 부록 묶음(파일 이름 A01·A03·A04의 숫자). 부록 2(쓰기 노트)는 오디오가 없어 빠진다.

export const PART_TITLE: Record<number, string> = {
  1: "가나표",
  3: "시간과 수에 관련된 말",
  4: "여러 가지 인사말",
};

export interface AppendixPart {
  no: number;
  title: string;
  items: AppendixItem[];
}

/** `A03-4` → 3 */
export function partOf(id: string): number {
  return Number(id.slice(1, 3));
}

/** 화면 주소 조각(`A03-4` → `a03-4`) */
export function appendixSlug(id: string): string {
  return id.toLowerCase();
}

/** 주소 조각에서 항목 이름. 모양이 틀리면 null */
export function idFromSlug(slug: string): string | null {
  return /^a\d{2}-\d{1,2}$/.test(slug) ? slug.toUpperCase() : null;
}

export function appendixHref(id: string): string {
  return `/ilmuta/appendix/${appendixSlug(id)}`;
}

/** 항목을 묶음별로, 파일 차례대로 */
export function groupByPart(items: readonly AppendixItem[]): AppendixPart[] {
  const sorted = items.toSorted((a, b) =>
    a.id.localeCompare(b.id, "en", { numeric: true }),
  );
  const parts: AppendixPart[] = [];
  for (const item of sorted) {
    const no = partOf(item.id);
    let part = parts.find((p) => p.no === no);
    if (!part) {
      part = { no, title: PART_TITLE[no] ?? `부록 ${no}`, items: [] };
      parts.push(part);
    }
    part.items.push(item);
  }
  return parts;
}

/** 앞뒤 항목(항목 화면 아래 "다음" 길) */
export function neighbors(
  items: readonly AppendixItem[],
  id: string,
): { prev: AppendixItem | null; next: AppendixItem | null } {
  const flat = groupByPart(items).flatMap((p) => p.items);
  const at = flat.findIndex((i) => i.id === id);
  return {
    prev: at > 0 ? flat[at - 1] : null,
    next: at >= 0 && at < flat.length - 1 ? flat[at + 1] : null,
  };
}
