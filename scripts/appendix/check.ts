/**
 * 특별 부록 글 파일(content/textbook/ilmuta-appendix.json, git 밖)을 점검한다.
 *
 *   pnpm appendix:check            # CONTENT_DIR(기본 ./content)의 파일
 *
 * 수·시·분·월·날짜를 읽는 줄은 받아쓰기가 아니라 일본어 수 읽기 규칙(src/lib/appendix/numbers.ts)과 대조하고,
 * 차례·길이·뜻 빠짐·겹친 표 칸을 본다. 줄 글은 찍지 않고 항목·줄 번호·규칙 읽기만 찍는다.
 */
import { checkAppendix } from "@/lib/appendix/check";
import { loadIlmutaAppendix } from "@/lib/appendix/load";

const data = loadIlmutaAppendix();
if (!data) {
  console.error("부록 글 파일이 없다: content/textbook/ilmuta-appendix.json");
  process.exit(1);
}
const problems = checkAppendix(data);
const lines = data.items.reduce((n, i) => n + i.lines.length, 0);
const ruled = data.items.reduce(
  (n, i) => n + i.lines.filter((l) => l.n !== undefined).length,
  0,
);
console.log(
  `항목 ${data.items.length}개, 줄 ${lines}개, 규칙으로 대조한 수 줄 ${ruled}개, 문제 ${problems.length}개`,
);
for (const p of problems)
  console.log(`- ${p.item}${p.line ? ` ${p.line}번째 줄` : ""}: ${p.message}`);
if (problems.length > 0) process.exitCode = 1;
