// 일본어 수 읽기 규칙. 부록 숫자 화면의 표를 만들고, 받아 적은 부록 줄이 규칙과 맞는지 대조할 때 쓴다.
// 화면을 모르는 순수 함수다. 소리가 둘인 수(4 よん·し, 7 なな·しち, 9 きゅう·く)는 대표 읽기 하나를
// 고르고(`readNumber`), 둘 다 맞게 보는 대조는 `numberReadings`가 한다.

const ONES = [
  "",
  "いち",
  "に",
  "さん",
  "よん",
  "ご",
  "ろく",
  "なな",
  "はち",
  "きゅう",
];

/** 백 자리: 3 さんびゃく(탁음), 6 ろっぴゃく·8 はっぴゃく(촉음+반탁음) */
const HUNDREDS = [
  "",
  "ひゃく",
  "にひゃく",
  "さんびゃく",
  "よんひゃく",
  "ごひゃく",
  "ろっぴゃく",
  "ななひゃく",
  "はっぴゃく",
  "きゅうひゃく",
];

/** 천 자리: 3 さんぜん(탁음), 8 はっせん(촉음). 1000은 いっせん이 아니라 せん */
const THOUSANDS = [
  "",
  "せん",
  "にせん",
  "さんぜん",
  "よんせん",
  "ごせん",
  "ろくせん",
  "ななせん",
  "はっせん",
  "きゅうせん",
];

const TENS = [
  "",
  "じゅう",
  "にじゅう",
  "さんじゅう",
  "よんじゅう",
  "ごじゅう",
  "ろくじゅう",
  "ななじゅう",
  "はちじゅう",
  "きゅうじゅう",
];

/** 1~9999. 만 자리 앞에 올 때(1万)는 いち를 붙여야 해서 head로 구별한다 */
function belowTenThousand(n: number, beforeMan: boolean): string {
  const th = Math.floor(n / 1000);
  const hu = Math.floor(n / 100) % 10;
  const te = Math.floor(n / 10) % 10;
  const on = n % 10;
  // 1000万은 いっせんまん으로 읽는다
  const thousand =
    th === 1 && beforeMan && n === 1000 ? "いっせん" : THOUSANDS[th];
  return thousand + HUNDREDS[hu] + TENS[te] + ONES[on];
}

/** 0~9999_9999의 대표 읽기(히라가나). 범위 밖이거나 정수가 아니면 던진다 */
export function readNumber(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 99_999_999)
    throw new RangeError(`읽을 수 없는 수: ${n}`);
  if (n === 0) return "ゼロ";
  const man = Math.floor(n / 10_000);
  const rest = n % 10_000;
  const head = man > 0 ? `${belowTenThousand(man, true)}まん` : "";
  return head + (rest > 0 ? belowTenThousand(rest, false) : "");
}

/** 대표 읽기에 4·7·9의 다른 소리와 0의 れい를 더한, 맞다고 볼 읽기 전부 */
export function numberReadings(n: number): string[] {
  const out = new Set([readNumber(n)]);
  if (n === 0) out.add("れい").add("ぜろ");
  const alt: Record<number, string> = { 4: "し", 7: "しち", 9: "く" };
  if (alt[n]) out.add(alt[n]);
  // 70·700·7000처럼 7이 자리 앞에 올 때 しち로 읽기도 한다
  if (n === 70) out.add("しちじゅう");
  return [...out];
}

/** 받아 적은 읽기가 이 수의 규칙과 맞는지(띄어쓰기·장음 부호·문장 부호는 무시) */
export function matchesNumber(n: number, reading: string): boolean {
  return matchesRule("number", n, reading);
}

/** 수에 붙는 말마다 읽는 규칙 */
export type NumberRule = "number" | "hour" | "minute" | "month" | "day";

/** 1~12시: 4 よじ, 7 しちじ, 9 くじ */
export function readHour(n: number): string {
  const special: Record<number, string> = { 4: "よ", 7: "しち", 9: "く" };
  return `${special[n] ?? readNumber(n)}じ`;
}

/**
 * 분: 끝자리 1·3·4·6·8·10에서 ぷん(いっぷん·さんぷん·よんぷん·ろっぷん·はっぷん·じゅっぷん),
 * 나머지는 ふん. 20·30처럼 10으로 끝나도 じゅっぷん 꼴이다
 */
export function readMinute(n: number): string {
  if (n === 0) return "れいふん";
  const ones = n % 10;
  const head = n - ones;
  const headReading = head > 0 ? readNumber(head) : "";
  if (ones === 0) return `${headReading.replace(/じゅう$/, "じゅっ")}ぷん`;
  const tail: Record<number, string> = {
    1: "いっぷん",
    2: "にふん",
    3: "さんぷん",
    4: "よんぷん",
    5: "ごふん",
    6: "ろっぷん",
    7: "ななふん",
    8: "はっぷん",
    9: "きゅうふん",
  };
  return headReading + tail[ones];
}

/** 1~12월: 4 しがつ, 7 しちがつ, 9 くがつ */
export function readMonth(n: number): string {
  const special: Record<number, string> = { 4: "し", 7: "しち", 9: "く" };
  return `${special[n] ?? readNumber(n)}がつ`;
}

/** 날짜 1~10일·14·20·24일은 고유어 읽기, 나머지는 한자어 + にち(17 じゅうしち, 19 じゅうく) */
export function readDay(n: number): string {
  const native: Record<number, string> = {
    1: "ついたち",
    2: "ふつか",
    3: "みっか",
    4: "よっか",
    5: "いつか",
    6: "むいか",
    7: "なのか",
    8: "ようか",
    9: "ここのか",
    10: "とおか",
    14: "じゅうよっか",
    20: "はつか",
    24: "にじゅうよっか",
  };
  if (native[n]) return native[n];
  const ones = n % 10;
  const tens = n - ones;
  const onesReading: Record<number, string> = { 7: "しち", 9: "く" };
  const tail = ones === 0 ? "" : (onesReading[ones] ?? readNumber(ones));
  return `${tens ? readNumber(tens) : ""}${tail}にち`;
}

const READ: Record<NumberRule, (n: number) => string> = {
  number: readNumber,
  hour: readHour,
  minute: readMinute,
  month: readMonth,
  day: readDay,
};

/** 이 규칙의 대표 읽기 */
export function readByRule(rule: NumberRule, n: number): string {
  return READ[rule](n);
}

/** 받아 적은 읽기가 규칙과 맞는지. 수만 읽을 때는 4·7·9의 다른 소리도 맞다고 본다 */
export function matchesRule(
  rule: NumberRule,
  n: number,
  reading: string,
): boolean {
  const norm = normalizeReading(reading);
  const ok = rule === "number" ? numberReadings(n) : [readByRule(rule, n)];
  return ok.some((r) => normalizeReading(r) === norm);
}

/** 견주기 전에 가타카나를 히라가나로, 공백·문장 부호를 뺀다 */
export function normalizeReading(s: string): string {
  return s
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s、。・,.!?！？「」『』…]/g, "");
}
