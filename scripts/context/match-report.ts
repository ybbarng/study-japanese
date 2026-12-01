import { readdirSync } from "node:fs";
import path from "node:path";
import { contextTranscript } from "@/lib/context/build";
import { transcriptSchema } from "@/lib/context/card-schema";
import {
  itemWithoutBookText,
  lessonNoOfItem,
} from "@/lib/context/card-sources";
import { ilmuntaLessonPairs } from "@/lib/context/ilmunta-pairs";
import { koreanVocab } from "@/lib/context/korean-vocab-server";
import { contextExtras } from "@/lib/context/lesson-names-server";
import { prepareReview } from "@/lib/context/review";
import { pictureStatus } from "@/lib/pictures/no-draw";
import {
  contentDir,
  loadIlmuta,
  loadTranscriptReview,
  readJson,
} from "@/lib/textbook/load";

// 강의·예문 자막의 일본어 구간이 소책자 문장·낱말과 얼마나 맞았는지 숫자로만 보인다.
// 서버가 내주는 것과 같은 길(contextTranscript: 잡음·한국어 말 가타카나 줄 거르기 → 카드)로 센다.
// 교재 글을 찍지 않는다(저장소 규칙).
//   `CONTENT_DIR=<content 폴더> pnpm context:report`            묶음별
//   `CONTENT_DIR=<content 폴더> pnpm context:report -- --items`  자막 파일별
//   `CONTENT_DIR=<content 폴더> pnpm context:report -- --no-text` 소책자에 원문이 없는 오디오만
//                                                               (일문따 -2, 일무따 -5·-6 묶음별)
//   `TRANSCRIPTS=transcripts-next ...`                          다른 자막 폴더(다시 받아 적은 것)를 센다
//   `... -- --no-review`                                        교정 파일(transcripts-review)을 쓰지 않고 센다
//                                                               (교정 전후를 견줄 때)

const dir = contentDir();
const folder = process.env.TRANSCRIPTS ?? "transcripts";
const byItem = process.argv.includes("--items");
const noTextOnly = process.argv.includes("--no-text");
const useReview = !process.argv.includes("--no-review");

/** --no-text 묶음 이름: 일문따 `-2`, 일무따 `-5`·`-6` */
function noTextGroup(book: string, item: string): string | null {
  if (!itemWithoutBookText(book, item)) return null;
  return `${book} ${item.slice(item.lastIndexOf("-"))}`;
}
const ilmuta = loadIlmuta(dir);
if (!ilmuta) {
  console.error(`일무따 교재가 없습니다: ${dir}/textbook/ilmuta.json`);
  process.exit(1);
}

type Tally = {
  files: number;
  /** 원래 자막의 일본어 구간과, 거른 뒤 내주는 일본어 구간 */
  rawJa: number;
  ja: number;
  sentence: number;
  whole: number;
  word: number;
  /** 화면에 뜨는 낱말 칩 수와 그중 그림이 붙은 수 */
  chips: number;
  emojiChips: number;
  /** 서로 다른 낱말 수와 그중 그림이 붙은 수 */
  distinct: Set<string>;
  distinctEmoji: Set<string>;
  /** 서로 다른 낱말 중 그리지 않는 낱말(no-draw-words.ts). 그릴 대상 비율의 분모에서 뺀다 */
  distinctNoDraw: Set<string>;
  /** 바로 맞추지 못하고 차례·앞뒤 맥락·소리로 채운 일본어 구간(align.ts·repair.ts) */
  inferred: number;
  /** 원문 없는 오디오에서 흐림 대신 "받아 적은 글"로 보이는 일본어 구간(cards.ts의 noBookText) */
  heard: number;
  /** 한국어 줄이 통째로 낱말 카드가 된 수, 표기를 덧붙인 수 */
  koWhole: number;
  koAnnotated: number;
  /** 교정 파일로 정상 카드에 올린 일본어 구간, 한국어 줄로 돌리거나 숨긴 구간(review.ts) */
  reviewed: number;
  reviewKorean: number;
};
const blank = (): Tally => ({
  files: 0,
  rawJa: 0,
  ja: 0,
  sentence: 0,
  whole: 0,
  word: 0,
  chips: 0,
  emojiChips: 0,
  distinct: new Set(),
  distinctEmoji: new Set(),
  distinctNoDraw: new Set(),
  inferred: 0,
  heard: 0,
  koWhole: 0,
  koAnnotated: 0,
  reviewed: 0,
  reviewKorean: 0,
});
const tallies: Record<string, Tally> = {};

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
    const group = noTextGroup(book, item);
    if (noTextOnly && !group) continue;
    const t = readJson(path.join(dir, folder, book, file), transcriptSchema);
    if (!t) continue;
    const no = lessonNoOfItem(item);
    const pairs =
      book === "ilmunta" && no !== null ? ilmuntaLessonPairs(no, dir) : null;
    const extras = contextExtras(book, item, ilmuta, dir);
    const review = useReview ? loadTranscriptReview(book, item, dir) : null;
    const out = contextTranscript(
      book,
      item,
      t,
      ilmuta,
      pairs,
      extras,
      review,
      koreanVocab(ilmuta),
    );
    const cards = out.cards ?? {};
    const key = byItem
      ? `${book} ${item}`
      : noTextOnly && group
        ? group
        : `${book} ${t.kind}`;
    tallies[key] ??= blank();
    const tally = tallies[key];
    tally.files++;
    tally.rawJa += t.segments.filter((s) => s.lang === "ja").length;
    tally.reviewKorean += prepareReview(t.segments, review).korean;
    out.segments.forEach((s, i) => {
      const card = cards[String(i)];
      if (s.lang === "ko") {
        if (card?.whole) tally.koWhole++;
        else if (card?.text) tally.koAnnotated++;
        return;
      }
      tally.ja++;
      if (card?.inferred) tally.inferred++;
      if (card?.reviewed) tally.reviewed++;
      if (card?.sentences.length) tally.sentence++;
      if (card?.whole) tally.whole++;
      else if (card?.noBookText) tally.heard++;
      if (card?.words.length) tally.word++;
      for (const w of card?.words ?? []) {
        tally.chips++;
        tally.distinct.add(w.ja);
        if (w.emoji || w.picture) {
          tally.emojiChips++;
          tally.distinctEmoji.add(w.ja);
        } else if (pictureStatus(w.ja, w) === "noDraw")
          tally.distinctNoDraw.add(w.ja);
      }
    });
  }
}

const pct = (n: number, d: number) =>
  d === 0 ? "-" : `${Math.round((n / d) * 100)}%`;
console.log(
  "묶음\t파일\t일본어 구간(원래→내줌)\t문장 맞춤\t구간 전체 맞춤\t낱말 있음\t그림 붙은 칩\t그림 붙은 낱말(서로 다른)\t그릴 대상 중 그림 붙은 낱말\t맥락으로 채움\t받아쓰기로 남음\t그중 받아 적은 글(뜻 없음)\t흐림\t한국어 줄→낱말\t한국어 줄 표기 덧붙임\t교정으로 올린 줄\t교정으로 한국어로 돌린 줄(숨김 포함)",
);
for (const [key, t] of Object.entries(tallies))
  console.log(
    [
      key,
      t.files,
      `${t.rawJa}→${t.ja}`,
      `${t.sentence} (${pct(t.sentence, t.ja)})`,
      `${t.whole} (${pct(t.whole, t.ja)})`,
      `${t.word} (${pct(t.word, t.ja)})`,
      `${t.emojiChips}/${t.chips} (${pct(t.emojiChips, t.chips)})`,
      `${t.distinctEmoji.size}/${t.distinct.size} (${pct(t.distinctEmoji.size, t.distinct.size)})`,
      `${t.distinctEmoji.size}/${t.distinct.size - t.distinctNoDraw.size} (${pct(t.distinctEmoji.size, t.distinct.size - t.distinctNoDraw.size)})`,
      `${t.inferred} (${pct(t.inferred, t.ja)})`,
      `${t.ja - t.whole} (${pct(t.ja - t.whole, t.ja)})`,
      `${t.heard} (${pct(t.heard, t.ja)})`,
      `${t.ja - t.whole - t.heard} (${pct(t.ja - t.whole - t.heard, t.ja)})`,
      t.koWhole,
      t.koAnnotated,
      `${t.reviewed} (${pct(t.reviewed, t.ja)})`,
      t.reviewKorean,
    ].join("\t"),
  );
