// 몇 바퀴에 걸쳐 같은 글을 되풀이해 읽는 음성의 줄을 글에 붙인다. 바퀴 수와 차례를 미리 알 때 쓴다.
// 한 바퀴 안에서는 앞으로만 가고, 다음 바퀴로 넘어갈 때만 처음으로 돌아간다. 그래서 줄 몇 개를 잘못 받아
// 적었어도 표시가 바퀴 중간에 위로 튀지 않는다.

export interface PartPlace {
  /** 몇째 바퀴(0부터) */
  part: number;
  /** 그 바퀴에서 몇째 글(0부터). 이 줄이 어느 글과도 맞지 않으면 -1 */
  index: number;
}

/** 글을 건너뛸 때 하나마다 드는 값과 상한 */
const SKIP_COST = 0.05;
const SKIP_COST_MAX = 0.4;

function skipCost(skipped: number): number {
  return Math.min(SKIP_COST_MAX, Math.max(0, skipped) * SKIP_COST);
}

/**
 * scores[바퀴][줄][글]이 가장 높은 길. 첫 바퀴에서 시작해 마지막 바퀴에서 끝난다.
 * 줄이 바퀴 수보다 적으면 모두 첫 바퀴의 맞지 않는 줄로 본다.
 */
export function alignParts(scores: number[][][]): {
  places: PartPlace[];
  total: number;
} {
  const lines = scores[0]?.length ?? 0;
  const none = { part: 0, index: -1 };
  if (lines < scores.length || scores.some((p) => p[0].length === 0))
    return { places: Array.from({ length: lines }, () => none), total: 0 };

  // 상태를 (바퀴, 글)로 펴서 한 줄로 센다
  const states = scores.flatMap((p, part) => p[0].map((_, i) => ({ part, i })));
  const at = (line: number, s: number) =>
    scores[states[s].part][line][states[s].i];
  let best = states.map((s, k) =>
    s.part === 0 ? at(0, k) - skipCost(s.i) : Number.NEGATIVE_INFINITY,
  );
  const from: number[][] = [];
  for (let line = 1; line < lines; line++) {
    const next: number[] = [];
    const back: number[] = [];
    states.forEach((s, k) => {
      let value = Number.NEGATIVE_INFINITY;
      let pick = k;
      states.forEach((b, j) => {
        const cost =
          b.part === s.part && b.i <= s.i
            ? skipCost(s.i - b.i - 1)
            : b.part === s.part - 1
              ? skipCost(s.i)
              : Number.POSITIVE_INFINITY;
        const v = best[j] - cost;
        if (v > value) {
          value = v;
          pick = j;
        }
      });
      next.push(value + at(line, k));
      back.push(pick);
    });
    best = next;
    from.push(back);
  }

  const last = scores.length - 1;
  let state = -1;
  states.forEach((s, k) => {
    if (s.part === last && (state < 0 || best[k] > best[state])) state = k;
  });
  const total = best[state];
  const places: PartPlace[] = new Array(lines);
  for (let line = lines - 1; line >= 0; line--) {
    const s = states[state];
    places[line] = { part: s.part, index: at(line, state) > 0 ? s.i : -1 };
    if (line > 0) state = from[line - 1][state];
  }
  return { places, total };
}
