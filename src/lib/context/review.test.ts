import { describe, expect, it } from "vitest";
import type { CueCard } from "./card-schema";
import {
  plainForm,
  prepareReview,
  promotable,
  promoteSegments,
  type ReviewLine,
  reviewAnswer,
  reviewedForPairs,
  type TranscriptReview,
  transcriptReviewSchema,
  withoutOtherReadings,
} from "./review";

// 교재 글이 아니라 모양만 같은 가짜 문장을 쓴다(docs/standing-rules.md)

type Seg = { start: number; end: number; text: string; lang: "ko" | "ja" };
const ja = (start: number, end: number, text: string): Seg => ({
  start,
  end,
  text,
  lang: "ja",
});
const ko = (start: number, end: number, text: string): Seg => ({
  start,
  end,
  text,
  lang: "ko",
});

/** 소리 확인을 통과한 확신 높은 일본어 줄(prompt 없는 whisper도 고친 글에 더 가깝다) */
function line(over: Partial<ReviewLine> = {}): ReviewLine {
  return {
    start: 10,
    end: 12,
    original: "山野カメラ",
    corrected: "山のカメラ。",
    reading: "やまのかめら",
    ko: "산의 카메라",
    confidence: "high",
    kind: "japanese",
    audioVerified: true,
    audio: { simPlain: 0.95, simOriginal: 0.6, spellingOnly: false },
    ...over,
  };
}

function review(...lines: ReviewLine[]): TranscriptReview {
  return { book: "ilmuta", item: "L09", threshold: 0.85, lines };
}

describe("교정 줄 맞추기(지문)", () => {
  const segments = [ko(0, 8, "시험 설명입니다"), ja(10, 12, "山野カメラ")];

  it("시각과 원래 글이 맞는 줄은 일본어 후보가 된다", () => {
    const out = prepareReview(segments, review(line()));
    expect(out.candidates.map((c) => [c.start, c.end])).toEqual([[10, 12]]);
    expect(out.mismatched).toBe(0);
  });

  it("원래 글이 다르면(자막이 바뀌었으면) 쓰지 않는다", () => {
    const out = prepareReview(
      segments,
      review(line({ original: "山野カメラだ" })),
    );
    expect(out.candidates).toEqual([]);
    expect(out.mismatched).toBe(1);
  });

  it("원래 글을 옮기며 부호만 빠뜨렸으면 같은 구간으로 본다", () => {
    const out = prepareReview(
      [ja(10, 12, "山野カメラ。")],
      review(line({ original: "山野カメラ" })),
    );
    expect(out.mismatched).toBe(0);
    expect(out.candidates).toHaveLength(1);
  });

  it("시각이 다르면 쓰지 않는다", () => {
    const out = prepareReview(segments, review(line({ start: 10.2 })));
    expect(out.candidates).toEqual([]);
    expect(out.mismatched).toBe(1);
  });

  it("교정 파일이 없으면 자막을 그대로 돌려준다", () => {
    expect(prepareReview(segments, null).segments).toBe(segments);
  });
});

describe("한국어를 가나로 적은 줄(korean-noise)과 헛것(other)", () => {
  const segments = [ja(1, 2, "なあはむに"), ko(3, 4, "다음 설명")];

  it("고친 한국어 글이 있으면 한국어 줄로 돌린다", () => {
    const out = prepareReview(
      segments,
      review(
        line({
          start: 1,
          end: 2,
          original: "なあはむに",
          kind: "korean-noise",
          corrected: "나는 무니",
        }),
      ),
    );
    expect(out.segments).toEqual([
      ko(1, 2, "나는 무니"),
      ko(3, 4, "다음 설명"),
    ]);
    expect(out.korean).toBe(1);
  });

  it("고친 글이 없으면 일본어로 내주지 않고 숨긴다", () => {
    const out = prepareReview(
      segments,
      review(
        line({
          start: 1,
          end: 2,
          original: "なあはむに",
          kind: "korean-noise",
          corrected: "",
        }),
      ),
    );
    expect(out.segments).toEqual([ko(3, 4, "다음 설명")]);
    expect(out.korean).toBe(1);
    expect(out.candidates).toEqual([]);
  });

  const other = (corrected: string, end = 2) =>
    review(
      line({ start: 1, end, original: "なあはむに", kind: "other", corrected }),
    );

  it("자리말이 섞인 문형 설명(other)은 고친 글을 한국어 설명 줄로 보인다", () => {
    const out = prepareReview(segments, other("누구누구の뭐뭐"));
    expect(out.segments).toEqual([
      ko(1, 2, "누구누구の뭐뭐"),
      ko(3, 4, "다음 설명"),
    ]);
    expect(out.candidates).toEqual([]);
  });

  it("고친 글이 없는 other는 숨긴다", () => {
    const out = prepareReview(segments, other(""));
    expect(out.segments).toEqual([ko(3, 4, "다음 설명")]);
    expect(out.dropped).toBe(1);
  });

  it("0.3초 미만 조각인 other는 고친 글이 있어도 숨긴다", () => {
    const out = prepareReview(
      [ja(1, 1.2, "なあはむに"), ko(3, 4, "다음 설명")],
      other("누구누구の", 1.2),
    );
    expect(out.segments).toEqual([ko(3, 4, "다음 설명")]);
  });
});

describe("한국어 줄의 받아쓰기 오타 고침(korean)", () => {
  const typo = line({
    start: 20,
    end: 22,
    original: "그 게임의 출신은",
    corrected: "그 게임의 출시는",
    kind: "korean",
  });

  it("한국어 줄을 고친 글로 바꾸고 고친 줄로 센다", () => {
    const out = prepareReview([ko(20, 22, "그 게임의 출신은")], review(typo));
    expect(out.segments).toEqual([ko(20, 22, "그 게임의 출시는")]);
    expect(out.koreanFixed).toBe(1);
    expect(out.candidates).toEqual([]);
  });

  it("고친 글에 한글이 없으면 원래 줄을 그대로 둔다", () => {
    const out = prepareReview(
      [ko(20, 22, "그 게임의 출신은")],
      review({ ...typo, corrected: "" }),
    );
    expect(out.segments).toEqual([ko(20, 22, "그 게임의 출신은")]);
  });
});

describe("예문 짝을 만들 자막(reviewedForPairs)", () => {
  const segments = [ja(10, 12, "山野カメラ"), ko(13, 15, "산의 카메라")];

  it("믿을 만한 일본어 고침은 글을 고친 글로 바꾸고 고친 줄로 표시한다", () => {
    expect(reviewedForPairs(segments, review(line()))).toEqual([
      { ...ja(10, 12, "山のカメラ。"), reviewed: true },
      ko(13, 15, "산의 카메라"),
    ]);
  });

  it("소리 확인을 통과하지 못한 고침은 받아 적은 글 그대로 둔다", () => {
    expect(
      reviewedForPairs(segments, review(line({ audioVerified: false }))),
    ).toEqual(segments);
  });

  it("확신이 high가 아닌 고침은 받아 적은 글 그대로 둔다", () => {
    expect(
      reviewedForPairs(segments, review(line({ confidence: "mid" }))),
    ).toEqual(segments);
  });

  it("한국어 줄 고침도 함께 반영한다", () => {
    const out = reviewedForPairs(
      segments,
      review(
        line({
          start: 13,
          end: 15,
          original: "산의 카메라",
          corrected: "산의 사진기",
          kind: "korean",
        }),
      ),
    );
    expect(out).toEqual([ja(10, 12, "山野カメラ"), ko(13, 15, "산의 사진기")]);
  });
});

describe("일본어 + 한국어 뒷말이 섞인 줄(splitAt)", () => {
  const segments = [ja(10, 12, "山のカメラかめらんで")];
  const mixed = { original: "山のカメラかめらんで", corrected: "山のカメラ" };

  it("일본어 부분 시각과 한국어 글이 있으면 둘로 나눈다", () => {
    const out = prepareReview(
      segments,
      review(line({ ...mixed, splitAt: 11.2, koreanPart: "카메라인데" })),
    );
    expect(out.segments).toEqual([
      ja(10, 11.2, "山のカメラ"),
      ko(11.2, 12, "카메라인데"),
    ]);
    expect(out.candidates.map((c) => [c.start, c.end])).toEqual([[10, 11.2]]);
  });

  it("한국어 글이 없으면 일본어 부분만 내준다", () => {
    const out = prepareReview(
      segments,
      review(line({ ...mixed, splitAt: 11.2 })),
    );
    expect(out.segments).toEqual([ja(10, 11.2, "山のカメラ")]);
  });

  it("일본어 부분 시각이 없으면 원래 줄 그대로 둔다(흐린 받아쓰기)", () => {
    const out = prepareReview(segments, review(line(mixed)));
    expect(out.segments).toEqual(segments);
  });

  it("구간 밖 시각은 쓰지 않는다", () => {
    const out = prepareReview(
      segments,
      review(line({ ...mixed, splitAt: 12 })),
    );
    expect(out.segments).toEqual(segments);
    expect(out.split).toBe(0);
  });
});

describe("한국어 앞말 + 일본어가 섞인 줄(japaneseSide: after)", () => {
  const segments = [ja(10, 12, "かめらは山のカメラ")];
  const mixed = { original: "かめらは山のカメラ", corrected: "山のカメラ" };

  it("일본어가 splitAt 뒤면 한국어 줄과 일본어 줄 차례로 나눈다", () => {
    const out = prepareReview(
      segments,
      review(
        line({
          ...mixed,
          splitAt: 10.8,
          japaneseSide: "after",
          koreanPart: "카메라는",
        }),
      ),
    );
    expect(out.segments).toEqual([
      ko(10, 10.8, "카메라는"),
      ja(10.8, 12, "山のカメラ"),
    ]);
    expect(out.candidates.map((c) => [c.start, c.end])).toEqual([[10.8, 12]]);
  });

  it("옛 이름 jaSide(ja-after)도 같은 뜻으로 읽는다", () => {
    const file = transcriptReviewSchema.parse({
      ...review(),
      lines: [{ ...line({ ...mixed, splitAt: 10.8 }), jaSide: "ja-after" }],
    });
    expect(file.lines[0].japaneseSide).toBe("after");
    expect(prepareReview(segments, file).segments).toEqual([
      ja(10.8, 12, "山のカメラ"),
    ]);
  });

  it("방향이 없으면 일본어가 앞(before)으로 본다", () => {
    const file = transcriptReviewSchema.parse(
      review(line({ ...mixed, splitAt: 10.8 })),
    );
    expect(file.lines[0].japaneseSide).toBeUndefined();
    expect(prepareReview(segments, file).segments).toEqual([
      ja(10, 10.8, "山のカメラ"),
    ]);
  });

  it("모르는 필드(audio의 추가 점수 등)가 있어도 읽는다", () => {
    const extra = {
      ...line(),
      audio: { simPlain: 1, simOriginal: 0.5, plainWhole: "…" },
      index: 3,
    };
    expect(() =>
      transcriptReviewSchema.parse({ ...review(), lines: [extra] }),
    ).not.toThrow();
  });
});

describe("정상 카드로 올릴 줄", () => {
  const none = new Set<string>();

  it("확신 높고 소리 확인을 통과했으며 prompt 없는 whisper도 고친 글에 가까워졌으면 올린다", () => {
    expect(promotable(line(), none)).toBe(true);
  });

  it("확신이 mid·low면 올리지 않는다", () => {
    expect(promotable(line({ confidence: "mid" }), none)).toBe(false);
    expect(promotable(line({ confidence: "low" }), none)).toBe(false);
  });

  it("소리 확인에 실패했으면 교재 낱말과 같아도 올리지 않는다", () => {
    const known = new Set([plainForm("山のカメラ。")]);
    expect(promotable(line({ audioVerified: false }), known)).toBe(false);
  });

  it("prompt 없는 whisper가 원래 글보다 가까워지지 않았으면 올리지 않는다", () => {
    const audio = { simPlain: 0.6, simOriginal: 0.6, spellingOnly: false };
    expect(promotable(line({ audio }), none)).toBe(false);
  });

  it("교재 낱말·등장인물 이름과 정확히 같으면 whisper 결과가 그대로여도 올린다", () => {
    const audio = { simPlain: 0.6, simOriginal: 0.6, spellingOnly: false };
    const word = line({
      audio,
      corrected: "カメラマン",
      reading: "かめらまん",
    });
    expect(promotable(word, new Set([plainForm("カメラマン")]))).toBe(true);
    // 가나 종류가 다르면 같은 낱말로 보지 않는다
    expect(promotable(word, new Set([plainForm("かめらまん")]))).toBe(false);
  });

  it("표기만 고친 줄은 prompt 없는 whisper 결과가 기준 이상이면 올린다", () => {
    const same = { simOriginal: 1, spellingOnly: true };
    expect(promotable(line({ audio: { ...same, simPlain: 1 } }), none)).toBe(
      true,
    );
    expect(promotable(line({ audio: { ...same, simPlain: 0.8 } }), none)).toBe(
      false,
    );
  });

  describe("가나 3글자 이하인 짧은 줄", () => {
    const short = (
      audio: ReviewLine["audio"],
      over: Partial<ReviewLine> = {},
    ) => line({ corrected: "山だ", reading: "やまだ", audio, ...over });

    it("prompt 없는 whisper가 고친 글을 그대로 받아 적었고 원래 글보다 가까우면 올린다", () => {
      expect(promotable(short({ simPlain: 1, simOriginal: 0.67 }), none)).toBe(
        true,
      );
    });

    it("whisper가 원래 글보다 가까워졌어도 기준에 못 미치면(한 글자라도 다르면) 올리지 않는다", () => {
      // 4글자부터는 같은 점수로 올린다
      const audio = { simPlain: 0.67, simOriginal: 0.33 };
      expect(promotable(short(audio), none)).toBe(false);
      expect(
        promotable(
          line({ corrected: "山かな", reading: "やまかな", audio }),
          none,
        ),
      ).toBe(true);
    });

    it("원래 글 점수가 없으면 표기만 고친 줄일 때만 올린다", () => {
      expect(promotable(short({ simPlain: 1, simOriginal: null }), none)).toBe(
        false,
      );
      expect(
        promotable(
          short({ simPlain: 1, simOriginal: 1, spellingOnly: true }),
          none,
        ),
      ).toBe(true);
    });

    it("교재 낱말과 정확히 같으면 whisper 점수가 낮아도 올린다", () => {
      const audio = { simPlain: 0.33, simOriginal: 0.33 };
      expect(promotable(short(audio), new Set([plainForm("山だ")]))).toBe(true);
    });

    it("소리 확인을 통과하지 못했으면 교재 낱말과 같아도 올리지 않는다", () => {
      const audio = { simPlain: 1, simOriginal: 0.5 };
      expect(
        promotable(
          short(audio, { audioVerified: false }),
          new Set([plainForm("山だ")]),
        ),
      ).toBe(false);
    });
  });

  it("긍정·부정 대답 낱말은 올리지 않는다", () => {
    expect(
      promotable(line({ corrected: "うーん", reading: "うーん" }), none),
    ).toBe(false);
  });

  it("한글이 섞인 고친 글이나 헛것·한국어 줄은 올리지 않는다", () => {
    expect(promotable(line({ corrected: "뭐뭐のカメラ" }), none)).toBe(false);
    expect(promotable(line({ kind: "other" }), none)).toBe(false);
    expect(promotable(line({ kind: "korean-noise" }), none)).toBe(false);
  });

  it("이름(name) 줄도 같은 기준으로 올린다", () => {
    expect(promotable(line({ kind: "name" }), none)).toBe(true);
  });
});

describe("일본어를 한글로 받아 적은 줄을 '일본어 (뜻)' 꼴로 고친 한국어 줄", () => {
  const glossed = (corrected: string, over: Partial<ReviewLine> = {}) =>
    line({
      start: 3,
      end: 4,
      original: "야마다",
      kind: "korean",
      corrected,
      reading: null,
      ko: null,
      audioVerified: null,
      audio: null,
      ...over,
    });
  const segments = [ja(1, 2, "山だ"), ko(3, 4, "야마다")];

  it("한국어 줄로는 지금처럼 보이고, 일본어 부분과 뜻을 소리로 들은 일본어 후보로 남긴다", () => {
    const out = prepareReview(segments, review(glossed("山だ (산이다)")));
    expect(out.segments).toEqual([ja(1, 2, "山だ"), ko(3, 4, "山だ (산이다)")]);
    expect(out.candidates).toHaveLength(1);
    const c = out.candidates[0];
    expect([c.start, c.end, c.heardAsKorean]).toEqual([3, 4, true]);
    expect([c.line.kind, c.line.corrected, c.line.ko]).toEqual([
      "japanese",
      "山だ",
      "산이다",
    ]);
  });

  it("괄호 밖에 한글이 있거나 괄호 안에 한글이 없으면 후보로 남기지 않는다", () => {
    for (const text of ["산 山だ (산이다)", "山だ (やま)", "산이다"]) {
      const out = prepareReview(segments, review(glossed(text)));
      expect(out.candidates).toEqual([]);
    }
  });

  it("교재 낱말과 정확히 같으면 소리 확인 점수가 없어도 올리고, 아니면 올리지 않는다", () => {
    const [c] = prepareReview(
      segments,
      review(glossed("山だ (산이다)")),
    ).candidates;
    expect(promotable(c.line, new Set([plainForm("山だ")]), 0.85, true)).toBe(
      true,
    );
    expect(promotable(c.line, new Set(), 0.85, true)).toBe(false);
  });

  it("확신이 high가 아니면 교재 낱말과 같아도 올리지 않는다", () => {
    const [c] = prepareReview(
      segments,
      review(glossed("山だ (산이다)", { confidence: "mid" })),
    ).candidates;
    expect(promotable(c.line, new Set([plainForm("山だ")]), 0.85, true)).toBe(
      false,
    );
  });
});

describe("대답 낱말 줄(정해진 대답 카드로 보일 줄)", () => {
  const answer = (corrected: string, over: Partial<ReviewLine> = {}) =>
    line({ corrected, reading: null, ...over });

  it("확신 높고 소리 확인을 통과한 대답 낱말은 대답 카드 후보다", () => {
    expect(reviewAnswer(answer("ええ。"), false)).toBe("ええ");
  });

  it("한글로 받아 적은 소리를 대답 낱말로 고친 줄도 확신이 높으면 후보다", () => {
    expect(
      reviewAnswer(
        answer("いいえ", { audioVerified: null, audio: null }),
        true,
      ),
    ).toBe("いいえ");
  });

  it("확신이 high가 아니거나 소리 확인이 없으면 후보가 아니다", () => {
    expect(reviewAnswer(answer("ええ。", { confidence: "mid" }), false)).toBe(
      null,
    );
    expect(
      reviewAnswer(answer("ええ。", { audioVerified: false }), false),
    ).toBe(null);
  });

  it("うん·ううん은 뜻이 응·아니와 맞을 때만 후보다(소리로는 서로 틀리기 쉽다)", () => {
    expect(reviewAnswer(answer("ううん", { ko: "아니." }), false)).toBe(
      "ううん",
    );
    expect(reviewAnswer(answer("ううん", { ko: "응." }), false)).toBe(null);
    expect(reviewAnswer(answer("うん", { ko: "응" }), false)).toBe("うん");
    expect(reviewAnswer(answer("うん", { ko: "" }), false)).toBe(null);
  });

  it("대답 낱말이 아닌 줄은 후보가 아니다", () => {
    expect(reviewAnswer(answer("山だ"), false)).toBe(null);
  });
});

describe("올린 줄 카드의 낱말 칩", () => {
  const card = (words: CueCard["words"]): CueCard => ({
    sentences: [{ ja: "空く", ko: "비다", ruby: [{ text: "空く" }] }],
    whole: true,
    words,
  });

  it("고친 글 통째와 표기가 같은데 읽기가 다른 낱말(다른 강의 같은 표기 낱말)은 칩에서 뺀다", () => {
    const other = { ja: "空く", reading: "すく", ko: "비다(붐비지 않다)" };
    const part = { ja: "空", reading: "そら", ko: "하늘" };
    expect(
      withoutOtherReadings(card([other, part]), "空く", "あく").words,
    ).toEqual([part]);
  });

  it("읽기가 같거나 고친 줄에 읽기가 없으면 그대로 둔다", () => {
    const same = { ja: "空く", reading: "あく", ko: "비다" };
    expect(withoutOtherReadings(card([same]), "空く", "あく").words).toEqual([
      same,
    ]);
    expect(withoutOtherReadings(card([same]), "空く", null).words).toEqual([
      same,
    ]);
  });
});

describe("올린 줄을 자막에 넣기", () => {
  const card = (ja: string, origin?: "transcript"): CueCard => ({
    ...(origin ? { origin } : {}),
    sentences: [{ ja, ko: "뜻", ruby: [{ text: ja }] }],
    whole: true,
    words: [],
  });
  const promotion = (start: number, end: number, text: string) => ({
    start,
    end,
    text,
    card: { ...card(text, "transcript"), reviewed: true },
  });

  it("같은 시각 구간의 글과 카드를 바꾼다", () => {
    const out = promoteSegments(
      [ko(0, 1, "설명"), ja(2, 3, "山野カメラ")],
      {},
      [promotion(2, 3, "山のカメラ")],
    );
    expect(out.segments[1].text).toBe("山のカメラ");
    expect(out.cards["1"].reviewed).toBe(true);
  });

  it("이미 소책자 문장과 맞은 구간은 그대로 둔다", () => {
    const booklet = card("山のカメラだ");
    const out = promoteSegments([ja(2, 3, "山のカメラだ")], { "0": booklet }, [
      promotion(2, 3, "山のカメラ"),
    ]);
    expect(out.cards["0"]).toBe(booklet);
    expect(out.segments[0].text).toBe("山のカメラだ");
  });

  it("앞뒤 맥락으로 짐작한 소책자 카드는 글이 교정한 줄과 다르면 교정 줄로 바꾼다", () => {
    const guessed = { ...card("ああ、山のカメラだ。"), inferred: true };
    const out = promoteSegments([ja(2, 3, "山のカメラか")], { "0": guessed }, [
      promotion(2, 3, "山のカメラか？"),
    ]);
    expect(out.cards["0"].reviewed).toBe(true);
    expect(out.segments[0].text).toBe("山のカメラか？");
  });

  it("앞뒤 맥락으로 짐작한 소책자 카드라도 글이 교정한 줄과 같으면 그대로 둔다", () => {
    const guessed = { ...card("山のカメラだ。"), inferred: true };
    const out = promoteSegments([ja(2, 3, "山のカメラだ")], { "0": guessed }, [
      promotion(2, 3, "山のカメラだ"),
    ]);
    expect(out.cards["0"]).toBe(guessed);
  });

  it("거르기 단계에서 빠진 줄은 시각 차례 자리에 다시 넣고 카드 열쇠를 새로 매긴다", () => {
    const later = card("川だ");
    const out = promoteSegments(
      [ko(0, 1, "설명"), ja(5, 6, "川だ")],
      { "1": later },
      [promotion(2, 3, "山のカメラ")],
    );
    expect(out.segments.map((s) => s.start)).toEqual([0, 2, 5]);
    expect(out.cards["1"].reviewed).toBe(true);
    expect(out.cards["2"]).toBe(later);
  });
});
