import {
  ALL_CARD_IDS,
  type CardId,
  cardChar,
  getSound,
  hasAudio,
  parseCardId,
  type Script,
  SOUND_BY_ID,
} from "./data";
import { LESSON_BY_ID, LESSONS, learnedThrough, lessonCards } from "./lessons";
import type { Rng } from "./quiz";
import {
  answer,
  type DrillMode,
  type DrillStat,
  type KanaData,
  touch,
} from "./state";
import { romajiToKana } from "./text";

export type { DrillMode, DrillStat } from "./state";

/**
 * 빠르게 쓰기(/kana/drill): 소리를 듣고 그 글자를 되도록 빨리 쓴다(손으로 그리기 또는 로마자 입력).
 *
 * 설계 기준(제2언어 습득 연구):
 * - Nation의 네 갈래 중 "유창성 연습"이다. 새것을 배우는 시간이 아니라, 이미 아는 것을 시간 압박 속에서
 *   빨리 꺼내는 연습이라 범위는 기본으로 "레슨을 끝낸 글자"뿐이다(새 글자는 레슨이 맡는다).
 * - 꺼내기 연습(retrieval practice): 본보기 없이 소리만 듣고 떠올려 쓴다. 틀리면 바로 정답을 보이고
 *   한 번 더 쓰게 해(교정 피드백) 틀린 꼴이 굳지 않게 한다.
 * - DeKeyser의 기술 습득: 아는 것(선언 지식)을 빠르게 자동으로 꺼내려면 같은 꺼내기를 많이 되풀이해야 한다.
 *   느리거나 틀린 글자를 더 자주 내서(가중 추출) 되풀이를 약한 글자에 몰아 준다.
 *
 * 카드 상태(간격 반복 상자)에는 보수적으로만 반영한다(`applyDrillResult`).
 */

// ─── 범위 ──────────────────────────────────────────────

/**
 * 소리만으로는 어느 글자인지 가릴 수 없는 글자는 내지 않는다: ぢ(=じ)·づ(=ず)·を(=お).
 * 소리 파일도 같은 소리라 "들은 대로 썼는데 틀렸다"가 생긴다.
 */
export const DRILL_EXCLUDED: ReadonlySet<string> = new Set(["di", "du", "wo"]);

/** 직접 고르기에서 고르는 기본 글자 행(ん은 わ행에 붙인다) */
export const BASIC_ROWS: readonly { row: string; label: string }[] = [
  { row: "a", label: "あ" },
  { row: "k", label: "か" },
  { row: "s", label: "さ" },
  { row: "t", label: "た" },
  { row: "n", label: "な" },
  { row: "h", label: "は" },
  { row: "m", label: "ま" },
  { row: "y", label: "や" },
  { row: "r", label: "ら" },
  { row: "w", label: "わ" },
];

/**
 * 이 방식으로 낼 수 있는 글자인지.
 * - 손 쓰기: 소리 파일이 있는 한 글자(기본·탁음·반탁음). 요음(きゃ)은 두 글자 칸 채점을 받아쓰기에서
 *   아직 써 본 적이 없어 뺐다.
 * - 자판: 요음·외래어 조합도 낸다(소리 파일이 없으면 기기 음성으로, 그것도 없으면 한글 소리를 글로 보인다).
 */
export function drillable(id: CardId, mode: DrillMode): boolean {
  const { soundId } = parseCardId(id);
  if (DRILL_EXCLUDED.has(soundId)) return false;
  const sound = SOUND_BY_ID.get(soundId);
  if (!sound) return false;
  if (hasAudio(soundId)) return true;
  return (
    mode === "keys" && (sound.kind === "yoon" || sound.kind === "extended")
  );
}

export type DrillScope =
  /** 레슨을 끝낸 글자 전부(느린 글자 가중) */
  | { kind: "auto" }
  /** 레슨 끝 "더 해 보기": 그날 글자와 앞날 글자, 그날 글자를 더 자주 */
  | { kind: "lesson"; lessonId: string }
  /** 직접 고르기 */
  | {
      kind: "custom";
      scripts: Script[];
      rows: string[];
      dakuten: boolean;
      yoon: boolean;
    };

export interface DrillPool {
  cards: CardId[];
  /** 더 자주 낼 글자(그날 배운 글자) */
  focus: CardId[];
}

/** 끝낸 레슨의 글자(레슨 차례대로, 겹치지 않게) */
export function learnedCards(lessons: Readonly<Record<string, number>>) {
  const out = new Set<CardId>();
  for (const l of LESSONS)
    if (lessons[l.id]) for (const c of lessonCards(l)) out.add(c);
  return [...out];
}

export function drillPool(
  scope: DrillScope,
  data: Pick<KanaData, "lessons">,
  mode: DrillMode,
): DrillPool {
  const ok = (c: CardId) => drillable(c, mode);
  if (scope.kind === "auto")
    return { cards: learnedCards(data.lessons).filter(ok), focus: [] };
  if (scope.kind === "lesson") {
    const lesson = LESSON_BY_ID.get(scope.lessonId);
    if (!lesson) return { cards: [], focus: [] };
    return {
      cards: [...learnedThrough(lesson.id).cards].filter(ok),
      focus: lessonCards(lesson).filter(ok),
    };
  }
  const rows = new Set(scope.rows);
  // ん은 행이 따로("n-final")지만 고르기에서는 わ행에 붙인다
  if (rows.has("w")) rows.add("n-final");
  const cards = ALL_CARD_IDS.filter((c) => {
    const { script, soundId } = parseCardId(c);
    if (!scope.scripts.includes(script)) return false;
    const s = getSound(soundId);
    if (s.kind === "basic") return rows.has(s.row);
    if (s.kind === "dakuten" || s.kind === "handakuten") return scope.dakuten;
    return scope.yoon;
  }).filter(ok);
  return { cards, focus: [] };
}

// ─── 목표 시간 ─────────────────────────────────────────

/**
 * 기본 목표 시간(ms): 소리를 듣는 시간(0.5초 남짓)에 쓰는 시간을 더한 것.
 * - 자판: 1.8초 + 철자 한 자 더할 때마다 0.3초(か ka 2.1초, きゃ kya 2.4초).
 * - 손 쓰기: 1.2초 + 획마다 0.6초(あ 3획 3.0초).
 * 쓰면서 고칠 수 있게 값은 여기 한 곳에만 둔다.
 */
export function baseTargetMs(
  id: CardId,
  mode: DrillMode,
  strokes: number,
): number {
  if (mode === "hand") return 1200 + 600 * Math.max(1, strokes);
  const { soundId } = parseCardId(id);
  const spell = getSound(soundId).input[0].length;
  return 1800 + 300 * Math.max(0, spell - 1);
}

/** 목표가 기본의 이보다 짧아지지는 않는다 */
const GOAL_FLOOR = 0.6;

/**
 * 이번 목표 시간. 평균이 기본 목표보다 빠르면 그 평균의 95%로 당겨(내 기록을 이기는 놀이),
 * 기본의 60%보다 짧게는 당기지 않는다. 느린 글자는 기본 목표 그대로.
 */
export function goalMs(base: number, stat: DrillStat | undefined): number {
  if (!stat || stat.pace <= 0) return base;
  const ratio = Math.min(1, Math.max(GOAL_FLOOR, stat.pace * 0.95));
  return Math.round(base * ratio);
}

/** 빛남(목표 안) / 괜찮음(목표의 두 배 안) / 느림 */
export type Speed = "fast" | "ok" | "slow";

export function speedOf(ms: number, goal: number): Speed {
  if (ms <= goal) return "fast";
  if (ms <= goal * 2) return "ok";
  return "slow";
}

// ─── 가중 추출 ─────────────────────────────────────────

/**
 * 글자를 낼 무게. 기본 1에
 * - 처음 내는 글자 +1(한 번은 꼭 보게),
 * - 틀린 정도(최근이 무거운 평균 0~1) × 3,
 * - 기본 목표보다 느린 만큼(몫 - 1, 최대 2) × 1.5,
 * 그날 배운 글자는 두 배.
 * 빠르고 정확한 글자도 무게 1은 남아 계속 섞여 나온다(유창성은 아는 것 전체를 고르게 돌려야 붙는다).
 */
export function drillWeight(stat: DrillStat | undefined, focus: boolean) {
  let w = 1;
  if (!stat || stat.n === 0) w += 1;
  else {
    w += 3 * stat.miss;
    if (stat.pace > 0) w += 1.5 * Math.min(2, Math.max(0, stat.pace - 1));
  }
  return focus ? w * 2 : w;
}

/** 무게대로 하나 뽑는다. 바로 앞 글자는 (고를 것이 둘 이상이면) 다시 내지 않는다 */
export function pickNext(
  pool: DrillPool,
  stats: Readonly<Partial<Record<CardId, DrillStat>>>,
  rng: Rng,
  prev?: CardId,
): CardId {
  if (pool.cards.length === 0) throw new Error("낼 글자가 없음");
  const focus = new Set(pool.focus);
  const options =
    pool.cards.length > 1 ? pool.cards.filter((c) => c !== prev) : pool.cards;
  const weights = options.map((c) => drillWeight(stats[c], focus.has(c)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < options.length; i++) {
    r -= weights[i];
    if (r < 0) return options[i];
  }
  return options[options.length - 1];
}

// ─── 판정 ──────────────────────────────────────────────

/** 손 쓰기에서 틀린 획을 이만큼 고쳐 쓰면 그 글자는 못 꺼낸 것으로 본다 */
export const HAND_MISS_LIMIT = 3;

/**
 * 손 쓰기 한 글자의 맞음. 시간에 쫓겨 한두 획 삐끗한 것(그 자리에서 고쳐 씀)은 맞음으로 두고
 * 시간에만 반영한다. "모르겠어요"로 본보기를 봤거나 세 번 넘게 고쳐 썼으면 틀림.
 */
export function handCorrect(mistakes: number, revealed: boolean): boolean {
  return !revealed && mistakes < HAND_MISS_LIMIT;
}

export type TypingVerdict = "right" | "typing" | "wrong";

const LATIN_TAIL = /[a-z']+$/i;

/**
 * 자판 입력을 칠 때마다 판정한다. 맞는 글자가 되면 곧바로 맞음(확인 단추 없이 빠르게),
 * 이미 된 가나가 정답의 앞부분이 아니면 곧바로 틀림, 아직 가나가 안 된 로마자가 남았으면 치는 중.
 * `submit`(Enter)이면 끝의 n까지 바꿔 보고 맞음·틀림만 낸다.
 * 일본어 입력기로 가나를 바로 쳐도 된다(가타카나 문제에 히라가나로 쳐도 가타카나로 바꿔 본다).
 */
export function judgeTyping(
  raw: string,
  target: string,
  script: Script,
  submit = false,
): TypingVerdict {
  const text = raw.trim();
  if (text === "") return submit ? "wrong" : "typing";
  if (romajiToKana(text, script, true) === target) return "right";
  if (submit) return "wrong";
  const out = romajiToKana(text, script);
  if (out === target) return "right";
  const kana = out.replace(LATIN_TAIL, "");
  if (/[a-z]/i.test(kana)) return "wrong";
  return target.startsWith(kana) ? "typing" : "wrong";
}

/**
 * 자판으로 틀렸을 때 친 것이 다른 글자 하나면 그 카드(헷갈린 짝 기록용). 아니면 undefined.
 */
export function typedCard(raw: string, script: Script): CardId | undefined {
  const kana = romajiToKana(raw.trim(), script, true);
  return ALL_CARD_IDS.find(
    (c) => parseCardId(c).script === script && cardChar(c) === kana,
  );
}

// ─── 결과 반영 ─────────────────────────────────────────

export interface DrillResult {
  id: CardId;
  correct: boolean;
  /** 소리를 내고(문제를 보이고) 맞힐 때까지 걸린 시간 */
  ms: number;
  /** 그 글자의 기본 목표 시간(`baseTargetMs`) */
  base: number;
  /** 자판으로 틀리게 친 다른 글자 */
  picked?: CardId;
}

/** 이동 평균에서 이번 판의 몫 */
const ALPHA = 0.3;

export function nextStat(
  prev: DrillStat | undefined,
  r: DrillResult,
  now: number,
): DrillStat {
  const p = prev ?? { n: 0, miss: 0, pace: 0, last: 0 };
  const ratio = r.ms / r.base;
  return {
    n: p.n + 1,
    miss: p.miss * (1 - ALPHA) + (r.correct ? 0 : ALPHA),
    pace: r.correct
      ? p.pace > 0
        ? p.pace * (1 - ALPHA) + ratio * ALPHA
        : ratio
      : p.pace,
    last: now,
  };
}

/**
 * 한 글자 결과를 가나 상태에 반영한다.
 *
 * - 드릴 기록(`drills`)은 언제나 적는다(가중 추출·목표 시간이 읽는다).
 * - 맞힘은 카드 상자를 올리지 않는다. 한 판 안에서 같은 글자가 되풀이되고 방금 들은 소리라
 *   "간격을 두고 꺼냈다"는 증거가 못 된다. 상자 올리기는 때가 된 카드를 보는 복습·점검이 맡는다
 *   (srs.ts도 때가 안 된 카드는 맞혀도 올리지 않는다).
 * - 틀림은 잊었다는 증거라 다른 화면과 같게 `answer(…, false)`로 상자 0에 돌리고, 자판으로 다른 글자를
 *   쳤으면 헷갈린 짝으로 적는다(state.ts 규칙 그대로, 같은 글자 종류끼리만).
 * - 아직 배우지 않은 글자(직접 고르기로 낸 것)는 카드를 새로 만들지 않는다. 배우기 시작은 레슨이 정한다.
 */
export function applyDrillResult(
  data: KanaData,
  mode: DrillMode,
  r: DrillResult,
  now: number,
): KanaData {
  const byCard = data.drills[mode];
  const drills = {
    ...data.drills,
    [mode]: { ...byCard, [r.id]: nextStat(byCard[r.id], r, now) },
  };
  const next = { ...data, drills };
  if (!r.correct && data.cards[r.id])
    return answer(next, r.id, false, now, r.picked);
  return touch(next, now);
}

// ─── 판 짜임과 요약 ────────────────────────────────────

export type DrillFormat = "timed" | "count";

/** 판 길이. 레슨 끝 "더 해 보기"는 짧게(하루 짐을 늘리지 않게) */
export function roundLength(format: DrillFormat, short: boolean): number {
  if (format === "timed") return short ? 30_000 : 60_000;
  return short ? 8 : 20;
}

/** 최고 기록 id. 시간 판은 맞힌 수(클수록), 문제 수 판은 다 쓴 시간(작을수록) */
export function bestId(mode: DrillMode, format: DrillFormat, short: boolean) {
  return `drill-${mode}-${format}${short ? "-short" : ""}`;
}

export interface DrillSummary {
  total: number;
  correct: number;
  /** 목표 시간 안에 맞힌 수 */
  fast: number;
  /** 맞힌 답의 평균 시간(ms). 맞힌 것이 없으면 0 */
  avgMs: number;
  /** 틀린 글자(처음 틀린 차례대로) */
  missed: CardId[];
  /** 맞혔지만 목표에 견줘 가장 느렸던 글자(최대 3) */
  slowest: CardId[];
}

export function summarize(
  results: readonly (DrillResult & { goal: number })[],
): DrillSummary {
  const right = results.filter((r) => r.correct);
  const missed: CardId[] = [];
  for (const r of results)
    if (!r.correct && !missed.includes(r.id)) missed.push(r.id);
  const worst = new Map<CardId, number>();
  for (const r of right) {
    const ratio = r.ms / r.goal;
    if (ratio > 1 && ratio > (worst.get(r.id) ?? 0)) worst.set(r.id, ratio);
  }
  return {
    total: results.length,
    correct: right.length,
    fast: right.filter((r) => r.ms <= r.goal).length,
    avgMs: right.length
      ? Math.round(right.reduce((a, r) => a + r.ms, 0) / right.length)
      : 0,
    missed,
    slowest: [...worst.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id),
  };
}

// ─── 주소와 기억한 설정 ────────────────────────────────

export interface DrillPrefs {
  mode: DrillMode;
  format: DrillFormat;
  custom: Extract<DrillScope, { kind: "custom" }>;
  /** 마지막에 고른 범위 종류(자동/직접) */
  scopeKind: "auto" | "custom";
}

export const DEFAULT_PREFS: DrillPrefs = {
  mode: "keys",
  format: "timed",
  scopeKind: "auto",
  custom: {
    kind: "custom",
    scripts: ["hira"],
    rows: ["a", "k"],
    dakuten: false,
    yoon: false,
  },
};

/** 브라우저에 기억해 둔 설정을 읽는다. 모양이 틀리거나 없으면 기본값 */
export function parsePrefs(json: string | null): DrillPrefs {
  if (!json) return DEFAULT_PREFS;
  try {
    const v = JSON.parse(json) as Partial<DrillPrefs>;
    const c = v.custom;
    const rows = new Set(BASIC_ROWS.map((r) => r.row));
    const custom =
      c &&
      Array.isArray(c.scripts) &&
      Array.isArray(c.rows) &&
      typeof c.dakuten === "boolean" &&
      typeof c.yoon === "boolean"
        ? {
            kind: "custom" as const,
            scripts: c.scripts.filter(
              (s): s is Script => s === "hira" || s === "kata",
            ),
            rows: c.rows.filter((r) => typeof r === "string" && rows.has(r)),
            dakuten: c.dakuten,
            yoon: c.yoon,
          }
        : DEFAULT_PREFS.custom;
    return {
      mode: v.mode === "hand" || v.mode === "keys" ? v.mode : "keys",
      format: v.format === "count" || v.format === "timed" ? v.format : "timed",
      scopeKind: v.scopeKind === "custom" ? "custom" : "auto",
      custom,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/**
 * 주소 꼬리로 바로 시작하는 판: `?lesson=d05`(레슨 끝 "더 해 보기", 짧은 판),
 * `?flow=1`(오늘 할 것 단계, 자동 범위). 없으면 null(고르는 화면부터).
 */
export function parseDrillQuery(
  search: string,
): { scope: DrillScope; short: boolean; flow: boolean } | null {
  const q = new URLSearchParams(search);
  const lesson = q.get("lesson");
  if (lesson && LESSON_BY_ID.has(lesson))
    return {
      scope: { kind: "lesson", lessonId: lesson },
      short: true,
      flow: false,
    };
  if (q.get("flow") === "1")
    return { scope: { kind: "auto" }, short: false, flow: true };
  return null;
}
