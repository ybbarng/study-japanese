import type { TrackPart } from "@/lib/player/part";
import type { Track } from "@/lib/player/queue";
import type { Example, IlmutaLesson, Sentence } from "@/lib/textbook/schema";
import { KIND_LABEL, lessonLabel } from "./labels";
import { ilmutaMediaUrl } from "./media";

// 교재 항목을 사이트 재생기의 Track으로 바꾼다. item은 들은 기록의 열쇠다(강의 `L01`, 예문 `01-3`).

export function lectureItem(no: number): string {
  return `L${String(no).padStart(2, "0")}`;
}

function subtitle(lesson: IlmutaLesson): string {
  return lesson.title ? `일무따 · ${lesson.title}` : "일무따";
}

/** 책의 마지막 강 */
const LAST_LESSON = 60;

/** 이 강 파일들 가운데 몇 번째인지. lessonQueue와 같은 차례(강의 다음에 예문) */
function partOf(lesson: IlmutaLesson, index: number): TrackPart {
  const next = lesson.no + 1;
  return {
    index,
    secs: [
      lesson.lecture.durationSec,
      ...lesson.examples.map((e) => e.durationSec),
    ],
    lesson: lessonLabel(lesson.no),
    ...(next <= LAST_LESSON
      ? { next: { label: lessonLabel(next), href: `/ilmuta/${next}` } }
      : {}),
  };
}

/** 재생 화면에 크게 띄울 줄. 단어는 읽는 법을 괄호로 붙인다. */
export function sentenceLine(s: Sentence): { ja: string; ko?: string } {
  const ja = s.reading && s.reading !== s.ja ? `${s.ja}（${s.reading}）` : s.ja;
  return s.ko ? { ja, ko: s.ko } : { ja };
}

export function lectureTrack(lesson: IlmutaLesson): Track {
  return {
    book: "ilmuta",
    item: lectureItem(lesson.no),
    kind: "lecture",
    src: ilmutaMediaUrl(lesson.lecture.file),
    title: `${lessonLabel(lesson.no)} 강의`,
    subtitle: subtitle(lesson),
    part: partOf(lesson, 0),
  };
}

export function exampleTrack(lesson: IlmutaLesson, example: Example): Track {
  const track: Track = {
    book: "ilmuta",
    item: example.id,
    kind: "example",
    src: ilmutaMediaUrl(example.file),
    title: `${lessonLabel(lesson.no)} ${KIND_LABEL[example.kind]}`,
    subtitle: subtitle(lesson),
  };
  const at = lesson.examples.findIndex((e) => e.id === example.id);
  if (at >= 0) track.part = partOf(lesson, at + 1);
  if (example.sentences.length > 0)
    track.lines = example.sentences.map(sentenceLine);
  return track;
}

/** 강의 다음에 그 강 예문을 책 차례대로 */
export function lessonQueue(lesson: IlmutaLesson): Track[] {
  return [
    lectureTrack(lesson),
    ...lesson.examples.map((e) => exampleTrack(lesson, e)),
  ];
}
