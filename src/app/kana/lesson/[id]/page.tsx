import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Hydrated } from "@/components/kana/hydrated";
import { LessonRunner } from "@/components/kana/lesson-runner";
import { visibleBooks } from "@/lib/context/server";
import { lectureWordsUpTo } from "@/lib/kana/lecture-words";
import { LESSON_BY_ID } from "@/lib/kana/lessons";
import { loadIlmuta } from "@/lib/textbook/load";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const lesson = LESSON_BY_ID.get((await params).id);
  return { title: lesson ? `${lesson.title} · かな` : "かな" };
}

/**
 * 가나 레슨(하루 하나). 그날 듣는 일무따 강의 단어(교재, git 밖)를 서버에서 읽어 넘겨
 * "방금 들은 강의 낱말 중 배운 글자로 읽히는 것"을 레슨 끝에 읽게 한다.
 * 교재 출처를 닫았거나 교재가 없으면 레슨 낱말만으로 돈다.
 */
export default async function LessonPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const lesson = LESSON_BY_ID.get(id);
  if (!lesson) notFound();
  await connection();
  const canSee = await visibleBooks();
  const book = canSee("ilmuta") ? loadIlmuta() : null;
  const lectureWords = book ? lectureWordsUpTo(book, lesson.lecture) : [];
  return (
    <Hydrated>
      <LessonRunner key={id} lessonId={id} lectureWords={lectureWords} />
    </Hydrated>
  );
}
