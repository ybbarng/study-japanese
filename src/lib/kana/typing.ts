import { cardId, getSound, type SoundKind } from "./data";
import type { Lesson, Word } from "./lessons";
import { type Rng, shuffle } from "./quiz";
import { type Mark, scriptOf, tokenize } from "./text";

/**
 * 하루 레슨의 "입력" 단계: 그날 배운 글자로 된 낱말을 로마자로 쳐서 가나로 만든다.
 * 주말 문장 쓰기를 폰 Gboard(일본어 QWERTY)·맥 일본어 입력기의 로마자 입력으로 하므로,
 * 글자를 배우는 날 그 글자를 치는 법도 함께 익힌다.
 */

/** 입력 단계에서 치는 낱말 수(하루 짐이 1~2분 늘어나는 정도) */
export const TYPE_SIZE = 3;

export interface TypingExample {
  kana: string;
  /** 그대로 칠 키 */
  keys: string;
  /** 잘못 친 보기: 이 키를 치면 원하지 않은 이 가나가 나온다(예: honya → ほにゃ) */
  wrong?: boolean;
}

export interface TypingRule {
  id: string;
  /** 이 규칙을 가르치는 날의 단위(course.ts). 그 단위가 든 레슨 입력 단계 첫 화면에 나온다 */
  unit: string;
  title: string;
  body: string;
  examples: TypingExample[];
  /** 이 규칙이 쓰이는 낱말을 알아보는 단서 */
  soundIds?: string[];
  kinds?: SoundKind[];
  marks?: Mark[];
  katakana?: boolean;
  /** 히라가나로 길게 읽는 모음 겹침(おう·えい·ああ 등) */
  hiraLong?: boolean;
}

/** 입력 규칙. 글자를 배우는 날 차례대로. 말투는 사이트와 같은 해요체 */
export const TYPING_RULES: readonly TypingRule[] = [
  {
    id: "romaji",
    unit: "h-a",
    title: "소리대로 로마자로 쳐요",
    body: "일본어 입력기는 로마자를 치면 가나로 바꿔 줘요. 모음은 a·i·u·e·o, 그 밖의 글자는 자음 + 모음(ka·ki·ku…)이에요. 입력기에서 가나에 밑줄이 그어지면 Enter로 확정하고, 한 번 더 Enter를 누르면 확인돼요. 입력기가 없으면 아래 '화면 로마자 버튼'으로 쳐도 돼요.",
    examples: [
      { kana: "あい", keys: "ai" },
      { kana: "いえ", keys: "ie" },
    ],
  },
  {
    id: "shi",
    unit: "h-s",
    title: "し는 shi도 si도 돼요",
    body: "し는 소리대로 shi로 쳐도, 줄여서 si로 쳐도 같은 し가 나와요. 편한 쪽으로 치면 돼요.",
    examples: [
      { kana: "すし", keys: "sushi" },
      { kana: "すし", keys: "susi" },
    ],
    soundIds: ["shi"],
  },
  {
    id: "chi-tsu",
    unit: "h-t",
    title: "ち는 chi·ti, つ는 tsu·tu",
    body: "ち는 chi나 ti, つ는 tsu나 tu로 쳐요. 둘 다 같은 글자가 나와요.",
    examples: [
      { kana: "ちかてつ", keys: "chikatetsu" },
      { kana: "ちかてつ", keys: "tikatetu" },
    ],
    soundIds: ["chi", "tsu"],
  },
  {
    id: "fu",
    unit: "h-h",
    title: "ふ는 fu도 hu도 돼요",
    body: "ふ는 fu나 hu로 쳐요. は행(ha·hi·fu·he·ho) 가운데 ふ만 f로도 칠 수 있어요.",
    examples: [
      { kana: "ふね", keys: "fune" },
      { kana: "ふね", keys: "hune" },
    ],
    soundIds: ["fu"],
  },
  {
    id: "n",
    unit: "h-w",
    title: "ん은 nn으로 쳐요",
    body: "ん은 n을 두 번(nn) 쳐요. 뒤에 모음이나 y가 오면 n 하나로는 な·にゃ 같은 다른 글자가 되니 꼭 nn이에요. 다른 자음 앞에서는 n 하나로도 되지만, 늘 nn으로 치는 버릇을 들이면 틀리지 않아요.",
    examples: [
      { kana: "ほん", keys: "honn" },
      { kana: "ほんや", keys: "honnya" },
      { kana: "ほにゃ", keys: "honya", wrong: true },
    ],
    soundIds: ["n"],
  },
  {
    id: "wo",
    unit: "h-w",
    title: "を는 wo로 쳐요",
    body: "を는 소리가 お(오)와 같지만 칠 때는 wo예요. o로 치면 お가 나와요.",
    examples: [{ kana: "ほんを", keys: "honnwo" }],
    soundIds: ["wo"],
  },
  {
    id: "di-du",
    unit: "h-d",
    title: "ぢ는 di, づ는 du",
    body: "ぢ·づ는 소리가 じ·ず와 같지만 칠 때는 di·du예요. 소리대로 ji·zu로 치면 じ·ず가 나와요.",
    examples: [
      { kana: "はなぢ", keys: "hanadi" },
      { kana: "つづく", keys: "tsuduku" },
    ],
    soundIds: ["di", "du"],
  },
  {
    id: "yoon",
    unit: "h-yoon",
    title: "요음은 한 덩이로: kya·sha·cho",
    body: "きゃ는 き와 작은 ゃ를 따로 치지 않고 kya로 한 번에 쳐요. しゃ는 sha(sya), ちょ는 cho(tyo)처럼 자음 뒤에 ya·yu·yo를 붙이면 돼요.",
    examples: [
      { kana: "おちゃ", keys: "ocha" },
      { kana: "しゃしん", keys: "shashinn" },
      { kana: "きょう", keys: "kyou" },
    ],
    kinds: ["yoon"],
  },
  {
    id: "sokuon",
    unit: "h-sokuon",
    title: "작은 っ는 다음 자음을 두 번",
    body: "작은 っ는 따로 치지 않고 바로 뒤 글자의 자음을 두 번 쳐요. きって는 ki-tte, ちょっと는 cho-tto예요. っ만 따로 쳐야 할 때는 xtu(또는 ltu)예요.",
    examples: [
      { kana: "きって", keys: "kitte" },
      { kana: "ちょっと", keys: "chotto" },
      { kana: "っ", keys: "xtu" },
    ],
    marks: ["sokuon"],
  },
  {
    id: "hira-long",
    unit: "h-sokuon",
    title: "히라가나 긴 소리는 쓰인 글자대로",
    body: "おとうさん은 '오토-상'으로 길게 읽지만 칠 때는 쓰인 글자대로 o-to-u-sa-nn이에요. 소리가 아니라 글자를 보고 쳐요. '-'(장음 ー)는 가타카나 낱말에만 써요.",
    examples: [
      { kana: "おとうさん", keys: "otousann" },
      { kana: "おかあさん", keys: "okaasann" },
    ],
    hiraLong: true,
  },
  {
    id: "katakana",
    unit: "k-a",
    title: "가타카나는 쳐서 바꿔요",
    body: "가타카나도 로마자로 똑같이 쳐요. 입력기에서는 먼저 히라가나로 나오니, 맥·윈도우는 F7(맥은 control+K도 돼요), 폰 Gboard는 후보 줄에서 가타카나를 고르면 돼요. 여기서는 히라가나로 쳐도 맞게 봐요.",
    examples: [{ kana: "ココア", keys: "kokoa" }],
    katakana: true,
  },
  {
    id: "chouon",
    unit: "k-chouon",
    title: "장음 ー는 '-' 키",
    body: "가타카나의 긴 소리 ー는 키보드의 '-'(빼기) 키로 쳐요. ケーキ는 ke-ki예요. Gboard는 숫자·기호 쪽에 있어요.",
    examples: [
      { kana: "ケーキ", keys: "ke-ki" },
      { kana: "コーヒー", keys: "ko-hi-" },
    ],
    marks: ["chouon"],
  },
  {
    id: "ext",
    unit: "k-ext",
    title: "외래어 소리와 작은 글자 따로 치기",
    body: "ファ는 fa, フェ는 fe, ティ는 thi, ディ는 dhi로 한 번에 쳐요. 작은 ァィゥェォ만 따로 쳐야 할 때는 앞에 x나 l을 붙여요(xa·li). ti로 치면 ち가 나오니 ティ는 thi예요.",
    examples: [
      { kana: "カフェ", keys: "kafe" },
      { kana: "パーティー", keys: "pa-thi-" },
      { kana: "ァ", keys: "xa" },
    ],
    kinds: ["extended"],
  },
];

/** 이 레슨에서 새로 가르치는 입력 규칙(그날 단위에 묶인 것) */
export function rulesOfLesson(lesson: Pick<Lesson, "units">): TypingRule[] {
  return TYPING_RULES.filter((r) => lesson.units.includes(r.unit));
}

/** 이 레슨 앞날까지 이미 배운 입력 규칙(지난 규칙 다시 보기용) */
export function rulesBefore(
  lessons: readonly Pick<Lesson, "id" | "units">[],
  lessonId: string,
): TypingRule[] {
  const units = new Set<string>();
  for (const l of lessons) {
    if (l.id === lessonId) break;
    for (const u of l.units) units.add(u);
  }
  return TYPING_RULES.filter((r) => units.has(r.unit));
}

const LONG_PAIRS =
  /(あ|か|さ|た|な|は|ま|や|ら|わ|が|ざ|だ|ば|ぱ|ゃ)あ|(い|き|し|ち|に|ひ|み|り|ぎ|じ|び|ぴ)い|(う|く|す|つ|ぬ|ふ|む|ゆ|る|ぐ|ず|ぶ|ぷ|ゅ)う|(え|け|せ|て|ね|へ|め|れ|げ|ぜ|で|べ|ぺ)[いえ]|(お|こ|そ|と|の|ほ|も|よ|ろ|ご|ぞ|ど|ぼ|ぽ|ょ)[うお]/;

/** 이 낱말을 칠 때 이 규칙이 쓰이는지 */
export function usesRule(word: string, rule: TypingRule): boolean {
  const units = tokenize(word);
  if (rule.katakana) return scriptOf(word) === "kata";
  if (rule.hiraLong) return scriptOf(word) === "hira" && LONG_PAIRS.test(word);
  return units.some(
    (u) =>
      (u.soundId !== undefined &&
        (rule.soundIds?.includes(u.soundId) ||
          rule.kinds?.includes(getSound(u.soundId).kind))) ||
      (u.mark !== undefined && rule.marks?.includes(u.mark)),
  );
}

/**
 * 입력 단계에서 칠 낱말. 레슨 낱말(세션이 고른 것, 교재 글 아님)에서
 * ① 그날 새 입력 규칙마다 그 규칙이 쓰이는 낱말을 하나씩 먼저 ② 남은 자리는 그날 새 글자가 든 낱말
 * ③ 그래도 모자라면 나머지에서 고른다. 같은 점수 안에서는 섞는다.
 */
export function pickTypeWords(
  lesson: Pick<Lesson, "units" | "words" | "script" | "sounds">,
  rng: Rng,
  size = TYPE_SIZE,
): Word[] {
  const pool = shuffle(lesson.words, rng);
  const picked: Word[] = [];
  const take = (w: Word | undefined) => {
    if (w && !picked.includes(w) && picked.length < size) picked.push(w);
  };
  // 후보 낱말이 적은 규칙부터 고른다. わ행 날 を 낱말은 ほんをよむ 하나뿐인데, ん 규칙이 먼저
  // 그 낱말을 가져가면 を 규칙 몫이 비어 새 규칙 연습이 한 낱말로 줄었다(섞는 차례에 따라 들쭉날쭉)
  const rules = rulesOfLesson(lesson)
    .map((rule) => ({
      rule,
      n: pool.filter((w) => usesRule(w.kana, rule)).length,
    }))
    .sort((a, b) => a.n - b.n);
  for (const { rule } of rules)
    take(pool.find((w) => !picked.includes(w) && usesRule(w.kana, rule)));
  const today = new Set(lesson.sounds.map((s) => cardId(lesson.script, s)));
  const hasToday = (w: Word) =>
    tokenize(w.kana).some(
      (u) =>
        u.soundId !== undefined &&
        today.has(cardId(scriptOf(w.kana), u.soundId)),
    );
  for (const w of pool) if (hasToday(w)) take(w);
  for (const w of pool) take(w);
  return picked;
}

/**
 * 로마자 힌트를 얼마나 보일지.
 * - always: 처음부터 칠 철자를 보인다
 * - after-miss: 숨겨 두고 한 번 틀리면 보인다
 * - on-request: 숨겨 두고, 틀리면 "칠 철자 보기" 단추만 나온다(스스로 떠올리게)
 */
export type TypeHint = "always" | "after-miss" | "on-request";

const EASIER: Record<TypeHint, TypeHint> = {
  always: "always",
  "after-miss": "always",
  "on-request": "after-miss",
};

/**
 * 과정의 날(1~25)에 따라 힌트를 줄인다: 1주(1~7일) 늘 보임, 2주(8~14일) 틀릴 때만,
 * 3주(15일~)부터 숨김. 그날 새로 배운 입력 규칙이 쓰이는 낱말은 한 단계 쉽게 둔다
 * (규칙을 처음 써 보는 날 막히지 않게).
 */
export function typeHintFor(day: number, usesNewRule: boolean): TypeHint {
  const base: TypeHint =
    day <= 7 ? "always" : day <= 14 ? "after-miss" : "on-request";
  return usesNewRule ? EASIER[base] : base;
}

/** 지금 칠 철자를 보일지: 힌트 단계, 이 낱말에서 틀린 횟수, 단추로 보기를 눌렀는지 */
export function showKeys(
  hint: TypeHint,
  misses: number,
  requested: boolean,
): boolean {
  if (hint === "always") return true;
  if (hint === "after-miss") return misses > 0 || requested;
  return requested;
}

/**
 * "칠 철자 보기" 단추를 보일지. 숨김 단계에서 한 번 틀린 뒤에만(먼저 스스로 떠올려 보게).
 * 틀릴 때만 단계는 틀리면 철자가 저절로 보이므로 단추가 필요 없다.
 */
export function showKeysButton(
  hint: TypeHint,
  misses: number,
  requested: boolean,
): boolean {
  return hint === "on-request" && misses > 0 && !requested;
}
