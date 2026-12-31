/**
 * 짜임까지 읽고 정한 자막 고침(TSV)을 교정 파일에 넣는다. 정한 줄에는 settled를 단다(docs/transcript-review.md).
 *
 *   pnpm exec tsx scripts/context/apply-settled.ts <TSV 폴더> [--write]
 *
 * TSV 이름은 `<항목>.tsv`, 한 줄은 `시작초<탭>고친 글<탭>읽는 법<탭>뜻`. 고친 글이 `-`면 숨기고, `?`면 정하지 못한 줄이라 건너뛴다.
 * 고친 글에 일본어가 없으면 한국어 줄이다. --write가 없으면 검사만 한다. 화면에 교재 글은 찍지 않는다(항목·시각·까닭만).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rubyFromReading } from "@/lib/context/reading-ruby";
import type { ReviewLine } from "@/lib/context/review";

const JAPANESE = /[ぁ-ゖァ-ヺ㐀-鿿々]/u;
const KANJI = /[㐀-鿿々]/u;
const READING = /^[ぁ-ゖァ-ヺー]+$/u;

const [dir, flag] = process.argv.slice(2);
if (!dir) throw new Error("TSV 폴더를 적는다");
const problems: string[] = [];
let lines = 0;

for (const file of readdirSync(dir).filter((f) => f.endsWith(".tsv"))) {
  const item = file.replace(/\.tsv$/, "");
  const transcript = JSON.parse(
    readFileSync(`content/transcripts/ilmuta/${item}.json`, "utf8"),
  ) as { segments: { start: number; end: number; text: string }[] };
  const target = `content/transcripts-review/ilmuta/${item}.json`;
  const review = existsSync(target)
    ? JSON.parse(readFileSync(target, "utf8"))
    : { book: "ilmuta", item, lines: [] };

  const rows = readFileSync(path.join(dir, file), "utf8").split("\n");
  for (const row of rows.filter((r) => r.trim() !== "")) {
    const [start, corrected = "", reading = "", ko = ""] = row
      .split("\t")
      .map((c) => c.trim());
    const at = `${item} ${start}`;
    const seg = transcript.segments.find((s) => s.start === Number(start));
    if (!seg) {
      problems.push(`${at}: 그 시각의 줄이 없음`);
      continue;
    }
    if (corrected === "" || corrected === "?") {
      problems.push(`${at}: 정하지 못한 줄`);
      continue;
    }
    const hidden = corrected === "-";
    // 강사의 한국어 설명에 일본어 조사가 섞이기도 한다(「で로 연결」): 읽는 법도 뜻도 비워 둔 줄이다
    const korean =
      !hidden &&
      (!JAPANESE.test(corrected) ||
        (/[가-힣]/u.test(corrected) && reading === "" && ko === ""));
    if (!hidden && !korean) {
      if (ko === "") problems.push(`${at}: 뜻이 없음`);
      if (!READING.test(reading)) problems.push(`${at}: 읽는 법이 가나가 아님`);
      // 한자마다 읽는 법이 나뉘어 달려야 읽는 법이 글과 맞는 것이다
      const bare = rubyFromReading(corrected, reading, {}).some(
        (r) => KANJI.test(r.text) && !r.reading,
      );
      if (bare) problems.push(`${at}: 읽는 법이 글과 맞지 않음`);
      // 「？」·「か。」와 뜻의 물음표가 함께 가야 한다
      const asks = /[？?]$|か[。]?$/u.test(corrected);
      if (asks !== /[?？]/u.test(ko))
        problems.push(`${at}: 글과 뜻의 물음이 서로 다름`);
    }
    const line: ReviewLine & { why: string } = {
      start: seg.start,
      end: seg.end,
      original: seg.text,
      corrected: hidden ? "" : corrected,
      reading: korean || hidden ? "" : reading,
      ko: korean || hidden ? "" : ko,
      confidence: "high",
      kind: hidden ? "korean-noise" : korean ? "korean" : "japanese",
      settled: true,
      why: "문제·대답의 짜임으로 정함",
    };
    const old = review.lines.findIndex(
      (l: ReviewLine) => l.start === seg.start && l.end === seg.end,
    );
    if (old >= 0) review.lines[old] = line;
    else review.lines.push(line);
    lines++;
  }
  review.lines.sort((a: ReviewLine, b: ReviewLine) => a.start - b.start);
  if (flag === "--write")
    writeFileSync(target, `${JSON.stringify(review, null, 1)}\n`);
}
console.log(problems.join("\n"));
console.log(
  `줄 ${lines}개, 볼 것 ${problems.length}개${flag === "--write" ? ", 저장함" : ""}`,
);
