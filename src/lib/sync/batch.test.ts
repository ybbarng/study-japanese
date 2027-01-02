import { describe, expect, it } from "vitest";
import { activityBatchSchema } from "@/lib/activity/schema";

const answer = (n: number, at = 1_798_876_174_041 + n) => ({
  clientId: `4021f2fb-003f-429c-aaa7-${String(n).padStart(12, "0")}`,
  at,
  kind: "answer",
  area: "kana",
  item: "hira:u",
  ms: 412,
  ok: true,
  data: null,
});

describe("기록 묶음 받기", () => {
  it("시각이 잘못된 줄이 맨 앞에 끼어도 나머지 기록은 받는다", () => {
    const parsed = activityBatchSchema.parse({
      events: [answer(1, 0), answer(2), answer(3)],
    });
    expect(parsed.events).toEqual([answer(2), answer(3)]);
  });

  it.each([
    { name: "맞는 줄이 하나도 없는 묶음", body: { events: [answer(1, 0)] } },
    { name: "빈 묶음", body: { events: [] } },
    { name: "묶음이 아닌 것", body: null },
  ])("$name은 거절한다", ({ body }) => {
    expect(activityBatchSchema.safeParse(body).success).toBe(false);
  });
});
