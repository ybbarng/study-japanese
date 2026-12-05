import { describe, expect, it } from "vitest";
import {
  EMPTY_RESUME,
  type ResumeDoc,
  type ResumeTrack,
  recordPosition,
  resumePoint,
} from "./resume";
import { syncResume } from "./resume-sync";

const T = Date.UTC(2027, 0, 5, 8, 0, 0);
const L03: ResumeTrack = { book: "ilmuta", item: "L03", kind: "lecture" };
const L04: ResumeTrack = { book: "ilmuta", item: "L04", kind: "lecture" };

function at(track: ResumeTrack, sec: number, when: number, doc = EMPTY_RESUME) {
  return recordPosition(doc, track, sec, 600, when);
}

type Stored = { value: unknown; updatedAt: number } | null;

/**
 * /api/state/<key>를 흉내 낸다. 실제 서버(putState)처럼 문서 시각이 더 늦을 때만 바꾸고 지금 문서를 돌려준다.
 * beforePut으로 PUT 직전에 다른 기기가 먼저 보낸 상황을 만든다.
 */
function fakeServer(initial: Stored, beforePut?: (s: { doc: Stored }) => void) {
  const state = { doc: initial, puts: 0 };
  const impl = (async (_url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      state.puts++;
      beforePut?.(state);
      const body = JSON.parse(String(init.body)) as {
        value: unknown;
        updatedAt: number;
      };
      const applied = !state.doc || body.updatedAt > state.doc.updatedAt;
      if (applied) state.doc = body;
      return Response.json({ applied, current: state.doc });
    }
    return Response.json(state.doc);
  }) as typeof fetch;
  return { impl, state };
}

describe("syncResume", () => {
  it("폰에서 멈춘 3강 자리가 서버를 거쳐 PC에서 보인다", async () => {
    const server = fakeServer(null);
    await syncResume(at(L03, 192, T), server.impl, true, () => T);
    const pc = await syncResume(EMPTY_RESUME, server.impl, true, () => T + 1);
    expect(resumePoint(pc, L03)?.sec).toBe(192);
  });

  it("PC에서 들은 4강 자리와 폰에서 들은 3강 자리가 서로를 지우지 않는다", async () => {
    const server = fakeServer(null);
    await syncResume(at(L03, 192, T), server.impl, true, () => T);
    const pc = await syncResume(
      at(L04, 60, T + 5000),
      server.impl,
      true,
      () => T + 5000,
    );
    expect(resumePoint(pc, L03)?.sec).toBe(192);
    expect(resumePoint(pc, L04)?.sec).toBe(60);
    const stored = server.state.doc?.value as ResumeDoc;
    expect(Object.keys(stored.entries).sort()).toEqual([
      "ilmuta:lecture:L03",
      "ilmuta:lecture:L04",
    ]);
  });

  it("보내는 사이 다른 기기가 먼저 보냈으면 다시 합쳐 둘 다 남긴다", async () => {
    const other = { value: at(L04, 60, T + 9000), updatedAt: T + 9000 };
    const server = fakeServer(null, (s) => {
      if (!s.doc) s.doc = other;
    });
    const phone = await syncResume(at(L03, 192, T), server.impl, true, () => T);
    expect(resumePoint(phone, L04)?.sec).toBe(60);
    const stored = server.state.doc?.value as ResumeDoc;
    expect(resumePoint(stored, L03)?.sec).toBe(192);
    expect(server.state.puts).toBe(2);
  });

  it("방문자는 서버에 묻지 않고 자기 브라우저 기록만 쓴다", async () => {
    const server = fakeServer({ value: at(L04, 60, T), updatedAt: T });
    const local = at(L03, 192, T);
    expect(await syncResume(local, server.impl, false, () => T)).toBe(local);
    expect(server.state.puts).toBe(0);
  });

  it("오프라인이면 이 기기 기록을 그대로 쓴다", async () => {
    const offline = (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch;
    const local = at(L03, 192, T);
    expect(await syncResume(local, offline, true, () => T)).toBe(local);
  });
});
