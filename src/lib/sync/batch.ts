import { z } from "zod";

/** 한 번에 받는 기록 수(보내는 쪽 outbox의 batch와 같게) */
export const MAX_BATCH = 500;

/**
 * 대기열(outbox)이 보낸 기록 묶음. 형식이 틀린 줄은 빼고 맞는 줄만 받는다.
 * 묶음을 통째로 거절하면 폰이 그 줄을 계속 맨 앞에 두고 다시 보내, 뒤에 쌓인 학습 기록까지 영영 못 들어온다.
 * 맞는 줄이 하나도 없으면 틀린 요청이다
 */
export function eventBatchSchema<T>(event: z.ZodType<T>) {
  return z.object({
    events: z
      .array(z.unknown())
      .max(MAX_BATCH)
      .transform((rows) =>
        rows.flatMap((row) => {
          const parsed = event.safeParse(row);
          return parsed.success ? [parsed.data] : [];
        }),
      )
      .refine((rows) => rows.length > 0, "맞는 기록이 없음"),
  });
}
