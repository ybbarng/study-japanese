import { describe, expect, it } from "vitest";
import { audioUrl } from "@/lib/kana/data";
import { LESSONS } from "@/lib/kana/lessons";
import {
  KANA_AUDIO,
  KANA_PAGES,
  kanaFiles,
  kanaNeedsSave,
  kanaText,
} from "./kana-pack";

describe("가나 화면 받아 둘 파일", () => {
  it("가나 홈·복습·써 보기·기억 유지 화면과 모든 레슨 화면을 담는다", () => {
    expect(KANA_PAGES).toEqual(
      expect.arrayContaining([
        "/kana",
        "/kana/review",
        "/kana/write",
        "/kana/check",
        "/kana/pairs",
        "/kana/dictation",
        "/kana/drill",
        "/kana/game/words",
        `/kana/lesson/${LESSONS[0].id}`,
        `/kana/lesson/${LESSONS[LESSONS.length - 1].id}`,
      ]),
    );
    expect(KANA_PAGES).toHaveLength(10 + LESSONS.length);
  });

  it("교재 문장을 서버에서 읽는 다리 읽기 화면은 담지 않는다", () => {
    expect(KANA_PAGES.some((p) => p.startsWith("/kana/read"))).toBe(false);
  });

  it("소리 파일은 기본·탁음·반탁음 71개를 재생 주소 그대로 담는다", () => {
    expect(KANA_AUDIO).toHaveLength(71);
    expect(KANA_AUDIO).toContain(audioUrl("a"));
    expect(KANA_AUDIO).toContain(audioUrl("pa"));
    expect(KANA_AUDIO).not.toContain(audioUrl("kya"));
  });

  it("지울 파일 목록에 공용 화면(첫 화면·받아 둔 강 목록)을 넣지 않는다", () => {
    const urls = kanaFiles().flatMap((g) => g.urls);
    expect(urls).not.toContain("/");
    expect(urls).not.toContain("/offline");
  });

  it("글꼴을 고를 글에 히라가나·가타카나 글자와 레슨 낱말 뜻이 들어 있다", () => {
    const text = kanaText();
    expect(text).toContain("ん");
    expect(text).toContain("ン");
    expect(text).toContain(LESSONS[0].words[0].meaning);
  });
});

describe("가나를 다시 받을지", () => {
  const all = { present: 10, total: 10 };

  it("받은 적이 없으면 받는다", () => {
    expect(kanaNeedsSave(null, "abc", all)).toBe(true);
  });

  it("같은 빌드에서 모두 받아 두었으면 받지 않는다", () => {
    expect(kanaNeedsSave({ savedAt: 1, sha: "abc" }, "abc", all)).toBe(false);
  });

  it("빌드가 바뀌면 다시 받는다", () => {
    expect(kanaNeedsSave({ savedAt: 1, sha: "abc" }, "def", all)).toBe(true);
  });

  it("브라우저가 파일 일부를 지웠으면 다시 받는다", () => {
    expect(
      kanaNeedsSave({ savedAt: 1, sha: "abc" }, "abc", {
        present: 9,
        total: 10,
      }),
    ).toBe(true);
  });
});
