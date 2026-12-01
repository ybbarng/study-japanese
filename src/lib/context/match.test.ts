import { describe, expect, it } from "vitest";
import {
  bestCandidate,
  compatible,
  editDistance,
  matchSegment,
  normalizeJa,
  similarity,
  splitSentences,
  thresholdFor,
} from "./match";

// 교재 문장이 아니라 모양만 같은 가짜 문장을 쓴다(저장소 규칙)

const cand = (...forms: string[]) => ({ forms: forms.map(normalizeJa) });

describe("비교용 글로 맞추기", () => {
  it("문장부호·공백을 빼고 가타카나는 히라가나로, 전각 숫자는 반각으로", () => {
    expect(normalizeJa("テスト、ですか？ １０じ。")).toBe("てすとですか10じ");
  });

  it("장음 ー는 글자로 남긴다", () => {
    expect(normalizeJa("ケーキ。")).toBe("けーき");
  });
});

describe("문장 끝마다 나누기", () => {
  it("。과 ?에서 나누고 빈 조각은 버린다", () => {
    expect(splitSentences("やまですか?はい、やまです。")).toEqual([
      "やまですか?",
      "はい、やまです。",
    ]);
  });

  it("문장부호만 남은 조각은 버린다", () => {
    expect(splitSentences("やま。……")).toEqual(["やま。"]);
  });
});

describe("닮은 정도", () => {
  it("편집 거리는 바꾸기·넣기·빼기 수다", () => {
    expect(editDistance("やまだ", "やまだよ")).toBe(1);
    expect(editDistance("", "やま")).toBe(2);
  });

  it("같으면 1, 한 글자 다르면 그만큼 낮다", () => {
    expect(similarity("やまだ", "やまだ")).toBe(1);
    expect(similarity("やまです", "やまでした")).toBeCloseTo(1 - 2 / 5);
  });

  it("자막이 소책자 문장의 맞장구를 빠뜨려도 빠진 비율만큼만 낮다", () => {
    expect(
      similarity("きょうはやまにいく", "うんきょうはやまにいく"),
    ).toBeCloseTo(9 / 11);
  });

  it("짧은 글일수록 기준이 엄격하다", () => {
    expect(thresholdFor(2)).toBe(1);
    expect(thresholdFor(6)).toBe(0.78);
    expect(thresholdFor(20)).toBe(0.7);
  });
});

describe("뜻이 다른 짝 거르기", () => {
  it("긍정과 부정이 뒤집히면 맞추지 않는다", () => {
    expect(compatible("やまにいった", "やまにいかなかった")).toBe(false);
    expect(compatible("やまにいきます", "やまにいきません")).toBe(false);
  });

  it("둘 다 한자가 있는데 같은 한자가 없으면 맞추지 않는다", () => {
    expect(compatible("今日は山です", "今日は川です")).toBe(true);
    expect(compatible("あしたは山", "あしたは川")).toBe(false);
  });

  it("한쪽만 한자면(가나로 받아 적은 자막) 따지지 않는다", () => {
    expect(compatible("あしたはやま", "あしたは山")).toBe(true);
  });

  it("한글이 섞인 줄의 한글 음절은 한자로 세지 않는다", () => {
    expect(compatible("あしたはやま야", "あしたは山")).toBe(true);
  });
});

describe("가나로 푼 글끼리만 닮은 짝", () => {
  it("받아 적은 한자와 후보 한자가 하나도 같지 않고 세 글자 넘게 다르면 믿기 어려운 짝으로만 내준다", () => {
    const hit = bestCandidate(
      [normalizeJa("きのうは電気じゃなかった"), "きのうはでんきじゃなかった"],
      [cand("昨日はテストじゃなかった", "きのうはてすとじゃなかった")],
    );
    expect(hit).toMatchObject({ index: 0, doubtful: true });
  });

  it("믿을 만한 짝이 있으면 믿기 어려운 짝을 내주지 않는다", () => {
    const hit = bestCandidate(
      [normalizeJa("きのうは電気じゃなかった"), "きのうはでんきじゃなかった"],
      [
        cand("昨日はテストじゃなかった", "きのうはてすとじゃなかった"),
        cand("昨日は天気じゃなかった", "きのうはてんきじゃなかった"),
      ],
    );
    expect(hit).toEqual({ index: 1, score: expect.any(Number) });
  });

  it("소리가 같은 두 낱말은 받아 적은 한자와 같은 쪽을 고른다", () => {
    const hit = bestCandidate(
      [normalizeJa("暑い"), "あつい"],
      [cand("熱い", "あつい"), cand("暑い", "あつい")],
    );
    expect(hit.index).toBe(1);
  });

  it("한자가 어긋나도 가나가 소리 하나만 다르면 받아쓰기 오타로 보고 맞춘다", () => {
    const hit = bestCandidate(
      [normalizeJa("その息は遠いですか"), "そのいきはとおいですか"],
      [cand("その駅は遠いですか", "そのえきはとおいですか")],
    );
    expect(hit.index).toBe(0);
  });

  it("믿기 어려운 짝은 기준을 넘은 후보를 모두 함께 내준다(옆 한국어 줄로 고르게)", () => {
    // 받아 적은 글을 가나로 풀어도 모르는 한자(竹田)는 남는다
    const line = normalizeJa("竹田さにきのうしかられました");
    const hit = bestCandidate(
      [line],
      [
        cand("父にきのうしかられました", "ちちにきのうしかられました"),
        cand("母にきのうしかられました", "ははにきのうしかられました"),
      ],
    );
    expect(hit.doubtful).toBe(true);
    expect([...(hit.alternatives ?? [])].sort()).toEqual([0, 1]);
  });

  it("はい로 시작하는 글과 いいえ로 시작하는 글은 맞추지 않는다", () => {
    expect(compatible("いいえかりませんでした", "はいかりませんでした")).toBe(
      false,
    );
    expect(compatible("ううんかりなかった", "うんかりなかった")).toBe(true);
  });

  it("받아 적은 글이 가나뿐이면 가나로 푼 후보와 맞춘다", () => {
    const hit = bestCandidate(
      ["きのうはてすとじゃなかった"],
      [cand("昨日はテストじゃなかった", "きのうはてすとじゃなかった")],
    );
    expect(hit.index).toBe(0);
  });
});

describe("조각마다 후보 고르기", () => {
  const candidates = [
    cand("今日は山へ行きます。"),
    cand("今日は川へ行きます。"),
    cand("はい。"),
  ];

  it("가장 닮은 후보를 고른다", () => {
    expect(
      bestCandidate([normalizeJa("今日は山へいきます")], candidates),
    ).toMatchObject({ index: 0 });
  });

  it("기준보다 덜 닮으면 -1", () => {
    expect(
      bestCandidate([normalizeJa("まったくちがうぶんしょう")], candidates)
        .index,
    ).toBe(-1);
  });

  it("두 글자 이하 조각은 똑같을 때만 맞춘다", () => {
    expect(bestCandidate([normalizeJa("はい")], candidates).index).toBe(2);
    expect(bestCandidate([normalizeJa("はあ")], candidates).index).toBe(-1);
  });

  it("두 문장이 붙은 자막 구간은 조각마다 맞춘다", () => {
    const pieces = matchSegment("はい。今日は川へ行きます。", candidates);
    expect(pieces.map((p) => p.index)).toEqual([2, 1]);
  });

  it("가나로 받아 적은 자막도 읽는 법으로 풀어 맞춘다", () => {
    const toKana = (t: string) => t.replace("山", "やま");
    const kanaCandidates = [
      cand("今日は山へ行きます。", "きょうはやまへいきます"),
    ];
    expect(
      matchSegment("きょうはやまへいきます", kanaCandidates, toKana)[0].index,
    ).toBe(0);
  });

  it("후보가 없으면 조각도 없다", () => {
    expect(matchSegment("はい。", [])).toEqual([]);
  });
});
