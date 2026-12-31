import { describe, expect, it } from "vitest";
import { fakeLesson } from "@/lib/ilmuta/__fixtures__/lesson";
import { lessonQueue } from "@/lib/ilmuta/tracks";
import { partPlace } from "./part";

describe("강의 파일 차례", () => {
  it("강의 다음에 예문이 차례대로 오고, 다음 강을 안다", () => {
    const queue = lessonQueue(fakeLesson(1));
    expect(queue.map((t) => t.part?.index)).toEqual(queue.map((_, i) => i));
    expect(queue[0].part?.secs).toHaveLength(queue.length);
    expect(queue[0].part?.next).toEqual({ label: "2강", href: "/ilmuta/2" });
  });

  it("마지막 60강에는 다음 강이 없다", () => {
    expect(lessonQueue(fakeLesson(60))[0].part?.next).toBeUndefined();
  });
});

describe("강 전체에서 지금 자리", () => {
  it("앞 파일 길이를 더해 강 전체 시각을 낸다", () => {
    const p = partPlace({ index: 1, secs: [600, 100, 300] }, 40);
    expect([p.no, p.count, p.at, p.total]).toEqual([2, 3, 640, 1000]);
  });

  it("앞 파일은 다 채우고, 지금 파일은 들은 만큼, 뒤 파일은 비운다", () => {
    const p = partPlace({ index: 1, secs: [600, 100, 300] }, 25);
    expect(p.segments).toEqual([
      { share: 0.6, done: 1 },
      { share: 0.1, done: 0.25 },
      { share: 0.3, done: 0 },
    ]);
  });

  it("실제 길이가 적힌 길이보다 조금 길어도 다음 파일로 넘쳐 세지 않는다", () => {
    expect(partPlace({ index: 0, secs: [100, 50] }, 103).at).toBe(100);
  });
});
