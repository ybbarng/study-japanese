import { connection } from "next/server";
import type { Transcript } from "@/lib/context/cues";
import { loadContextTranscript, visibleBooks } from "@/lib/context/server";
import type { ListenHistory } from "@/lib/listening/history";
import { historiesOf, summarizeBook } from "@/lib/listening/server";
import { getDb } from "@/lib/store/db";
import type { Ilmunta, IlmuntaLesson } from "@/lib/textbook/schema";
import { loadIlmunta } from "./load";
import {
  type LessonListen,
  lectureItem,
  lessonListens,
  resumeLesson,
} from "./progress";

// 서버 컴포넌트가 쓰는 데이터 모으기. 교재·DB를 요청 때마다 읽는다(빌드 때 굳히지 않는다).

export interface MapData {
  book: Ilmunta;
  listens: LessonListen[];
  resume: number | null;
}

/** 과 목록·첫 화면 입구. 교재가 없으면 null */
export async function loadIlmuntaMap(): Promise<MapData | null> {
  await connection();
  const book = loadIlmunta();
  if (!book) return null;
  const listens = lessonListens(
    book.lessons,
    summarizeBook(getDb(), "ilmunta"),
  );
  return { book, listens, resume: resumeLesson(listens) };
}

export interface LessonData {
  lesson: IlmuntaLesson;
  /** 이 교재 출처를 닫아 두어 방문자에게 자막·오디오를 보이지 않는 중 */
  sourceClosed: boolean;
  prevNo: number | null;
  nextNo: number | null;
  /** 강의·예문 열쇠 → 낱말 카드를 붙인 자막(없거나 출처를 닫았으면 null) */
  transcripts: Record<string, Transcript | null>;
  /** 끝까지 들은 강의·예문 열쇠 */
  heard: string[];
  /** 강의 열쇠 → 재생 기록(회차 목록). 방문자도 관리자 기록을 본다 */
  histories: Record<string, ListenHistory>;
}

export type LessonLoad =
  | { kind: "missing" }
  | { kind: "notFound" }
  | { kind: "ok"; data: LessonData };

export async function loadIlmuntaLesson(no: number): Promise<LessonLoad> {
  await connection();
  const book = loadIlmunta();
  if (!book) return { kind: "missing" };
  const lesson = book.lessons.find((l) => l.no === no);
  if (!lesson) return { kind: "notFound" };
  const nos = book.lessons.map((l) => l.no).toSorted((a, b) => a - b);
  const at = nos.indexOf(no);
  // 출처를 닫았으면(설정) 방문자에게는 자막을 보이지 않는다(오디오는 /media가 막는다)
  const canSee = await visibleBooks();
  const visible = canSee("ilmunta");
  const transcripts: Record<string, Transcript | null> = {};
  for (const item of [
    ...lesson.lectures.map((l) => lectureItem(l.file)),
    ...lesson.examples.map((e) => e.id),
  ])
    transcripts[item] = loadContextTranscript("ilmunta", item, canSee);
  const db = getDb();
  const heard = summarizeBook(db, "ilmunta")
    .filter((i) => i.completedPlays > 0)
    .map((i) => i.item);
  const lectureIds = lesson.lectures.map((l) => lectureItem(l.file));
  return {
    kind: "ok",
    data: {
      lesson,
      sourceClosed: !visible,
      prevNo: at > 0 ? nos[at - 1] : null,
      nextNo: at < nos.length - 1 ? nos[at + 1] : null,
      transcripts,
      heard,
      histories: historiesOf(db, "ilmunta", lectureIds),
    },
  };
}
