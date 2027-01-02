/**
 * 화면에 보이는 자막 글이 소리와 같은지 줄마다 견준다.
 *
 *   pnpm exec tsx scripts/transcribe/compare.ts --book ilmuta --items 01-,L01 [--jobs 2] [--again]
 *
 * - 자막 줄의 구간을 오디오에서 잘라 그 줄의 언어로 따로 받아 적고, 화면에 보이는 글(교재 카드·교정까지
 *   적용한 글)과 글자 차이를 잰다. 통째로 받아 적을 때와 달리 앞뒤 글에 끌려가지 않는다.
 * - 결과는 private/compare/<book>/<item>.tsv(교재 글이라 git 밖): 시작, 끝, 언어, 차이(0~1), 들은 글, 화면 글.
 *   이미 있는 항목은 건너뛰어 이어 간다(--again이면 다시).
 * - 받아쓰기는 짧은 말(0.7초 아래)과 사람 이름을 자주 틀린다. 차이가 큰 줄은 사람이나 세션이 읽고 판정한다.
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { type ContextCue, transcriptCues } from "@/lib/context/cues";
import { editDistance, normalizeJa } from "@/lib/context/match";
import { loadContextTranscript } from "@/lib/context/server";
import { shownText } from "@/lib/context/spoken-part";
import { chunkText } from "@/lib/transcript/whisper-json";
import { listJobs } from "./jobs";
import { toWav, whisper } from "./tools";
import type { FileJob } from "./transcribe-file";
import { readWav, sliceWav } from "./wav";

const { values: args } = parseArgs({
  options: {
    book: { type: "string", default: "ilmuta" },
    items: { type: "string", default: "" },
    jobs: { type: "string", default: "2" },
    threads: { type: "string", default: "4" },
    again: { type: "boolean", default: false },
  },
});
const root = process.cwd();
const model =
  process.env.WHISPER_MODEL ??
  path.join(homedir(), ".cache/whisper/ggml-large-v3-turbo.bin");
const outDir = path.join(root, "private/compare", args.book);
/** 줄 앞뒤에 더 듣는 길이(초) */
const MARGIN = 0.12;
/** 창을 줄여 빨리 듣는다(768이면 약 15초까지). 더 긴 줄이 든 묶음은 온 창으로 */
const SHORT_CTX = 768;
const SHORT_SEC = 14;

/** 한자를 카드에 달린 읽는 법으로 풀어, 표기만 다른 글을 같게 본다 */
function plainForms(cue: ContextCue, text: string): string[] {
  const rubies = (cue.card?.sentences ?? [])
    .flatMap((s) => s.ruby)
    .filter((r) => r.reading)
    .sort((a, b) => b.text.length - a.text.length);
  const kana = rubies.reduce(
    (t, r) => t.replaceAll(r.text, r.reading ?? r.text),
    text,
  );
  return [normalizeJa(text), normalizeJa(kana)];
}

function difference(cue: ContextCue, heard: string): number {
  const shown = shownText(cue);
  const h = plainForms(cue, heard);
  const s = plainForms(cue, shown);
  return Math.min(
    ...h.map((a, i) => {
      const long = Math.max([...a].length, [...s[i]].length);
      return long === 0 ? 0 : editDistance(a, s[i]) / long;
    }),
  );
}

async function compare(job: FileJob): Promise<void> {
  const out = path.join(outDir, `${job.item}.tsv`);
  if (!args.again && existsSync(out)) return;
  const t = loadContextTranscript(args.book, job.item, () => true);
  if (!t) return;
  const cues = transcriptCues(t);
  const dir = await mkdtemp(path.join(tmpdir(), "compare-"));
  try {
    const wav = path.join(dir, "all.wav");
    await toWav(job.src, wav);
    const pcm = readWav(readFileSync(wav));
    const heard = new Map<ContextCue, string>();
    for (const lang of ["ko", "ja"] as const)
      for (const long of [false, true]) {
        const group = cues.filter(
          (c) => c.lang === lang && c.end - c.start > SHORT_SEC === long,
        );
        const files = await Promise.all(
          group.map(async (c) => {
            const f = path.join(dir, `${c.start}-${lang}.wav`);
            await writeFile(
              f,
              sliceWav(pcm, Math.max(0, c.start - MARGIN), c.end + MARGIN),
            );
            return f;
          }),
        );
        const found = await whisper(files, lang, {
          model,
          threads: Number(args.threads),
          audioCtx: long ? 0 : SHORT_CTX,
        });
        group.forEach((c, i) => {
          heard.set(c, chunkText(found[i]).replace(/\s+/gu, " ").trim());
        });
      }
    const rows = cues.map((c) => {
      const h = heard.get(c) ?? "";
      return [
        c.start,
        c.end,
        c.lang,
        difference(c, h).toFixed(2),
        h,
        shownText(c),
      ].join("\t");
    });
    await writeFile(out, `${rows.join("\n")}\n`);
    console.log(`${job.item} ${rows.length}줄`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const wanted = args.items.split(",").filter(Boolean);
const queue = listJobs({
  ilmuta: path.join(root, "media/ilmuta"),
  ilmunta: path.join(root, "media/ilmunta"),
})
  .filter((j) => j.book === args.book)
  .filter(
    (j) => wanted.length === 0 || wanted.some((w) => j.item.startsWith(w)),
  );
async function main() {
  await mkdir(outDir, { recursive: true });
  await Promise.all(
    Array.from({ length: Number(args.jobs) }, async () => {
      for (let j = queue.shift(); j; j = queue.shift()) await compare(j);
    }),
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
