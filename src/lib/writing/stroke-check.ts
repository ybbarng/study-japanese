import { boundsOf, fitTo, lengthOf, meanDistance, resample } from "./geometry";
import type { Pt } from "./types";

/**
 * 손으로 그은 획을 본보기 획과 견준다. 두 선을 길이가 고르게 같은 수의 점으로 다시 찍고,
 * 차례가 같은 점끼리의 평균 거리(쓰기 칸 한 변에 대한 몫)를 본다.
 *   - 본보기 획을 그대로 따라 그었으면 거리가 작다.
 *   - 자리가 가까워도 모양(굽음·고리)이 다르면 다른 획이다. 자리·크기를 지운 모양 거리로 본다.
 *   - 같은 자리를 거꾸로(끝에서 시작으로) 그었으면, 뒤집은 본보기와의 거리가 훨씬 작다 → 방향 틀림.
 *   - 다른 차례의 본보기 획과 훨씬 가까우면 → 순서 틀림.
 * 손가락으로 쓴 글씨가 떨어지지 않게 거리 허용을 넉넉히 두고, "훨씬"(clearly)일 때만 틀렸다고 한다.
 */
export const STROKE_RULES = {
  /** 다시 찍는 점 수 */
  samples: 16,
  /** 본보기 위에 따라 쓸 때 같은 획으로 볼 평균 거리(칸 한 변에 대한 몫) */
  near: 0.16,
  /** 본보기 없이 쓸 때(자리가 흔들린다) */
  nearFree: 0.24,
  /** 다른 쪽(거꾸로·다른 획)이 이만큼보다 가까워야 틀렸다고 한다 */
  clearly: 0.75,
  /** 이보다 짧은 획(탁점·반탁점 동그라미 등)은 방향을 보지 않는다(칸 한 변에 대한 몫) */
  tiny: 0.1,
  /** 모양 거리(`shapeDistance`)가 이보다 크면 자리가 가까워도 다른 획이다 */
  shape: 0.35,
  /** 차지하는 크기(상자 긴 변, 칸 한 변에 대한 몫)가 이보다 작은 획은 모양을 보지 않는다 */
  shapeMin: 0.2,
  /** 모양을 견줄 때 다시 찍는 점 수 */
  shapeSamples: 32,
  /** 모양을 견주기 전에 손떨림을 누그러뜨리는 이웃 점 수(앞뒤 각각) */
  smooth: 3,
  /**
   * 본보기 획의 휨(시작·끝을 잇는 직선에서 가장 먼 점의 거리)이 획 크기(상자 긴 변)의
   * 이 몫보다 작으면 사실상 곧은 획이라 휨을 보지 않는다
   */
  bendRel: 0.07,
  /** 휨이 칸 한 변의 이 몫보다 작으면 손떨림과 가릴 수 없어 휨을 보지 않는다 */
  bendAbs: 0.04,
  /** 그은 획이 본보기와 같은 쪽으로 본보기 휨의 이 몫만큼은 굽어야 한다 */
  bendKeep: 0.15,
  /** 그은 획의 휨을 찾을 때 본보기 휨 자리 앞뒤로 볼 점 수(32점 기준) */
  bendWindow: 5,
  /**
   * 쓴 자리에 맞춰 볼 때(`judgeFreeStroke`) 쓴 글씨를 본보기 크기로 줄이고 늘리는 배율의 끝.
   * 이보다 크거나 작게 쓴 것은 맞추지 않는다(점 같은 낙서가 획으로 부풀지 않게)
   */
  fitMin: 0.7,
  fitMax: 2.5,
};

/** 이웃 점 평균으로 손떨림을 누그러뜨린다. 시작·끝 점은 그대로 둔다 */
function smoothed(s: readonly Pt[], w: number): Pt[] {
  return s.map((p, i) => {
    if (i === 0 || i === s.length - 1) return p;
    const lo = Math.max(0, i - w);
    const hi = Math.min(s.length - 1, i + w);
    let x = 0;
    let y = 0;
    for (let j = lo; j <= hi; j++) {
      x += s[j].x;
      y += s[j].y;
    }
    return { x: x / (hi - lo + 1), y: y / (hi - lo + 1) };
  });
}

/** 무게중심을 0에, 무게중심에서의 평균 제곱근 거리를 1로 맞춘다(자리·크기를 지운다) */
function normalized(s: readonly Pt[]): Pt[] {
  const cx = s.reduce((t, p) => t + p.x, 0) / s.length;
  const cy = s.reduce((t, p) => t + p.y, 0) / s.length;
  const r =
    Math.sqrt(
      s.reduce((t, p) => t + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0) / s.length,
    ) || 1;
  return s.map((p) => ({ x: (p.x - cx) / r, y: (p.y - cy) / r }));
}

/**
 * 두 획의 모양만 견준 거리. 자리와 크기를 지운 뒤(무게중심·평균 반지름을 맞춤) 길이가 고르게
 * 다시 찍은 점끼리의 평균 거리를 본다. 고리·굽은 획을 시작점과 끝점만 잇는 직선으로 그으면
 * 자리는 가까워도 이 값이 크다. 같은 모양을 옮기거나 키우면 0이다.
 */
export function shapeDistance(
  drawn: readonly Pt[],
  target: readonly Pt[],
  rules = STROKE_RULES,
): number {
  const n = rules.shapeSamples;
  const prep = (s: readonly Pt[]) =>
    normalized(smoothed(resample(s, n), rules.smooth));
  return meanDistance(prep(drawn), prep(target));
}

const extentOf = (s: readonly Pt[]) => {
  const b = boundsOf([s]);
  return Math.max(b.w, b.h);
};

/**
 * 획의 휨 무늬: 32점으로 다시 찍고 손떨림을 누그러뜨린 뒤, 시작·끝을 잇는 직선에서 점마다
 * 떨어진 거리(부호는 직선의 어느 쪽인지). 시작·끝이 같은 자리면(고리) 모두 0이다.
 */
function bendProfile(s: readonly Pt[], rules: typeof STROKE_RULES): number[] {
  const p = smoothed(resample(s, rules.shapeSamples), rules.smooth);
  const a = p[0];
  const b = p[p.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return p.map(() => 0);
  return p.map(
    (q) => ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)) / len,
  );
}

/**
 * 그은 획이 본보기 획만큼 굽었는지 본다. 본보기에서 직선과 가장 먼 점을 찾고, 그은 획의 그
 * 자리 앞뒤에서 같은 쪽으로 굽은 정도를 본보기 휨에 대한 몫으로 준다(둘 다 자기 획 크기로
 * 나누어 크기를 지운다). 직선으로 그으면 0, 반대쪽으로 굽히면 0보다 작다. 본보기가 사실상
 * 곧거나 휨이 손떨림만 하면 `null`(휨을 보지 않는다).
 */
export function bendKept(
  drawn: readonly Pt[],
  target: readonly Pt[],
  size: number,
  rules = STROKE_RULES,
): number | null {
  const t = bendProfile(target, rules);
  let k = 0;
  for (let i = 1; i < t.length; i++) if (Math.abs(t[i]) > Math.abs(t[k])) k = i;
  const peak = Math.abs(t[k]);
  const ext = extentOf(target);
  if (peak < rules.bendAbs * size || peak < rules.bendRel * ext) return null;
  const d = bendProfile(drawn, rules);
  const extD = extentOf(drawn) || 1;
  const sign = Math.sign(t[k]);
  let best = -Infinity;
  const lo = Math.max(0, k - rules.bendWindow);
  const hi = Math.min(d.length - 1, k + rules.bendWindow);
  for (let i = lo; i <= hi; i++) best = Math.max(best, d[i] * sign);
  return best / extD / (peak / ext);
}

export type StrokeVerdict =
  | { kind: "ok" }
  /** 같은 자리를 거꾸로 그었다 */
  | { kind: "reversed" }
  /** 본보기의 다른 획(`matches`번째, 0부터)을 그었다 */
  | { kind: "order"; matches: number }
  /** 어느 본보기 획과도 맞지 않는다(자리·모양이 다르다) */
  | { kind: "off" };

const reverse = (s: readonly Pt[]) => [...s].reverse();

/**
 * 그은 획 하나를 본보기 획 목록의 `index`번째와 견준다. 좌표는 둘 다 같은 칸 좌표이고
 * `size`는 칸 한 변이다.
 */
export function judgeStroke(
  drawn: readonly Pt[],
  expected: readonly (readonly Pt[])[],
  index: number,
  size: number,
  near = STROKE_RULES.near,
  rules = STROKE_RULES,
): StrokeVerdict {
  const n = rules.samples;
  const mine = resample(drawn, n);
  const dist = (s: readonly Pt[]) => meanDistance(mine, resample(s, n)) / size;
  const target = expected[index];
  if (!target) return { kind: "off" };
  const fwd = dist(target);
  const rev = dist(reverse(target));
  const tiny = lengthOf(target) / size < rules.tiny;
  const here = tiny ? Math.min(fwd, rev) : fwd;

  // 다른 차례의 획에 훨씬 가까우면 순서가 틀렸다. 작은 획끼리(탁점 두 점)는 서로 붙어 있어
  // 글자를 조금 작거나 크게 쓰면 자리가 바뀐 것처럼 보이므로 견주지 않는다
  const small = (s: readonly Pt[]) => extentOf(s) / size < rules.shapeMin;
  const targetSmall = small(target);
  let best = -1;
  let bestD = Infinity;
  for (const [j, s] of expected.entries()) {
    if (j === index) continue;
    if (targetSmall && small(s)) continue;
    const d = dist(s);
    if (d < bestD) {
      bestD = d;
      best = j;
    }
  }
  if (best >= 0 && bestD <= near && bestD < Math.min(fwd, rev) * rules.clearly)
    return { kind: "order", matches: best };

  if (!tiny && rev <= near && rev < fwd * rules.clearly)
    return { kind: "reversed" };
  if (here > near) return { kind: "off" };
  if (extentOf(target) / size >= rules.shapeMin) {
    // 자리는 가까워도 굽음·고리가 없으면(직선으로 뭉갬) 다른 획이다
    if (shapeDistance(drawn, target, rules) > rules.shape)
      return { kind: "off" };
    // 모양 거리로는 작은 살짝 굽은 획(き·さ)도 곧게 긋거나 반대로 굽히면 다른 획이다
    const kept = bendKept(drawn, target, size, rules);
    if (kept !== null && kept < rules.bendKeep) return { kind: "off" };
  }
  return { kind: "ok" };
}

/**
 * 본보기 없이 쓰는 중에 방금 그은 획(`drawn`의 마지막)을 판정한다. 본보기 자리로 보고, 그것으로
 * 틀렸으면 지금까지 쓴 획 묶음을 본보기의 같은 획들 상자에 맞춘 뒤 다시 본다. 본보기가 보이지 않아
 * 작게 쓰거나 한쪽에 치우쳐 쓰기 쉬운데, 그 크기와 자리는 틀린 것으로 치지 않는다. 앞에 쓴 획과의
 * 사이는 그대로 견주므로 획순·방향·모양이 틀린 것은 계속 잡는다.
 */
export function judgeFreeStroke(
  drawn: readonly (readonly Pt[])[],
  expected: readonly (readonly Pt[])[],
  size: number,
  rules = STROKE_RULES,
): StrokeVerdict {
  const index = drawn.length - 1;
  const last = drawn[index];
  if (!last || !expected[index]) return { kind: "off" };
  const placed = judgeStroke(
    last,
    expected,
    index,
    size,
    rules.nearFree,
    rules,
  );
  if (placed.kind === "ok" && index === 0) return placed;
  const to = boundsOf(expected.slice(0, index + 1));
  const from = boundsOf(drawn);
  const k = Math.max(to.w, to.h) / Math.max(from.w, from.h, 1e-6);
  if (k < rules.fitMin || k > rules.fitMax) return placed;
  const fitted = judgeStroke(
    fitTo(drawn, to)[index],
    expected,
    index,
    size,
    rules.near,
    rules,
  );
  if (fitted.kind === "ok") return fitted;
  // 작게 쓴 획은 본보기의 다른 획 가까이에 놓이기도 한다. 앞에 쓴 획과 자리가 뒤바뀌었으면 순서가 틀렸다
  const swapped = fitted.kind === "order" && fitted.matches < index;
  if (placed.kind === "ok") return swapped ? fitted : placed;
  // 틀린 까닭은 뚜렷한 쪽(방향·순서)으로 알려 준다. 첫 획은 견줄 앞 획이 없어, 맞추고 나면
  // 몇 번째 획인지 알 수 없으므로 본보기 자리로 본 까닭을 쓴다
  return index === 0 || fitted.kind === "off" ? placed : fitted;
}

export interface StrokeIssue {
  /** 몇 번째로 그은 획인지(0부터) */
  index: number;
  verdict: Exclude<StrokeVerdict, { kind: "ok" }>;
}

/**
 * 다 쓴 글자의 획을 차례대로 본보기와 견준다. 그은 획 수가 본보기와 다르면(き를 3획으로 쓰는 등
 * 다른 꼴) 획끼리 짝지을 수 없어 빈 배열을 준다. 자리·크기가 조금 달라도 되게, 그은 획 전체를
 * 본보기 상자에 맞춘 뒤 견준다. 자리·모양만 다른 획(off)은 겹침 채점에 맡기고 여기서는 빼서,
 * 순서·방향이 다른 획만 돌려준다.
 */
export function judgeStrokes(
  drawn: readonly (readonly Pt[])[],
  expected: readonly (readonly Pt[])[],
  size: number,
  rules = STROKE_RULES,
): StrokeIssue[] {
  if (drawn.length !== expected.length || drawn.length === 0) return [];
  const fitted = fitTo(drawn, boundsOf(expected));
  const issues: StrokeIssue[] = [];
  for (const [i, s] of fitted.entries()) {
    const v = judgeStroke(s, expected, i, size, rules.nearFree, rules);
    if (v.kind === "reversed" || v.kind === "order")
      issues.push({ index: i, verdict: v });
  }
  return issues;
}

/** 학습자에게 보일 말 */
export function issueText(issue: StrokeIssue): string {
  const n = issue.index + 1;
  if (issue.verdict.kind === "reversed")
    return `${n}번째 획의 방향이 거꾸로예요. 본보기의 시작점에서 그어요.`;
  if (issue.verdict.kind === "order")
    return `${n}번째로 그은 획은 본보기의 ${issue.verdict.matches + 1}번째 획이에요. 획순을 확인해요.`;
  return `${n}번째 획의 자리나 모양이 본보기와 달라요.`;
}
