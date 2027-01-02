import { describe, expect, it } from "vitest";
import {
  advanced,
  cueCandidates,
  followPair,
  isFirstLecture,
  itemOfSrc,
  lectureItem,
  matchedCue,
  nearStart,
  normalize,
  type Segment,
  sampleAppendixLines,
  sampleCues,
  sampleJa,
  shownSegments,
  shownStatus,
  showsLine,
} from "./judge";

// 교재 문장을 옮기지 않으려고 모양만 같은 가짜 줄을 쓴다
const seg = (
  start: number,
  end: number,
  text: string,
  lang: "ja" | "ko" = "ja",
): Segment => ({ start, end, text, lang });

const SEGMENTS = [
  seg(0, 4, "안녕하세요 오늘은", "ko"),
  seg(4, 7, "あいうえおかきくけこ"),
  seg(7, 9.5, "さしすせそたちつてと"),
  seg(9.5, 20, "이 문장은 이렇게 읽습니다", "ko"),
  seg(20, 24, "なにぬねのはひふへほ"),
];

describe("shownSegments", () => {
  it("카드에 고친 글이 있는 줄은 받아 적은 글 대신 고친 글을 쓴다", () => {
    const t = {
      book: "ilmuta",
      item: "L01",
      kind: "lecture",
      durationSec: 30,
      segments: [
        { start: 0, end: 4, text: "깨진 받아쓰기 ㄴ ㄴ", lang: "ko" as const },
        { start: 4, end: 8, text: "그대로인 줄", lang: "ko" as const },
      ],
      cards: {
        "0": {
          origin: "transcript" as const,
          sentences: [],
          whole: false,
          words: [],
          text: "고쳐 적은 설명 줄",
          reviewed: true,
        },
      },
    };
    expect(shownSegments(t).map((s) => s.text)).toEqual([
      "고쳐 적은 설명 줄",
      "그대로인 줄",
    ]);
  });
});

describe("normalize", () => {
  it("빈칸과 일본어 문장부호를 지운다", () => {
    expect(normalize("あい、 うえ。\n「お」")).toBe("あいうえお");
  });
});

describe("cueCandidates", () => {
  it("일본어 줄 도중이면 그 줄 하나만 후보다", () => {
    expect(cueCandidates(SEGMENTS, 5).map((s) => s.start)).toEqual([4]);
  });

  it("한국어 설명 중이면 설명 줄과 방금 나온 일본어 줄이 후보다", () => {
    expect(cueCandidates(SEGMENTS, 12).map((s) => s.start)).toEqual([9.5, 7]);
  });

  it("첫 줄 전이면 후보가 없다", () => {
    expect(cueCandidates([seg(3, 5, "あ")], 1)).toEqual([]);
  });
});

describe("matchedCue", () => {
  it("칸 글에 후보 줄 앞 여덟 자가 들어 있으면 그 줄을 돌려준다", () => {
    const shown = "지금 일본어\nあいう えおかきく けこ\n뜻";
    expect(matchedCue(shown, [SEGMENTS[1]])?.start).toBe(4);
  });

  it("다른 줄의 글만 보이면 null이다", () => {
    expect(matchedCue("なにぬねのはひふへほ", [SEGMENTS[1]])).toBeNull();
  });

  it("칸이 비었으면 null이다", () => {
    expect(matchedCue("  ", [SEGMENTS[1]])).toBeNull();
  });
});

describe("followPair", () => {
  it("일본어 줄 짝이 있으면 그것을 먼저 고른다", () => {
    const pair = followPair(SEGMENTS);
    expect(pair?.map((s) => s.start)).toEqual([4, 7]);
  });

  it("일본어 짝이 없으면 3초 안에 이어지는 2.5초 넘는 줄 짝을 언어와 상관없이 고른다", () => {
    const talk = [
      seg(0, 5, "처음 설명입니다", "ko"),
      seg(5, 8, "あいうえおかきく"),
      seg(8, 14, "이렇게 말하면 됩니다", "ko"),
      seg(14, 20, "다음 설명으로 넘어갑니다", "ko"),
    ];
    expect(followPair(talk)?.map((s) => s.start)).toEqual([5, 8]);
  });

  it("다음 줄이 2.5초보다 짧거나 틈이 3초를 넘으면 고르지 않는다", () => {
    expect(
      followPair([
        seg(0, 3, "あいうえおか"),
        seg(3, 4, "짧은 줄", "ko"),
        seg(9, 15, "멀리 떨어진 줄", "ko"),
      ]),
    ).toBeNull();
  });
});

describe("sampleJa", () => {
  it("1.5초 넘는 일본어 줄 가운데 고르게 n개를 고른다", () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      seg(i * 3, i * 3 + 2, `かな${i}`),
    );
    expect(sampleJa(many, 3).map((s) => s.text)).toEqual([
      "かな1",
      "かな5",
      "かな8",
    ]);
  });
});

describe("shownStatus", () => {
  it("화면에 그림이나 그림 문자가 붙었으면 그대로 둔다", () => {
    expect(shownStatus("ええ", "picture")).toBe("picture");
    expect(shownStatus("テスト語", "emoji")).toBe("emoji");
  });

  it("그림이 없으면 그리지 않는 낱말은 noDraw, 아니면 missing이다", () => {
    expect(shownStatus("ええ", "none")).toBe("noDraw");
    expect(shownStatus("テスト語", "none")).toBe("missing");
  });

  it("그림 표에 있어도 화면에 그림이 없으면 빠진 것으로 센다", () => {
    expect(shownStatus("傘", "none")).toBe("missing");
  });
});

describe("advanced", () => {
  it("기다린 시간의 절반 넘게 나아가면 참이다", () => {
    expect(advanced(10, 13, 5)).toBe(true);
  });

  it("멈춰 있으면 거짓이다", () => {
    expect(advanced(10, 10.2, 5)).toBe(false);
  });
});

describe("sampleCues", () => {
  it("일본어 줄이 있으면 일본어 줄만 고른다", () => {
    expect(sampleCues(SEGMENTS, 3).map((s) => s.start)).toEqual([4, 7, 20]);
  });

  it("일본어 줄이 없으면 한국어 줄로 대신 고른다", () => {
    const ko = [
      seg(0, 4, "첫 설명입니다", "ko"),
      seg(4, 4.5, "짧음", "ko"),
      seg(5, 9, "둘째 설명입니다", "ko"),
    ];
    expect(sampleCues(ko, 3).map((s) => s.start)).toEqual([0, 5]);
  });
});

describe("lectureItem", () => {
  it("일무따는 강마다 강의 하나라 두 자리 강 번호다", () => {
    expect(lectureItem("ilmuta", 3)).toBe("L03");
  });

  it("일문따는 과의 첫 강의(-01)다", () => {
    expect(lectureItem("ilmunta", 12)).toBe("L12-01");
  });
});

describe("isFirstLecture", () => {
  it("첫 강의를 더 나눈 일문따 과는 그 첫 토막도 첫 강의다", () => {
    expect(isFirstLecture("ilmunta", 28, "L28-01-01")).toBe(true);
    expect(isFirstLecture("ilmunta", 12, "L12-01")).toBe(true);
  });

  it("둘째 토막이나 다른 과는 첫 강의가 아니다", () => {
    expect(isFirstLecture("ilmunta", 28, "L28-01-02")).toBe(false);
    expect(isFirstLecture("ilmunta", 28, "L27-01")).toBe(false);
  });
});

describe("itemOfSrc", () => {
  it("대문자 확장자도 떼고 자막 항목 이름만 남긴다", () => {
    expect(itemOfSrc("L05-02.MP3")).toBe("L05-02");
    expect(itemOfSrc("L01.mp3")).toBe("L01");
  });
});

describe("부록 판정", () => {
  const line = (start: number, end: number, ja: string, heading = false) => ({
    start,
    end,
    ja,
    heading,
  });

  it("머리 줄·짧은 줄·마지막 줄은 빼고 앞·가운데·끝 쪽 줄을 고른다", () => {
    const lines = [
      line(0, 2, "머리", true),
      line(3, 5, "あ"),
      line(6, 6.5, "い"),
      line(7, 9, "う"),
      line(10, 12, "え"),
      line(13, 15, "お"),
      line(16, 18, "か"),
    ];
    expect(sampleAppendixLines(lines, 3)).toEqual([1, 4, 5]);
    expect(sampleAppendixLines(lines.slice(0, 3), 3)).toEqual([1]);
  });

  it("칸 글에 그 줄 일본어가 있으면 보인다고 보고, 문장부호·띄어쓰기는 무시한다", () => {
    expect(
      showsLine("지금 줄 テスト、です。 뜻", line(0, 1, "テストです")),
    ).toBe(true);
    expect(showsLine("다른 글", line(0, 1, "テスト"))).toBe(false);
  });

  it("재생 위치가 줄 시작 무렵인지 본다", () => {
    expect(nearStart(9.9, line(10, 12, "あ"))).toBe(true);
    expect(nearStart(12.5, line(10, 12, "あ"))).toBe(false);
  });
});
