import { type CardId, cardId, getSound, type Script } from "./data";
import { type Mark, tokenize } from "./text";

/**
 * 가나 과정 설계 도구. 레슨(lessons.ts)을 짤 때 후보 짜임을 견주려고 쓴다
 * (scripts/kana/course-compare.ts). 화면은 쓰지 않는다.
 *
 * - 단위(unit): 한 번에 배우는 묶음. 오십음도 한 행(あ행), 탁음 한 행, 요음 묶음, 표시(っ·ー).
 *   행을 쪼개지 않는다: 표로 기억하고 연상 힌트·써 보기도 행 단위로 짜여 있다.
 * - 날(day): 새 글자 날(단위 몇 개) 또는 점검일(새 글자 없음).
 */

export interface CourseUnit {
  id: string;
  script: Script;
  sounds: string[];
  marks?: Mark[];
  /** 이 단위를 배우려면 먼저 배워야 하는 단위 id(탁음은 바탕 행 뒤 등) */
  after?: string[];
}

export type CourseDay =
  | { kind: "new"; units: CourseUnit[] }
  | { kind: "check" };

const ROWS: Record<string, string[]> = {
  a: ["a", "i", "u", "e", "o"],
  k: ["ka", "ki", "ku", "ke", "ko"],
  s: ["sa", "shi", "su", "se", "so"],
  t: ["ta", "chi", "tsu", "te", "to"],
  n: ["na", "ni", "nu", "ne", "no"],
  h: ["ha", "hi", "fu", "he", "ho"],
  m: ["ma", "mi", "mu", "me", "mo"],
  y: ["ya", "yu", "yo"],
  r: ["ra", "ri", "ru", "re", "ro"],
  w: ["wa", "wo", "n"],
  g: ["ga", "gi", "gu", "ge", "go"],
  z: ["za", "ji", "zu", "ze", "zo"],
  d: ["da", "di", "du", "de", "do"],
  b: ["ba", "bi", "bu", "be", "bo"],
  p: ["pa", "pi", "pu", "pe", "po"],
};
export const YOON_PLAIN = [
  "kya",
  "kyu",
  "kyo",
  "sha",
  "shu",
  "sho",
  "cha",
  "chu",
  "cho",
  "nya",
  "nyu",
  "nyo",
  "hya",
  "hyu",
  "hyo",
  "mya",
  "myu",
  "myo",
  "rya",
  "ryu",
  "ryo",
];
export const YOON_VOICED = [
  "gya",
  "gyu",
  "gyo",
  "ja",
  "ju",
  "jo",
  "bya",
  "byu",
  "byo",
  "pya",
  "pyu",
  "pyo",
];
export const EXTENDED = [
  "fa",
  "fi",
  "fe",
  "fo",
  "ti",
  "dhi",
  "wi",
  "we",
  "she",
  "je",
  "che",
];

const BASE_OF: Record<string, string> = {
  g: "k",
  z: "s",
  d: "t",
  b: "h",
  p: "h",
};

/** 한 글자 종류의 단위 전부. id는 `h-a`(히라가나 あ행), `k-ya`(가타카나 요음) 꼴 */
export function unitsOf(script: Script): CourseUnit[] {
  const p = script === "hira" ? "h" : "k";
  const row = (r: string): CourseUnit => ({
    id: `${p}-${r}`,
    script,
    sounds: ROWS[r],
    after: BASE_OF[r] ? [`${p}-${BASE_OF[r]}`] : undefined,
  });
  const units: CourseUnit[] = Object.keys(ROWS).map(row);
  units.push(
    {
      id: `${p}-yoon`,
      script,
      sounds: YOON_PLAIN,
      after: [`${p}-y`, `${p}-k`, `${p}-s`, `${p}-t`, `${p}-n`, `${p}-h`],
    },
    {
      id: `${p}-yoonv`,
      script,
      sounds: YOON_VOICED,
      after: [`${p}-yoon`, `${p}-g`, `${p}-z`, `${p}-b`, `${p}-p`],
    },
    { id: `${p}-sokuon`, script, sounds: [], marks: ["sokuon"] },
  );
  if (script === "kata")
    units.push(
      { id: "k-chouon", script, sounds: [], marks: ["chouon"] },
      {
        id: "k-ext",
        script,
        sounds: EXTENDED,
        after: ["k-a", "k-h", "k-t", "k-s", "k-w"],
      },
    );
  return units;
}

export const UNIT_BY_ID: ReadonlyMap<string, CourseUnit> = new Map(
  [...unitsOf("hira"), ...unitsOf("kata")].map((u) => [u.id, u]),
);

export function unit(id: string): CourseUnit {
  const u = UNIT_BY_ID.get(id);
  if (!u) throw new Error(`없는 단위: ${id}`);
  return u;
}

/**
 * 단위의 하루 짐(새로 외울 모양의 무게). 기본 글자 하나가 1.
 * 탁음·요음은 아는 글자에 점·작은 글자를 붙인 것이라 가볍고, 가타카나는 소리를 이미 알아 조금 가볍다.
 */
export function unitLoad(u: CourseUnit): number {
  const kata = u.script === "kata" ? 0.7 : 1;
  const per = (s: string) => {
    const k = getSound(s).kind;
    if (k === "basic") return 1;
    if (k === "dakuten" || k === "handakuten") return 0.3;
    if (k === "yoon") return 0.15;
    return 0.4;
  };
  const marks = (u.marks?.length ?? 0) * 1.5;
  return u.sounds.reduce((n, s) => n + per(s), 0) * kata + marks;
}

/** 하루 짐 상한(기본 글자 여섯 자쯤) */
export const DAY_LOAD = 6;

/**
 * 단위 차례를 날로 묶는다. 하루 짐이 상한을 넘지 않게 앞에서부터 채우고, `checkEvery`일마다 점검일을 끼운다.
 * 마지막 날 뒤에 마무리 점검을 하나 더 둔다.
 */
export function packDays(
  order: readonly string[],
  checkEvery = 7,
  maxLoad = DAY_LOAD,
): CourseDay[] {
  const days: CourseDay[] = [];
  let cur: CourseUnit[] = [];
  let load = 0;
  const flush = () => {
    if (cur.length === 0) return;
    days.push({ kind: "new", units: cur });
    if ((days.length + 1) % checkEvery === 0) days.push({ kind: "check" });
    cur = [];
    load = 0;
  };
  for (const id of order) {
    const u = unit(id);
    const l = unitLoad(u);
    if (cur.length > 0 && load + l > maxLoad) flush();
    cur.push(u);
    load += l;
  }
  flush();
  if (days.at(-1)?.kind !== "check") days.push({ kind: "check" });
  return days;
}

/** 차례가 단위 선후(탁음은 바탕 행 뒤 등)를 지키는지. 어긴 단위 id 목록 */
export function orderViolations(order: readonly string[]): string[] {
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const id of order) {
    if (unit(id).after?.some((a) => !seen.has(a))) bad.push(id);
    seen.add(id);
  }
  return bad;
}

export interface Learned {
  cards: Set<CardId>;
  marks: Record<Script, Set<Mark>>;
}

/** 날마다 그날까지 배운 글자·표시(그날 것 포함) */
export function learnedByDay(days: readonly CourseDay[]): Learned[] {
  const cards = new Set<CardId>();
  const marks: Record<Script, Set<Mark>> = { hira: new Set(), kata: new Set() };
  return days.map((d) => {
    if (d.kind === "new")
      for (const u of d.units) {
        for (const s of u.sounds) cards.add(cardId(u.script, s));
        for (const m of u.marks ?? []) marks[u.script].add(m);
      }
    return {
      cards: new Set(cards),
      marks: { hira: new Set(marks.hira), kata: new Set(marks.kata) },
    };
  });
}

const isKata = (text: string) => /[ァ-ヺー]/.test(text);

/**
 * 가나 낱말을 배운 글자·표시로 읽을 수 있는지. 히라가나·가타카나가 섞인 낱말도 글자마다 본다.
 * ー는 가타카나 표시로, っ·ッ는 그 글자 종류의 표시로 본다. 가나가 아닌 글자가 있으면 false.
 */
export function canRead(kana: string, learned: Learned): boolean {
  const units = tokenize(kana);
  if (units.length === 0) return false;
  return units.every((u) => {
    const script: Script = isKata(u.text) ? "kata" : "hira";
    if (u.soundId) return learned.cards.has(cardId(script, u.soundId));
    if (u.mark)
      return learned.marks[u.mark === "chouon" ? "kata" : script].has(u.mark);
    return false;
  });
}

/** 가나로만 된 낱말인지(한자·기호 없이). 비율의 분모로 쓴다 */
export function isKanaWord(kana: string): boolean {
  return tokenize(kana).every((u) => u.soundId || u.mark);
}

/**
 * 1월 날짜(1일부터)에 듣는 일무따 강. 1월은 0~18강 19개를 31일에 고르게 나눈다
 * (today/schedule.ts의 1월 목표와 같은 범위). 하루 약 0.6강.
 */
export function lectureOfDay(
  day: number,
  days = 31,
  from = 0,
  to = 18,
): number {
  const n = to - from + 1;
  return Math.min(to, from + Math.floor(((day - 1) * n) / days));
}

/** 날마다 "그날 들은 강의 낱말 중 읽을 수 있는 비율"(0~1). 낱말이 없는 날은 null */
export function readableCurve(
  days: readonly CourseDay[],
  wordsOfLecture: (no: number) => readonly string[],
  totalDays = 31,
): (number | null)[] {
  const learned = learnedByDay(days);
  const all = learned.at(-1);
  return Array.from({ length: totalDays }, (_, i) => {
    const words = wordsOfLecture(lectureOfDay(i + 1, totalDays)).filter(
      isKanaWord,
    );
    if (words.length === 0) return null;
    const l = learned[Math.min(i, learned.length - 1)] ?? all;
    if (!l) return 0;
    return words.filter((w) => canRead(w, l)).length / words.length;
  });
}
