import { describe, expect, it } from "vitest";
import type { CueCard } from "./card-schema";
import {
  plainForm,
  plainKanaOf,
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

  it("빠진 말로 적은 줄의 시각에 새 자막이 이미 있으면 두 번 넣지 않는다", () => {
    const missed = line({
      start: 10.1,
      end: 11.5,
      original: "",
      corrected: "山のカメラ。",
      settled: true,
    });
    const out = prepareReview(segments, review(missed));
    expect(out.segments).toHaveLength(segments.length);
    expect(out.mismatched).toBe(1);
  });

  it("받아쓰기가 통째로 빠뜨린 말(원래 글이 빈 정한 줄)은 그 시각에 새로 넣는다", () => {
    const missed = line({
      start: 8.5,
      end: 9.5,
      original: "",
      corrected: "시험 설명을 잇습니다.",
      kind: "korean",
      settled: true,
    });
    const out = prepareReview(segments, review(missed));
    expect(out.segments.map((s) => [s.start, s.text, s.lang])).toEqual([
      [0, "시험 설명입니다", "ko"],
      [8.5, "시험 설명을 잇습니다.", "ko"],
      [10, "山野カメラ", "ja"],
    ]);
    expect(out.mismatched).toBe(0);
  });

  it("강사의 한국어 말로 정한 줄은 일본어 카드를 붙이지 않을 줄로 알린다. 일본어가 섞인 설명은 아니다", () => {
    const fixed = (start: number, corrected: string) =>
      line({
        start,
        end: start + 1,
        original: "카메라",
        corrected,
        kind: "korean",
        settled: true,
      });
    const out = prepareReview(
      [ko(1, 2, "카메라"), ko(3, 4, "카메라")],
      review(fixed(1, "카메라"), fixed(3, "の 뒤에 카메라")),
    );
    expect([...out.settledKorean]).toEqual([1]);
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

describe("한 줄을 두 군데 이상에서 나누기(splitAt 여럿)", () => {
  // 한국어 앞말 + 일본어 + 한국어 뒷말
  const segments = [ja(10, 13, "かめらは山のカメラそうじょ")];
  const mixed = {
    start: 10,
    end: 13,
    original: "かめらは山のカメラそうじょ",
    corrected: "山のカメラ",
  };

  it("나누는 시각 둘과 일본어 토막 차례가 있으면 한국어·일본어·한국어 세 줄로 나눈다", () => {
    const out = prepareReview(
      segments,
      review(
        line({
          ...mixed,
          splitAt: [10.8, 12.1],
          japanesePiece: 1,
          koreanPart: ["카메라는", "그렇죠"],
        }),
      ),
    );
    expect(out.segments).toEqual([
      ko(10, 10.8, "카메라는"),
      ja(10.8, 12.1, "山のカメラ"),
      ko(12.1, 13, "그렇죠"),
    ]);
    expect(out.candidates.map((c) => [c.start, c.end])).toEqual([[10.8, 12.1]]);
    expect(out.split).toBe(1);
  });

  it("한국어 글이 빈 토막은 내주지 않는다", () => {
    const out = prepareReview(
      segments,
      review(
        line({
          ...mixed,
          splitAt: [10.8, 12.1],
          japanesePiece: 1,
          koreanPart: ["", "그렇죠"],
        }),
      ),
    );
    expect(out.segments).toEqual([
      ja(10.8, 12.1, "山のカメラ"),
      ko(12.1, 13, "그렇죠"),
    ]);
  });

  it("시각이 차례대로가 아니거나 구간 밖이면 나누지 않는다", () => {
    for (const splitAt of [
      [12.1, 10.8],
      [10.8, 13],
      [10.8, 10.8],
    ]) {
      const out = prepareReview(
        segments,
        review(line({ ...mixed, splitAt, japanesePiece: 1 })),
      );
      expect(out.segments).toEqual(segments);
      expect(out.split).toBe(0);
    }
  });

  it("일본어 토막 차례가 토막 수를 넘으면 나누지 않는다", () => {
    const out = prepareReview(
      segments,
      review(line({ ...mixed, splitAt: [10.8, 12.1], japanesePiece: 3 })),
    );
    expect(out.segments).toEqual(segments);
  });

  it("교정 파일에서 시각 목록과 한국어 글 목록을 읽는다", () => {
    const file = transcriptReviewSchema.parse(
      review(
        line({
          ...mixed,
          splitAt: [10.8, 12.1],
          japanesePiece: 1,
          koreanPart: ["카메라는", "그렇죠"],
        }),
      ),
    );
    expect(file.lines[0].splitAt).toEqual([10.8, 12.1]);
    expect(file.lines[0].koreanPart).toEqual(["카메라는", "그렇죠"]);
  });

  it("시각 하나를 목록으로 적어도 한 번 나누기와 같다", () => {
    const one = prepareReview(
      [ja(10, 12, "山のカメラかめらんで")],
      review(
        line({
          original: "山のカメラかめらんで",
          corrected: "山のカメラ",
          splitAt: [11.2],
          koreanPart: "카메라인데",
        }),
      ),
    );
    expect(one.segments).toEqual([
      ja(10, 11.2, "山のカメラ"),
      ko(11.2, 12, "카메라인데"),
    ]);
  });
});

describe("읽는 법으로 견주는 소리 확인", () => {
  const none = new Set<string>();
  // whisper가 같은 소리를 다른 한자로 적어 표기 닮음(simPlain)은 낮다
  const sameSound = (over: Partial<ReviewLine> = {}) =>
    line({
      original: "山田の皮",
      corrected: "山田の川。",
      reading: "やまだのかわ",
      audioVerified: false,
      audio: { simPlain: 0.75, simOriginal: 0.75, plain: "山田の皮" },
      ...over,
    });

  it("prompt 없는 whisper 글의 읽기가 고친 글의 읽기와 같으면 소리 확인을 통과한 것으로 보고 올린다", () => {
    expect(promotable(sameSound(), none)).toBe(false);
    expect(
      promotable(sameSound(), none, 0.85, { plainKana: "やまだのかわ" }),
    ).toBe(true);
  });

  it("읽기가 기준(0.85)에 못 미치면 올리지 않는다", () => {
    // 여섯 글자 중 하나가 다르다(0.83)
    expect(
      promotable(sameSound(), none, 0.85, { plainKana: "やまだのかさ" }),
    ).toBe(false);
  });

  it("긴 줄은 읽기가 기준 이상이면 한두 글자 달라도 올린다", () => {
    const long = sameSound({
      corrected: "山田の川で、あさごはんをたべる。",
      reading: "やまだのかわであさごはんをたべる",
    });
    expect(
      promotable(long, none, 0.85, {
        plainKana: "やまだのかわであさごはんおたべる",
      }),
    ).toBe(true);
  });

  it("가나 3글자 이하인 짧은 줄은 읽기가 똑같아야 올린다", () => {
    const short = sameSound({ corrected: "川だ", reading: "かわだ" });
    expect(promotable(short, none, 0.85, { plainKana: "かわだ" })).toBe(true);
    expect(promotable(short, none, 0.85, { plainKana: "かわた" })).toBe(false);
  });

  it("고친 글의 가나와 읽는 법이 어긋나면 올리지 않는다", () => {
    const off = sameSound({ reading: "やまだがかわ" });
    expect(promotable(off, none, 0.85, { plainKana: "やまだがかわ" })).toBe(
      false,
    );
  });

  it("읽는 법이 없거나 확신이 high가 아니면 올리지 않는다", () => {
    const opts = { plainKana: "やまだのかわ" };
    expect(promotable(sameSound({ reading: null }), none, 0.85, opts)).toBe(
      false,
    );
    expect(promotable(sameSound({ confidence: "mid" }), none, 0.85, opts)).toBe(
      false,
    );
  });

  describe("whisper 글의 읽기(plainKanaOf)", () => {
    const toKana = (t: string) => t.replace("川", "かわ");

    it("교정 파일의 plainReading이 있으면 그것을 쓴다", () => {
      expect(
        plainKanaOf(
          { plain: "山田の皮", plainReading: "やまだのかわ" },
          toKana,
        ),
      ).toBe("やまだのかわ");
    });

    it("plain을 낱말 표로 가나로 풀어 한자가 남지 않으면 그 글을 쓴다", () => {
      expect(plainKanaOf({ plain: "やまだの川" }, toKana)).toBe("やまだのかわ");
    });

    it("풀고도 한자나 숫자가 남으면 읽기를 모르는 것으로 본다", () => {
      expect(plainKanaOf({ plain: "山田の川" }, toKana)).toBeNull();
      expect(plainKanaOf({ plain: "2の川" }, toKana)).toBeNull();
      expect(plainKanaOf({ simPlain: 1 }, toKana)).toBeNull();
      expect(plainKanaOf(null, toKana)).toBeNull();
    });
  });
});

describe("일본어 낱말을 한글로 받아 적은 줄을 일본어 줄(japanese)로 고친 것", () => {
  const segments = [ja(1, 2, "山だ"), ko(3, 4, "야마다")];
  const hangul = (over: Partial<ReviewLine> = {}) =>
    line({
      start: 3,
      end: 4,
      original: "야마다",
      corrected: "山だ",
      reading: "やまだ",
      ko: "산이다",
      audioVerified: null,
      audio: null,
      ...over,
    });

  it("원래 글이 한글뿐이면 한글로 들은 줄 후보로 남긴다", () => {
    const [c] = prepareReview(segments, review(hangul())).candidates;
    expect([c.start, c.end, c.hangulOriginal]).toEqual([3, 4, true]);
    // 화면에는 올리기 전까지 한국어 줄 그대로
    expect(prepareReview(segments, review(hangul())).segments).toEqual(
      segments,
    );
  });

  it("그 강 낱말 목록과 정확히 같으면 소리 확인 없이도 올리고, 아니면 올리지 않는다", () => {
    const [c] = prepareReview(segments, review(hangul())).candidates;
    const opts = { hangulOriginal: c.hangulOriginal };
    expect(promotable(c.line, new Set([plainForm("山だ")]), 0.85, opts)).toBe(
      true,
    );
    expect(promotable(c.line, new Set(), 0.85, opts)).toBe(false);
  });

  it("원래 글에 가나·한자가 섞였으면 한글로 들은 줄로 보지 않는다", () => {
    const mixed = [ja(3, 4, "야마山だ")];
    const [c] = prepareReview(
      mixed,
      review(hangul({ original: "야마山だ" })),
    ).candidates;
    expect(c.hangulOriginal).toBeUndefined();
  });

  it("확신이 high가 아니면 낱말 목록과 같아도 올리지 않는다", () => {
    const [c] = prepareReview(
      segments,
      review(hangul({ confidence: "mid" })),
    ).candidates;
    expect(
      promotable(c.line, new Set([plainForm("山だ")]), 0.85, {
        hangulOriginal: true,
      }),
    ).toBe(false);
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

  it("짜임까지 보고 정한 줄(settled)은 소책자 문장과 맞은 구간이어도 바꾼다", () => {
    const out = promoteSegments(
      [ja(2, 3, "山のカメラだ")],
      { "0": card("山のカメラだ。") },
      [{ ...promotion(2, 3, "山のカメラ？"), settled: true }],
    );
    expect(out.segments[0].text).toBe("山のカメラ？");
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
