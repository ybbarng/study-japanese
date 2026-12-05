import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_RESUME } from "./resume";
import { useResume } from "./resume-store";
import { usePlayer } from "./store";

describe("seekTo", () => {
  beforeEach(() => {
    usePlayer.setState({ seekRequest: null, wantPlaying: false });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-05T08:00:00+09:00"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("누를 때마다 새 요청으로 쌓여 같은 위치를 두 번 눌러도 다시 옮긴다", () => {
    usePlayer.getState().seekTo(12.5);
    usePlayer.getState().seekTo(12.5);
    expect(usePlayer.getState().seekRequest).toEqual({
      sec: 12.5,
      token: 2,
      at: Date.parse("2027-01-05T08:00:00+09:00"),
    });
  });

  it("A–B 반복을 걸면 한 문장 반복이 풀리고, 한 문장 반복을 걸면 A–B가 풀린다", () => {
    const cue = { book: "ilmuta", item: "L03", start: 10, end: 14 };
    const ab = { book: "ilmuta", item: "L03", a: 20, b: 25 };
    usePlayer.getState().setCueLoop(cue);
    usePlayer.getState().setAbLoop(ab);
    expect(usePlayer.getState().cueLoop).toBeNull();
    expect(usePlayer.getState().abLoop).toEqual(ab);
    usePlayer.getState().setCueLoop(cue);
    expect(usePlayer.getState().abLoop).toBeNull();
    expect(usePlayer.getState().cueLoop).toEqual(cue);
  });

  it("멈춰 있었으면 그 위치부터 재생하도록 바꾼다", () => {
    usePlayer.getState().seekTo(3);
    expect(usePlayer.getState().wantPlaying).toBe(true);
  });
});

describe("playQueue의 처음 자리", () => {
  const track = {
    book: "ilmuta",
    item: "03-3",
    kind: "example",
    title: "시험 예문",
    src: "/media/ilmuta/03-3.mp3",
  } as const;

  beforeEach(() => {
    usePlayer.setState({ loadToken: 0, startAt: null, queue: [], index: 0 });
  });

  it("같은 트랙을 다시 올려도 이번 불러오기의 처음 자리로 새 자리를 남긴다", () => {
    usePlayer.getState().playQueue([track], 0, 3);
    usePlayer.getState().playQueue([track], 0, 9);
    expect(usePlayer.getState().startAt).toEqual({ sec: 9, token: 2 });
    expect(usePlayer.getState().loadToken).toBe(2);
  });

  it("처음 자리 없이 올리면 앞서 남긴 자리를 지워 처음부터 튼다", () => {
    usePlayer.getState().playQueue([track], 0, 9);
    usePlayer.getState().playQueue([track]);
    expect(usePlayer.getState().startAt).toBeNull();
  });
});

describe("이어 듣기", () => {
  const lecture = {
    book: "ilmuta",
    item: "L03",
    kind: "lecture",
    title: "3강 강의",
    src: "/media/ilmuta/L03.mp3",
  } as const;
  const example = {
    book: "ilmuta",
    item: "03-1",
    kind: "example",
    title: "3강 예문",
    src: "/media/ilmuta/03-1.mp3",
  } as const;

  beforeEach(() => {
    usePlayer.setState({ loadToken: 0, startAt: null, queue: [], index: 0 });
    useResume.setState({ doc: EMPTY_RESUME });
    useResume.getState().record(lecture, 192, 600);
  });

  it("자리를 정하지 않고 강의를 열면 멈췄던 자리 3초 앞에서 시작한다", () => {
    usePlayer.getState().playQueue([lecture, example]);
    expect(usePlayer.getState().startAt).toEqual({
      sec: 189,
      token: 1,
      resumed: true,
    });
  });

  it("자막 줄처럼 자리를 정해 열면 그 자리를 따른다", () => {
    usePlayer.getState().playQueue([lecture], 0, 42);
    expect(usePlayer.getState().startAt).toEqual({ sec: 42, token: 1 });
  });

  it("0초를 정해 열면 남은 자리가 있어도 처음부터 튼다", () => {
    usePlayer.getState().playQueue([lecture], 0, 0);
    expect(usePlayer.getState().startAt).toBeNull();
  });

  it("다음 트랙으로 넘어갈 때도 그 트랙에 남은 자리에서 시작한다", () => {
    usePlayer.getState().playQueue([example, lecture]);
    usePlayer.getState().jump(1);
    expect(usePlayer.getState().startAt).toEqual({
      sec: 189,
      token: 2,
      resumed: true,
    });
  });

  it("같은 트랙을 처음부터 다시 틀면(이전 단추·한 곡 반복) 이어 틀지 않는다", () => {
    usePlayer.getState().playQueue([example]);
    usePlayer.getState().restart();
    expect(usePlayer.getState().startAt).toBeNull();
  });
});
