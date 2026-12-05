import { connection } from "next/server";
import { loadIlmunta } from "@/lib/ilmunta/load";
import { indexListens } from "@/lib/ilmuta/progress";
import { summarizeBook } from "@/lib/listening/server";
import { getDb } from "@/lib/store/db";
import { loadIlmuta } from "@/lib/textbook/load";
import type { QuarterDef } from "./quarter";
import { ilmuntaRecords, ilmutaRecords, type UnitRecord } from "./records";

// 버즈챌린지 화면이 쓰는 데이터: 분기 책의 강·과마다 끝낸 시각·들은 횟수와 제목.
// 판정은 계획 번호로 하므로 교재 파일이 없어도 일무따는 들은 기록만으로 센다.

export interface BuzzData {
  records: Map<number, UnitRecord>;
  /** 번호 → 제목(교재가 없으면 비어 있다) */
  titles: Map<number, string>;
}

export async function loadBuzzData(def: QuarterDef): Promise<BuzzData> {
  await connection();
  // 강 화면 재생 기록·기대 일정과 같은 요약(줄을 회차로 묶고 교재 길이로 합쳐 끝까지를 본다)
  const listens = indexListens(summarizeBook(getDb(), def.book));
  if (def.book === "ilmuta") {
    const book = loadIlmuta();
    return {
      records: ilmutaRecords(listens),
      titles: new Map((book?.lessons ?? []).map((l) => [l.no, l.title])),
    };
  }
  const book = loadIlmunta();
  const lessons = book?.lessons ?? [];
  return {
    records: ilmuntaRecords(lessons, listens),
    titles: new Map(lessons.map((l) => [l.no, l.title])),
  };
}
