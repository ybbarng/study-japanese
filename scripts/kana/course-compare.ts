/**
 * 가나 과정 짜임 견주기: 일무따 1월분(0~18강) 낱말에서 가나 글자가 언제·얼마나 나오는지 보고,
 * 후보 짜임마다 "날마다 그날 들은 강의 낱말 중 배운 글자로 읽을 수 있는 비율"을 낸다.
 *
 *   pnpm kana:course [--content <content 폴더>]
 *
 * 교재(content/textbook/ilmuta.json)는 git 밖이다. 출력에는 교재 낱말 글자를 찍지 않고
 * 비율·개수·글자 수만 찍는다.
 */
import { parseArgs } from "node:util";
import {
  type CourseDay,
  canRead,
  isKanaWord,
  learnedByDay,
  lectureOfDay,
  orderViolations,
  packDays,
  readableCurve,
  unit,
  unitLoad,
  unitsOf,
} from "../../src/lib/kana/course";
import { cardId } from "../../src/lib/kana/data";
import { COURSE_ORDER, courseDays } from "../../src/lib/kana/lessons";
import { tokenize } from "../../src/lib/kana/text";
import { loadIlmuta } from "../../src/lib/textbook/load";

const { values } = parseArgs({
  options: { content: { type: "string" } },
});
const book = loadIlmuta(values.content);
if (!book) {
  console.error("교재 데이터가 없습니다(content/textbook/ilmuta.json, git 밖)");
  process.exit(1);
}

/** 강 번호 → 그 강 단어 코너 낱말의 가나(읽는 법이 있으면 읽는 법) */
const wordsByLecture = new Map<number, string[]>();
for (const l of book.lessons) {
  if (l.no > 18) continue;
  const words = l.examples
    .filter((e) => e.kind === "words")
    .flatMap((e) => e.sentences.map((s) => (s.reading ?? s.ja).trim()));
  wordsByLecture.set(l.no, words);
}
const wordsOf = (no: number) => wordsByLecture.get(no) ?? [];

// ── 글자가 언제·얼마나 나오나 ──
const allWords = [...wordsByLecture.entries()].flatMap(([no, ws]) =>
  ws.map((w) => ({ no, w })),
);
const kanaWords = allWords.filter((x) => isKanaWord(x.w));
console.log(
  `0~18강 단어 ${allWords.length}개, 가나로만 읽히는 것 ${kanaWords.length}개(읽는 법이 없는 한자 낱말은 뺌)`,
);

/** 단위가 낱말에 나오는 무게: 앞 강일수록 무겁게(곧 들을 강의 낱말을 먼저 읽게) */
function unitWeight(id: string): number {
  const u = unit(id);
  const cards = new Set(u.sounds.map((s) => cardId(u.script, s)));
  let w = 0;
  for (const { no, w: word } of kanaWords) {
    const units = tokenize(word);
    const hit = units.filter((x) => {
      const script = /[ァ-ヺー]/.test(x.text) ? "kata" : "hira";
      if (x.soundId) return cards.has(cardId(script, x.soundId));
      return (
        (u.marks ?? []).includes(x.mark as never) &&
        (x.mark === "chouon" ? "kata" : script) === u.script
      );
    }).length;
    w += hit / units.length / (1 + no / 6);
  }
  return w;
}

/** 선후를 지키며 무게/짐이 큰 단위부터 고른다 */
function greedy(pool: string[], fixedHead: string[] = []): string[] {
  const order = [...fixedHead];
  const left = pool.filter((id) => !order.includes(id));
  while (left.length) {
    const ready = left.filter((id) =>
      (unit(id).after ?? []).every((a) => order.includes(a)),
    );
    ready.sort(
      (a, b) =>
        unitWeight(b) / Math.max(unitLoad(unit(b)), 1) -
          unitWeight(a) / Math.max(unitLoad(unit(a)), 1) ||
        pool.indexOf(a) - pool.indexOf(b),
    );
    const pick = ready[0];
    order.push(pick);
    left.splice(left.indexOf(pick), 1);
  }
  return order;
}

const hira = unitsOf("hira").map((u) => u.id);
const kata = unitsOf("kata").map((u) => u.id);
// 가타카나 기본 순서: 장음 ー는 첫 가타카나와 함께(외래어에 늘 나온다), 촉음·외래어 조합은 끝
const kataGojuon = [
  "k-a",
  "k-k",
  "k-chouon",
  ...kata.filter((id) => !["k-a", "k-k", "k-chouon"].includes(id)),
];

const CANDIDATES: Record<string, string[]> = {
  "A 오십음도 그대로, 히라가나 → 가타카나": [...hira, ...kataGojuon],
  "B 행은 지키되 일찍 많이 나오는 행 먼저(히라가나 안에서), 그 뒤 가타카나": [
    ...greedy(hira),
    ...kataGojuon,
  ],
  "C 행은 지키되 일찍 많이 나오는 단위 먼저(가타카나도 섞어)": greedy([
    ...hira,
    ...kataGojuon,
  ]),
  "D 기본 행은 오십음도, 촉음 っ만 앞당김(か행 뒤)": [
    "h-a",
    "h-k",
    "h-sokuon",
    ...hira.filter((id) => !["h-a", "h-k", "h-sokuon"].includes(id)),
    ...kataGojuon,
  ],
};

const pct = (x: number | null) =>
  x === null ? "  -" : String(Math.round(x * 100)).padStart(3);

function summary(name: string, order: string[], fixed?: CourseDay[]) {
  const bad = orderViolations(order);
  const days: CourseDay[] = fixed ?? packDays(order);
  const curve = readableCurve(days, wordsOf);
  const vals = curve.filter((x): x is number => x !== null);
  const avg = (xs: number[]) =>
    xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  const first14 = curve.slice(0, 14).filter((x): x is number => x !== null);
  const reach = (t: number) => curve.findIndex((x) => x !== null && x >= t) + 1;
  const loads = days.map((d) =>
    d.kind === "new" ? d.units.reduce((n, u) => n + unitLoad(u), 0) : 0,
  );
  const newChars = days.map((d) =>
    d.kind === "new" ? d.units.reduce((n, u) => n + u.sounds.length, 0) : 0,
  );
  // 강 전체로 본 누적: 그날까지 들은 강 낱말 전체 중 읽을 수 있는 비율
  const learned = learnedByDay(days);
  const cum = Array.from({ length: 31 }, (_, i) => {
    const heard = kanaWords.filter((x) => x.no <= lectureOfDay(i + 1));
    if (heard.length === 0) return null;
    const l = learned[Math.min(i, learned.length - 1)];
    return heard.filter((x) => canRead(x.w, l)).length / heard.length;
  });
  console.log(`\n■ ${name}`);
  if (bad.length) console.log(`  선후 어김: ${bad.join(", ")}`);
  console.log(
    `  날 ${days.length}일(점검 ${days.filter((d) => d.kind === "check").length}) · 하루 짐 최대 ${Math.max(...loads).toFixed(1)} · 하루 새 글자 최대 ${Math.max(...newChars)}`,
  );
  console.log(
    `  그날 강의 낱말 읽기 평균: 1월 전체 ${pct(avg(vals))}% · 첫 2주 ${pct(avg(first14))}% · 50% 넘는 날 ${reach(0.5) || "-"}일째 · 80% 넘는 날 ${reach(0.8) || "-"}일째`,
  );
  console.log(`  날마다(%): ${curve.map(pct).join("")}`);
  console.log(`  누적(%):   ${cum.map(pct).join("")}`);
  console.log(
    `  차례: ${days
      .map((d, i) =>
        d.kind === "check"
          ? `${i + 1}:점검`
          : `${i + 1}:${d.units.map((u) => u.id).join("+")}`,
      )
      .join(" ")}`,
  );
  return avg(vals);
}

for (const [name, order] of Object.entries(CANDIDATES)) summary(name, order);
// 실제 레슨(lessons.ts): A를 바탕으로 손으로 날을 나눈 것(글자 종류가 바뀌는 날에서 끊고, 요음은 둘로)
summary("지금 레슨(lessons.ts)", COURSE_ORDER, courseDays());
