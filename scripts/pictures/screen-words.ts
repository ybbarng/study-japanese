import { readdirSync } from "node:fs";
import path from "node:path";
import { contextTranscript } from "@/lib/context/build";
import { transcriptSchema } from "@/lib/context/card-schema";
import { lessonNoOfItem } from "@/lib/context/card-sources";
import { ilmuntaLessonPairs } from "@/lib/context/ilmunta-pairs";
import { koreanVocab } from "@/lib/context/korean-vocab-server";
import { contextExtras } from "@/lib/context/lesson-names-server";
import { examplesOf } from "@/lib/ilmuta/steps";
import { type PictureStatus, pictureStatus } from "@/lib/pictures/no-draw";
import {
  loadIlmuta,
  loadTranscriptReview,
  readJson,
} from "@/lib/textbook/load";

// 화면에 그림 자리가 있는 낱말을 content 폴더에서 모은다(docs/pictures.md "화면에 붙는 곳").
// 자막 카드 낱말 칩·문장 그림(서버가 내주는 것과 같은 길), 일무따 "회화에 나온 낱말", 일무따 단어 단계.

export interface ScreenWord {
  ja: string;
  ko: string;
  status: PictureStatus;
  /** 어디에 뜨나(`ilmuta 회화 낱말`, `ilmunta lecture 카드` …) */
  places: Set<string>;
}

/** content 폴더에서 화면 낱말을 모은다. 일무따 교재가 없으면 null */
export function collectScreenWords(
  dir: string,
  folder = "transcripts",
): Map<string, ScreenWord> | null {
  const ilmuta = loadIlmuta(dir);
  if (!ilmuta) return null;
  const words = new Map<string, ScreenWord>();
  const add = (
    ja: string,
    ko: string,
    place: string,
    mark?: { picture?: string; emoji?: string },
  ) => {
    const w = words.get(ja) ?? {
      ja,
      ko,
      status: pictureStatus(ja, mark),
      places: new Set<string>(),
    };
    w.places.add(place);
    words.set(ja, w);
  };

  for (const lesson of ilmuta.lessons) {
    for (const w of lesson.conversationWords ?? [])
      add(w.ja, w.ko, "ilmuta 회화 낱말");
    for (const e of examplesOf(lesson, "words"))
      for (const w of e.sentences) add(w.ja, w.ko, "ilmuta 단어 단계");
  }

  const vocab = koreanVocab(ilmuta);
  for (const book of ["ilmuta", "ilmunta"] as const) {
    let files: string[] = [];
    try {
      files = readdirSync(path.join(dir, folder, book))
        .filter((f) => f.endsWith(".json"))
        .sort();
    } catch {
      continue;
    }
    for (const file of files) {
      const item = file.replace(/\.json$/, "");
      const t = readJson(path.join(dir, folder, book, file), transcriptSchema);
      if (!t) continue;
      const no = lessonNoOfItem(item);
      const pairs =
        book === "ilmunta" && no !== null ? ilmuntaLessonPairs(no, dir) : null;
      const out = contextTranscript(
        book,
        item,
        t,
        ilmuta,
        pairs,
        contextExtras(book, item, ilmuta, dir),
        loadTranscriptReview(book, item, dir),
        vocab,
      );
      const place = `${book} ${t.kind} 카드`;
      for (const card of Object.values(out.cards ?? {}))
        for (const w of [...card.words, ...(card.pictures ?? [])])
          add(w.ja, w.ko, place, w);
    }
  }
  return words;
}
