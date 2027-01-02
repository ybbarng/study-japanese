import { describe, expect, it } from "vitest";
import {
  clearPosition,
  decideRecord,
  EMPTY_RESUME,
  followTarget,
  lastStoppedIndex,
  MAX_ENTRIES,
  mergeResume,
  parseResumeDoc,
  planResumeSync,
  type ResumeDoc,
  type ResumeTrack,
  recordPosition,
  resumePoint,
  resumeStart,
  TOMBSTONE_TTL_MS,
} from "./resume";

const T = Date.UTC(2027, 0, 5, 8, 0, 0);
const lecture: ResumeTrack = { book: "ilmuta", item: "L03", kind: "lecture" };
const other: ResumeTrack = { book: "ilmunta", item: "L01-1", kind: "lecture" };

/** 강의 하나를 sec초에 멈춘 문서 */
function stoppedAt(sec: number, at = T, track = lecture): ResumeDoc {
  return recordPosition(EMPTY_RESUME, track, sec, 600, at);
}

describe("decideRecord", () => {
  it.each([
    ["10분 강의 3분에서 멈추면 남긴다", 180, 600, "keep"],
    ["처음 10초 안에서 멈추면 지운다", 9.5, 600, "clear"],
    ["90%를 넘게 들었으면 끝까지 들은 것으로 보고 지운다", 541, 600, "clear"],
    ["30초보다 짧은 예문은 건드리지 않는다", 15, 20, "ignore"],
    ["길이를 아직 모르면 건드리지 않는다", 180, Number.NaN, "ignore"],
  ] as const)("%s", (_, sec, duration, expected) => {
    expect(decideRecord(sec, duration)).toBe(expected);
  });
});

describe("recordPosition", () => {
  it("멈춘 자리를 트랙마다 남긴다", () => {
    const doc = recordPosition(stoppedAt(192.34), other, 75, 300, T + 1);
    expect(resumePoint(doc, lecture)?.sec).toBe(192.3);
    expect(resumePoint(doc, other)?.sec).toBe(75);
  });

  it("트랙 제목·주소를 함께 남겨 첫 화면이 바로 틀 수 있게 한다", () => {
    const doc = recordPosition(
      EMPTY_RESUME,
      { ...lecture, src: "/media/ilmuta/L03.mp3", title: "3강 강의" },
      192,
      600,
      T,
    );
    expect(resumePoint(doc, lecture)).toMatchObject({
      src: "/media/ilmuta/L03.mp3",
      title: "3강 강의",
    });
  });

  it("끝까지 들으면 남았던 자리가 지워진다", () => {
    const doc = recordPosition(stoppedAt(192), lecture, 590, 600, T + 1000);
    expect(resumePoint(doc, lecture)).toBeNull();
    expect(doc.entries["ilmuta:lecture:L03"]?.updatedAt).toBe(T + 1000);
  });

  it("1초 안쪽으로만 움직였으면 같은 문서를 돌려준다(서버와 다시 맞추지 않게)", () => {
    const doc = stoppedAt(192);
    expect(recordPosition(doc, lecture, 192.6, 600, T + 10_000)).toBe(doc);
  });

  it("남은 자리가 없는 트랙을 처음 10초 안에서 멈추면 지운 표시를 만들지 않는다", () => {
    expect(recordPosition(EMPTY_RESUME, lecture, 4, 600, T)).toBe(EMPTY_RESUME);
  });

  it(`최근 ${MAX_ENTRIES}개만 남긴다`, () => {
    let doc = EMPTY_RESUME;
    for (let i = 0; i < MAX_ENTRIES + 5; i++)
      doc = recordPosition(
        doc,
        { book: "ilmuta", item: `L${i}`, kind: "lecture" },
        100,
        600,
        T + i,
      );
    expect(Object.keys(doc.entries)).toHaveLength(MAX_ENTRIES);
    expect(
      resumePoint(doc, { book: "ilmuta", item: "L0", kind: "lecture" }),
    ).toBeNull();
    expect(
      resumePoint(doc, { book: "ilmuta", item: "L64", kind: "lecture" })?.sec,
    ).toBe(100);
  });
});

describe("lastStoppedIndex", () => {
  const talk: ResumeTrack = { book: "ilmuta", item: "03-4", kind: "example" };

  it("그 강 파일들 가운데 가장 최근에 멈춘 것을 고른다", () => {
    const doc = recordPosition(stoppedAt(192), talk, 75, 300, T + 1);
    expect(lastStoppedIndex(doc, [lecture, talk])).toBe(1);
  });

  it("다른 강에서 멈춘 자리는 보지 않고 첫 파일을 고른다", () => {
    expect(lastStoppedIndex(stoppedAt(75, T, other), [lecture, talk])).toBe(0);
  });
});

describe("followTarget", () => {
  const entryOf = (doc: ResumeDoc) => doc.entries["ilmuta:lecture:L03"];

  it("PC에 100초에 멈춰 둔 강의를 폰이 300초까지 들었으면 297초로 옮긴다", () => {
    expect(followTarget(entryOf(stoppedAt(300)), 100, 600)).toBe(297);
  });

  it("이 기기가 멈춘 그 자리면 옮기지 않는다", () => {
    expect(followTarget(entryOf(stoppedAt(300)), 300, 600)).toBeNull();
  });

  it("이미 그 자리 3초 앞에 올라 있으면 옮기지 않는다", () => {
    expect(followTarget(entryOf(stoppedAt(300)), 297, 600)).toBeNull();
  });

  it("중간에 멈춰 있는데 다른 기기가 끝까지 들어 지웠으면 처음으로", () => {
    const cleared = clearPosition(stoppedAt(300), lecture, T + 1);
    expect(followTarget(entryOf(cleared), 300, 600)).toBe(0);
  });

  it("끝 무렵에 멈춰 있어 이 기기가 지운 것이면 옮기지 않는다", () => {
    const cleared = clearPosition(stoppedAt(300), lecture, T + 1);
    expect(followTarget(entryOf(cleared), 580, 600)).toBeNull();
  });

  it("남은 기록이 없는 트랙(짧은 예문 등)은 옮기지 않는다", () => {
    expect(followTarget(undefined, 12, 20)).toBeNull();
  });
});

describe("resumeStart", () => {
  it("남은 자리보다 3초 앞에서 시작한다", () => {
    expect(resumeStart(stoppedAt(192), lecture)).toBe(189);
  });

  it("남은 자리가 없으면 null(처음부터)", () => {
    expect(resumeStart(stoppedAt(192), other)).toBeNull();
  });

  it("처음부터를 눌러 지운 트랙은 null", () => {
    expect(
      resumeStart(clearPosition(stoppedAt(192), lecture, T + 1), lecture),
    ).toBeNull();
  });
});

describe("mergeResume", () => {
  it("두 기기의 서로 다른 트랙 자리를 모두 남긴다", () => {
    const merged = mergeResume(stoppedAt(100), stoppedAt(50, T, other), T);
    expect(resumePoint(merged, lecture)?.sec).toBe(100);
    expect(resumePoint(merged, other)?.sec).toBe(50);
  });

  it("같은 트랙이면 늦게 남긴 쪽 자리를 쓴다", () => {
    const phone = stoppedAt(300, T + 60_000);
    const mac = stoppedAt(100, T);
    expect(resumePoint(mergeResume(mac, phone, T), lecture)?.sec).toBe(300);
    expect(resumePoint(mergeResume(phone, mac, T), lecture)?.sec).toBe(300);
  });

  it("다른 기기에서 끝까지 들어 지운 자리는 이 기기의 옛 자리로 되살아나지 않는다", () => {
    const phoneFinished = clearPosition(stoppedAt(100, T), lecture, T + 60_000);
    const macOld = stoppedAt(100, T);
    expect(
      resumePoint(mergeResume(macOld, phoneFinished, T), lecture),
    ).toBeNull();
  });

  it("30일 지난 지운 표시는 버린다", () => {
    const cleared = clearPosition(stoppedAt(100), lecture, T);
    const merged = mergeResume(cleared, EMPTY_RESUME, T + TOMBSTONE_TTL_MS + 1);
    expect(merged.entries).toEqual({});
  });
});

describe("planResumeSync", () => {
  it("서버에 없으면 이 기기 문서를 보낸다", () => {
    const local = stoppedAt(100);
    expect(planResumeSync(local, null, T).put).toEqual({
      value: local,
      updatedAt: T,
    });
  });

  it("둘 다 비었으면 보내지 않는다", () => {
    expect(planResumeSync(EMPTY_RESUME, null, T).put).toBeNull();
  });

  it("서버 것이 이 기기 것을 다 품으면 받기만 하고 보내지 않는다", () => {
    const server = mergeResume(stoppedAt(100), stoppedAt(50, T + 5, other), T);
    const plan = planResumeSync(
      stoppedAt(100),
      { value: server, updatedAt: T + 5 },
      T,
    );
    expect(plan.put).toBeNull();
    expect(resumePoint(plan.merged, other)?.sec).toBe(50);
  });

  it("이 기기에만 있는 옛 자리를 보탤 때는 서버 시각보다 늦게 매겨 보낸다", () => {
    const server = stoppedAt(50, T + 5000, other);
    const plan = planResumeSync(
      stoppedAt(100, T),
      { value: server, updatedAt: T + 5000 },
      T,
    );
    expect(plan.put?.updatedAt).toBe(T + 5001);
    expect(resumePoint(plan.put?.value ?? EMPTY_RESUME, lecture)?.sec).toBe(
      100,
    );
  });
});

describe("parseResumeDoc", () => {
  it("모양이 틀린 기록만 버리고 나머지는 지킨다", () => {
    const doc = parseResumeDoc({
      entries: {
        a: stoppedAt(100).entries["ilmuta:lecture:L03"],
        b: { book: "ilmuta", item: "L04", kind: "lecture", sec: "많이" },
      },
    });
    expect(Object.keys(doc.entries)).toEqual(["ilmuta:lecture:L03"]);
  });

  it("사이트 밖 주소를 가진 기록은 버린다(첫 화면이 그대로 틀므로)", () => {
    const entry = {
      ...stoppedAt(100).entries["ilmuta:lecture:L03"],
      src: "https://example.com/x.mp3",
    };
    expect(parseResumeDoc({ entries: { a: entry } })).toEqual(EMPTY_RESUME);
  });

  it("문서가 아니면 빈 문서", () => {
    expect(parseResumeDoc("x")).toEqual(EMPTY_RESUME);
  });
});
