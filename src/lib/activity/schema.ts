import { z } from "zod";
import { eventBatchSchema } from "@/lib/sync/batch";

// 활동 기록: "언제 무엇을 얼마나 했는지". 상태 문서(가나 상자 등)는 지금 상태만 남기므로,
// 문제 답·화면에 머문 시간·레슨 단계를 한 줄씩 따로 쌓는다. 세션이 export로 받아 읽고 통계 화면이 쓴다.
// 교재 글은 보내지 않는다: item은 id·번호·카드 id 정도(64자), data는 짧은 숫자·낱말만.

export const ACTIVITY_AREAS = ["kana", "ilmuta", "ilmunta", "song"] as const;
export type ActivityArea = (typeof ACTIVITY_AREAS)[number];

export const ACTIVITY_KINDS = [
  /** 화면에 보이는 동안 머문 시간(item = 주소). 숨기거나 다른 화면으로 가면 한 줄 */
  "screen",
  /** 강 화면·가나 레슨 단계에 머문 시간(item = "L12:words", "d03:quiz") */
  "step",
  /** 문제 하나의 답(item = 카드 id·문제 열쇠·기술 열쇠, ok, ms = 앞 답부터 걸린 시간) */
  "answer",
  /** 가나 레슨 시작·끝(data.phase) */
  "lesson",
  /** 게임 한 판(data.score) */
  "game",
  /** 가나 주간 점검(data.total·correct) */
  "check",
  /** 헷갈리는 짝 연습 */
  "pairs",
  /** 가나 써 보기 한 글자(ok = 혼자 틀림 없이) */
  "write",
  /** 일문따 월말 시험 */
  "test",
  /** 강마다 문장 쓰기 저장(data.count) */
  "writing",
  /** 노래 공부(아는 낱말 표시) */
  "song",
  /** 멈췄던 자리에서 이어 틀었다(item = 들은 기록 열쇠, data.sec = 이어 튼 자리) */
  "resume",
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** 한 줄의 최대 머문 시간(3시간). 그보다 길면 화면을 켜 둔 채 자리를 뜬 것이다 */
export const MAX_ACTIVITY_MS = 3 * 60 * 60 * 1000;

const dataValue = z.union([
  z.number().finite(),
  z.boolean(),
  z.string().max(32),
]);

export const activityEventSchema = z.object({
  clientId: z.string().min(8).max(64),
  /** 시작 시각(ms). 머문 시간 줄은 [at, at + ms] 동안 보였다 */
  at: z.number().int().positive(),
  kind: z.enum(ACTIVITY_KINDS),
  area: z.enum(ACTIVITY_AREAS),
  item: z.string().max(64),
  ms: z.number().int().min(0).max(MAX_ACTIVITY_MS).nullable(),
  ok: z.boolean().nullable(),
  data: z
    .record(z.string().max(16), dataValue)
    .refine((d) => Object.keys(d).length <= 8, "data는 8개까지")
    .nullable(),
});
export type ActivityEvent = z.infer<typeof activityEventSchema>;

export const activityBatchSchema = eventBatchSchema(activityEventSchema);
