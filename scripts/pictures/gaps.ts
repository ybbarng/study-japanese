import { existsSync } from "node:fs";
import path from "node:path";
import {
  NO_DRAW_KIND_LABEL,
  type NoDrawKind,
  noDrawKind,
} from "@/lib/pictures/no-draw";
import { contentDir } from "@/lib/textbook/load";
import { collectScreenWords } from "./screen-words";

// 화면 낱말은 모두 그림(그린 그림·그림 문자)이 있거나 그리지 않는 표(no-draw-words.ts)에 있어야 한다.
// 교재 글(content/)은 git 밖이라 시험 대신 이 명령으로 본다. content가 없으면 건너뛴다.
//   `CONTENT_DIR=<content 폴더> pnpm pictures:gaps`          빠진 낱말이 있으면 실패(끝 코드 1)
//   `... pnpm pictures:gaps -- --list`                       빠진 낱말을 뜻·뜨는 곳과 함께 찍는다
//   `... pnpm pictures:gaps -- --no-draw`                    그리지 않는 낱말을 갈래별로 찍는다
// 낱말 하나와 뜻만 찍는다(교재 문장을 찍지 않는다).

const dir = contentDir();
if (!existsSync(path.join(dir, "textbook", "ilmuta.json"))) {
  console.log(`content가 없어 건너뜁니다: ${dir}`);
  process.exit(0);
}
const words = collectScreenWords(dir, process.env.TRANSCRIPTS);
if (!words) {
  console.log(`일무따 교재를 읽지 못해 건너뜁니다: ${dir}`);
  process.exit(0);
}

const all = [...words.values()];
const by = (s: string) => all.filter((w) => w.status === s);
const missing = by("missing");
const noDraw = by("noDraw");
const kinds = new Map<NoDrawKind, typeof all>();
for (const w of noDraw) {
  const k = noDrawKind(w.ja) as NoDrawKind;
  kinds.set(k, [...(kinds.get(k) ?? []), w]);
}

console.log(
  `화면 낱말 ${all.length}개: 그린 그림 ${by("picture").length}, 그림 문자 ${by("emoji").length}, 그리지 않음 ${noDraw.length}, 빠짐 ${missing.length}`,
);
for (const [k, ws] of [...kinds].sort((a, b) => b[1].length - a[1].length))
  console.log(`  그리지 않음 · ${NO_DRAW_KIND_LABEL[k]}: ${ws.length}`);

if (process.argv.includes("--no-draw"))
  for (const [k, ws] of kinds)
    console.log(`\n[${k}] ${ws.map((w) => `${w.ja}(${w.ko})`).join(" ")}`);

if (missing.length > 0) {
  if (process.argv.includes("--list"))
    for (const w of missing)
      console.log(`${w.ja}\t${w.ko}\t${[...w.places].join(", ")}`);
  else
    console.log(
      `빠진 낱말: ${missing.map((w) => w.ja).join(" ")}\n그림을 그리거나 src/lib/pictures/no-draw-words.ts에 갈래와 함께 넣으세요(docs/pictures.md).`,
    );
  process.exit(1);
}
