import { resample } from "./geometry";
import type { Pt } from "./types";

type Cubic = [Pt, Pt, Pt, Pt];

const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;

/**
 * 획 경로(`d`)의 3차 곡선 조각들. 획 데이터는 KanjiVG처럼 M·c로 되어 있지만 다른 자료도
 * 받게 M·L·C·S(대·소문자)를 읽는다. 직선은 곡선 조각으로 바꿔 둔다.
 */
function cubicsOf(d: string): Cubic[] {
  const out: Cubic[] = [];
  let cur: Pt = { x: 0, y: 0 };
  let lastCtrl: Pt | null = null;
  for (const [, cmd, args] of d.matchAll(/([MLCSmlcs])([^MLCSmlcs]*)/g)) {
    const n = (args.match(NUM) ?? []).map(Number);
    const rel = cmd === cmd.toLowerCase();
    const at = (x: number, y: number): Pt =>
      rel ? { x: cur.x + x, y: cur.y + y } : { x, y };
    const op = cmd.toUpperCase();
    if (op === "M") {
      for (let i = 0; i + 1 < n.length; i += 2) {
        const p = at(n[i], n[i + 1]);
        if (i > 0) out.push([cur, cur, p, p]);
        cur = p;
      }
      lastCtrl = null;
    } else if (op === "L") {
      for (let i = 0; i + 1 < n.length; i += 2) {
        const p = at(n[i], n[i + 1]);
        out.push([cur, cur, p, p]);
        cur = p;
      }
      lastCtrl = null;
    } else if (op === "C") {
      for (let i = 0; i + 5 < n.length; i += 6) {
        const c1 = at(n[i], n[i + 1]);
        const c2 = at(n[i + 2], n[i + 3]);
        const p = at(n[i + 4], n[i + 5]);
        out.push([cur, c1, c2, p]);
        lastCtrl = c2;
        cur = p;
      }
    } else {
      for (let i = 0; i + 3 < n.length; i += 4) {
        const c1: Pt = lastCtrl
          ? { x: 2 * cur.x - lastCtrl.x, y: 2 * cur.y - lastCtrl.y }
          : cur;
        const c2 = at(n[i], n[i + 1]);
        const p = at(n[i + 2], n[i + 3]);
        out.push([cur, c1, c2, p]);
        lastCtrl = c2;
        cur = p;
      }
    }
  }
  return out;
}

function bezier([a, b, c, d]: Cubic, t: number): Pt {
  const u = 1 - t;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return {
    x: k0 * a.x + k1 * b.x + k2 * c.x + k3 * d.x,
    y: k0 * a.y + k1 * b.y + k2 * c.y + k3 * d.y,
  };
}

/**
 * 획 경로를 길이가 고르게 `n`개 점으로. 화면은 브라우저의 `getPointAtLength`를 쓰고,
 * 이 함수는 브라우저 없이 같은 점을 얻을 때(시험·스크립트) 쓴다.
 */
export function pathPoints(d: string, n: number): Pt[] {
  const fine: Pt[] = [];
  for (const c of cubicsOf(d))
    for (let i = fine.length === 0 ? 0 : 1; i <= 24; i++)
      fine.push(bezier(c, i / 24));
  return resample(fine, n);
}
