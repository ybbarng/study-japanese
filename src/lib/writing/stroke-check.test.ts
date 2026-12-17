import { describe, expect, it } from "vitest";
import hiragana from "./data/kanjivg-hiragana.json";
import katakana from "./data/kanjivg-katakana.json";
import { resample } from "./geometry";
import { pathPoints } from "./path";
import {
  issueText,
  judgeFreeStroke,
  judgeStroke,
  judgeStrokes,
  STROKE_RULES,
  type StrokeVerdict,
  shapeDistance,
} from "./stroke-check";
import type { Pt } from "./types";

const SIZE = 100;

/** 두 점 사이 직선을 점 몇 개로(가짜 획) */
function line(x1: number, y1: number, x2: number, y2: number, n = 8): Pt[] {
  return Array.from({ length: n }, (_, i) => ({
    x: x1 + ((x2 - x1) * i) / (n - 1),
    y: y1 + ((y2 - y1) * i) / (n - 1),
  }));
}

/** 손 떨림처럼 점마다 조금씩 비튼다(결과가 언제나 같게 정해진 무늬로) */
const wobble = (s: Pt[], amount = 3): Pt[] =>
  s.map((p, i) => ({
    x: p.x + (i % 2 ? amount : -amount),
    y: p.y + (i % 3 ? -amount : amount),
  }));

// 가짜 3획 글자(干 모양): 가로 위, 가로 아래, 세로
const GLYPH = [
  line(20, 30, 80, 30),
  line(10, 55, 90, 55),
  line(50, 30, 50, 90),
];

describe("획 하나 견주기", () => {
  it("본보기 획을 조금 떨며 따라 그어도 맞다", () => {
    const v = judgeStroke(wobble(line(22, 32, 78, 29)), GLYPH, 0, SIZE);
    expect(v).toEqual({ kind: "ok" });
  });

  it("같은 자리를 끝에서 시작으로 그으면 방향이 거꾸로다", () => {
    expect(judgeStroke(line(80, 30, 20, 30), GLYPH, 0, SIZE)).toEqual({
      kind: "reversed",
    });
  });

  it("다른 차례의 획을 먼저 그으면 순서가 틀리고 그 획 번호를 준다", () => {
    expect(judgeStroke(line(50, 30, 50, 90), GLYPH, 0, SIZE)).toEqual({
      kind: "order",
      matches: 2,
    });
  });

  it("어느 본보기 획과도 먼 선은 자리가 다르다", () => {
    expect(judgeStroke(line(5, 95, 30, 70), GLYPH, 0, SIZE)).toEqual({
      kind: "off",
    });
  });

  it("짧은 점 획은 방향을 따지지 않는다", () => {
    const dots = [line(20, 50, 80, 50), line(85, 10, 88, 14)];
    expect(judgeStroke(line(88, 14, 85, 10), dots, 1, SIZE)).toEqual({
      kind: "ok",
    });
  });
});

describe("다 쓴 글자의 획순·방향", () => {
  it("본보기 차례와 방향대로 쓰면 틀린 획이 없다", () => {
    const drawn = GLYPH.map((s) => wobble(s));
    expect(judgeStrokes(drawn, GLYPH, SIZE)).toEqual([]);
  });

  it("자리와 크기가 달라도(칸 구석에 작게) 차례·방향이 맞으면 통과한다", () => {
    const small = GLYPH.map((s) =>
      s.map((p) => ({ x: 10 + p.x * 0.5, y: 5 + p.y * 0.5 })),
    );
    expect(judgeStrokes(small, GLYPH, SIZE)).toEqual([]);
  });

  it("세로획을 거꾸로(아래에서 위로) 그으면 그 획만 알려 준다", () => {
    const drawn = [GLYPH[0], GLYPH[1], line(50, 90, 50, 30)];
    const issues = judgeStrokes(drawn, GLYPH, SIZE);
    expect(issues).toEqual([{ index: 2, verdict: { kind: "reversed" } }]);
    expect(issueText(issues[0])).toBe(
      "3번째 획의 방향이 거꾸로예요. 본보기의 시작점에서 그어요.",
    );
  });

  it("가로획 둘의 차례를 바꾸면 순서가 틀린 획을 알려 준다", () => {
    const drawn = [GLYPH[1], GLYPH[0], GLYPH[2]];
    expect(judgeStrokes(drawn, GLYPH, SIZE).map((i) => i.verdict)).toEqual([
      { kind: "order", matches: 1 },
      { kind: "order", matches: 0 },
    ]);
  });

  it("획 수가 다르면(다른 꼴) 획끼리 견주지 않는다", () => {
    expect(judgeStrokes([GLYPH[0], GLYPH[1]], GLYPH, SIZE)).toEqual([]);
  });
});

// ── 실제 KanjiVG 가나 획으로 "혼자 쓰기"(빈 칸, 획마다 바로 판정)를 흉내 낸다 ──

const CELL = 109;
const KANA: Record<string, string[]> = {
  ...hiragana.chars,
  ...katakana.chars,
};
/** 화면처럼 본보기 획을 32점으로 */
const guideOf = (ch: string): Pt[][] => KANA[ch].map((d) => pathPoints(d, 32));

/** 손으로 그은 획처럼 14점으로 */
const asDrawn = (g: Pt[][]) => g.map((s) => resample(s, 14));

/** 정해진 씨앗으로 만든 난수(언제 돌려도 같다) */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
const centerOf = (g: Pt[][]) => {
  const p = g.flat();
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
};
const scaled = (g: Pt[][], k: number) => {
  const c = centerOf(g);
  return asDrawn(g).map((s) =>
    s.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k })),
  );
};
const shifted = (g: Pt[][], dx: number, dy: number) =>
  asDrawn(g).map((s) => s.map((p) => ({ x: p.x + dx, y: p.y + dy })));
/** 점마다 칸 한 변의 3%까지 흔든다 */
const shaky = (g: Pt[][], seed = 7) => {
  const r = seeded(seed);
  const a = 0.03 * CELL;
  return asDrawn(g).map((s) =>
    s.map((p) => ({
      x: p.x + (r() - 0.5) * 2 * a,
      y: p.y + (r() - 0.5) * 2 * a,
    })),
  );
};
/** 획마다 본보기의 시작점과 끝점만 직선으로 잇는다 */
const straightened = (g: Pt[][]) =>
  g.map((s) => {
    const a = s[0];
    const b = s[s.length - 1];
    return Array.from({ length: 14 }, (_, i) => ({
      x: a.x + ((b.x - a.x) * i) / 13,
      y: a.y + ((b.y - a.y) * i) / 13,
    }));
  });
/** 칸 가운데에 아무렇게나 긋는다 */
const scribbled = (g: Pt[][]) => {
  const r = seeded(11);
  return g.map(() =>
    Array.from({ length: 14 }, () => ({
      x: CELL * (0.3 + 0.4 * r()),
      y: CELL * (0.3 + 0.4 * r()),
    })),
  );
};

type Outcome = "done" | "unfinished" | { at: number; verdict: StrokeVerdict };

/** 혼자 쓰기 화면처럼 획을 차례로 판정한다. 틀리면 거기서 멈춘다 */
function writeAlone(ch: string, drawn: Pt[][]): Outcome {
  const guide = guideOf(ch);
  for (const [i, s] of drawn.entries()) {
    if (i >= guide.length) break;
    const v = judgeFreeStroke([...drawn.slice(0, i), s], guide, CELL);
    if (v.kind !== "ok") return { at: i, verdict: v };
  }
  return drawn.length >= guide.length ? "done" : "unfinished";
}

describe("획 모양 거리", () => {
  it("같은 획을 옮기고 키워도 모양 거리는 0이다", () => {
    const [loop] = guideOf("ゆ");
    const moved = loop.map((p) => ({ x: p.x * 0.7 + 20, y: p.y * 0.7 + 9 }));
    expect(shapeDistance(moved, loop)).toBeCloseTo(0, 5);
  });

  it("고리 획을 시작·끝을 잇는 직선과 견주면 기준보다 훨씬 멀다", () => {
    const loop = guideOf("あ")[2];
    const [line] = straightened([loop]);
    expect(shapeDistance(line, loop)).toBeGreaterThan(STROKE_RULES.shape * 2);
  });
});

describe("실제 가나로 혼자 쓰기: 직선으로 뭉갠 글자는 통과하지 않는다", () => {
  it.each([
    ["あ", 2],
    ["ぬ", 1],
    ["を", 1],
    ["ゆ", 0],
    ["ネ", 1],
  ])("%s는 굽은 %i번째(0부터) 획을 직선으로 그으면 모양이 다르다", (ch, at) => {
    expect(writeAlone(ch, straightened(guideOf(ch)))).toEqual({
      at,
      verdict: { kind: "off" },
    });
  });
});

/** 글자의 `at`번째 획만 시작·끝을 잇는 직선으로 바꾸고 나머지는 본보기대로 긋는다 */
const oneStraightened = (ch: string, at: number) => {
  const g = asDrawn(guideOf(ch));
  g[at] = straightened([guideOf(ch)[at]])[0];
  return g;
};

/** 획을 시작·끝 직선에 대해 뒤집어 굽은 쪽을 반대로 만든다 */
const mirrored = (s: Pt[]): Pt[] => {
  const a = s[0];
  const b = s[s.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  return s.map((p) => {
    const d = (p.x - a.x) * nx + (p.y - a.y) * ny;
    return { x: p.x - 2 * d * nx, y: p.y - 2 * d * ny };
  });
};

describe("실제 가나로 혼자 쓰기: 살짝 굽은 획도 직선으로 그으면 통과하지 않는다", () => {
  it.each([
    ["き", 2],
    ["き", 3],
    ["さ", 1],
    ["く", 0],
    ["せ", 1],
    ["に", 0],
    ["モ", 2],
    ["ツ", 2],
    ["ノ", 0],
    ["ル", 0],
  ])("%s의 %i번째(0부터) 획을 직선으로 그으면 모양이 다르다", (ch, at) => {
    expect(writeAlone(ch, oneStraightened(ch, at))).toEqual({
      at,
      verdict: { kind: "off" },
    });
  });

  it("さ의 굽은 획을 반대쪽으로 굽혀 그으면 모양이 다르다", () => {
    const g = asDrawn(guideOf("さ"));
    g[1] = mirrored(g[1]);
    expect(writeAlone("さ", g)).toEqual({ at: 1, verdict: { kind: "off" } });
  });

  it.each([
    ["ニ", 1],
    ["キ", 2],
    ["か", 1],
  ])("%s의 %i번째 획처럼 거의 곧은 획은 직선으로 그어도 통과한다", (ch, at) => {
    expect(writeAlone(ch, oneStraightened(ch, at))).toBe("done");
  });
});

describe("가나 전체: 바른 획은 흔들리거나 크기·자리가 달라도 모두 통과한다", () => {
  const ALL = Object.keys(KANA);
  const failing = (make: (g: Pt[][]) => Pt[][]) =>
    ALL.filter((ch) => writeAlone(ch, make(guideOf(ch))) !== "done");

  it("본보기 그대로", () => {
    expect(failing(asDrawn)).toEqual([]);
  });
  it("70%·120% 크기", () => {
    expect(failing((g) => scaled(g, 0.7))).toEqual([]);
    expect(failing((g) => scaled(g, 1.2))).toEqual([]);
  });
  it("오른쪽 아래로 조금 옮겨", () => {
    expect(failing((g) => shifted(g, 0.08 * CELL, 0.06 * CELL))).toEqual([]);
  });
  it("절반 크기", () => {
    expect(failing((g) => scaled(g, 0.5))).toEqual([]);
  });
  it.each([
    ["왼쪽 위", -0.2, -0.2],
    ["오른쪽 아래", 0.2, 0.2],
  ])("60%% 크기로 %s에 치우쳐", (_, dx, dy) => {
    expect(
      failing((g) => shifted(scaled(g, 0.6), dx * CELL, dy * CELL)),
    ).toEqual([]);
  });
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("점마다 흔들리게(무늬 %i)", (seed) => {
    expect(failing((g) => shaky(g, seed))).toEqual([]);
  });
});

describe("실제 가나로 혼자 쓰기: 바른 획은 손이 흔들리거나 크기·자리가 달라도 통과한다", () => {
  const CHARS = [
    "あ",
    "ぬ",
    "を",
    "ゆ",
    "ネ",
    "き",
    "さ",
    "ふ",
    "シ",
    "ツ",
    "ソ",
    "ン",
  ];
  it.each(CHARS)("%s 본보기 그대로", (ch) => {
    expect(writeAlone(ch, asDrawn(guideOf(ch)))).toBe("done");
  });
  it.each(CHARS)("%s 점마다 흔들리게", (ch) => {
    expect(writeAlone(ch, shaky(guideOf(ch)))).toBe("done");
  });
  it.each(CHARS)("%s 70% 크기", (ch) => {
    expect(writeAlone(ch, scaled(guideOf(ch), 0.7))).toBe("done");
  });
  it.each(CHARS)("%s 120% 크기", (ch) => {
    expect(writeAlone(ch, scaled(guideOf(ch), 1.2))).toBe("done");
  });
  it.each(CHARS)("%s 오른쪽 아래로 조금 옮겨", (ch) => {
    expect(writeAlone(ch, shifted(guideOf(ch), 0.08 * CELL, 0.06 * CELL))).toBe(
      "done",
    );
  });
});

describe("실제 가나로 혼자 쓰기: 지금 막는 것은 계속 막는다", () => {
  it("あ의 마지막 획을 거꾸로 그으면 방향이 틀렸다", () => {
    const g = asDrawn(guideOf("あ"));
    g[2] = [...g[2]].reverse();
    expect(writeAlone("あ", g)).toEqual({
      at: 2,
      verdict: { kind: "reversed" },
    });
  });

  // 두 획이 닮아 첫 획만으로는 조금 낮게 쓴 것과 가릴 수 없다. 둘째 획이 그 위로 가면 안다
  it("き의 첫 두 획 차례를 바꾸면 둘째 획에서 순서가 틀렸다", () => {
    const g = asDrawn(guideOf("き"));
    expect(writeAlone("き", [g[1], g[0], g[2], g[3]])).toEqual({
      at: 1,
      verdict: { kind: "order", matches: 0 },
    });
  });

  it("き를 작게 쓰면서 첫 두 획 차례를 바꿔도 순서가 틀렸다", () => {
    const g = scaled(guideOf("き"), 0.5);
    expect(writeAlone("き", [g[1], g[0], g[2], g[3]])).toEqual({
      at: 1,
      verdict: { kind: "order", matches: 0 },
    });
  });

  it("あ를 작게 쓰면서 마지막 획을 거꾸로 그으면 방향이 틀렸다", () => {
    const g = scaled(guideOf("あ"), 0.5);
    g[2] = [...g[2]].reverse();
    expect(writeAlone("あ", g)).toEqual({
      at: 2,
      verdict: { kind: "reversed" },
    });
  });

  it("칸에 점처럼 작게 그은 획은 본보기 크기로 부풀려 맞다고 하지 않는다", () => {
    expect(writeAlone("き", scaled(guideOf("き"), 0.1))).toMatchObject({
      at: 0,
    });
  });

  it("が를 작게 써도 탁점 두 점의 순서를 틀렸다고 하지 않는다", () => {
    expect(writeAlone("が", scaled(guideOf("が"), 0.7))).toBe("done");
  });

  it.each(["あ", "ぬ", "ネ"])("%s 칸에 낙서하면 첫 획에서 막힌다", (ch) => {
    const r = writeAlone(ch, scribbled(guideOf(ch)));
    expect(r).toMatchObject({ at: 0 });
  });

  it.each([
    ["シ", "ツ"],
    ["ツ", "シ"],
    ["ソ", "ン"],
    ["ン", "ソ"],
    ["き", "さ"],
  ])("%s 칸에 %s를 쓰면 통과하지 않는다", (cell, written) => {
    expect(writeAlone(cell, asDrawn(guideOf(written)))).not.toBe("done");
  });
});
