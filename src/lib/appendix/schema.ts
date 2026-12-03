import { z } from "zod";

/**
 * 일무따 특별 부록 오디오를 받아 적고 세션이 읽는 법·뜻을 붙인 글(content/textbook/ilmuta-appendix.json).
 * 교재 글이라 git 밖에 두고 서버에는 rsync로 올린다. 시각은 오디오 처음부터 센 초다.
 */

/** 표 한 칸에 놓을 자리. 같은 table끼리 한 표가 되고 row·col은 처음 나온 차례로 늘어놓는다 */
export const appendixCellSchema = z.object({
  table: z.string().min(1),
  row: z.string().min(1),
  col: z.string().min(1),
});
export type AppendixCell = z.infer<typeof appendixCellSchema>;

export const appendixLineSchema = z
  .object({
    start: z.number().nonnegative(),
    end: z.number().nonnegative(),
    /** 일본어(머리 줄이면 한국어 머리) */
    ja: z.string().min(1),
    /** 읽는 법(히라가나). 가나만으로 된 글이면 비운다 */
    reading: z.string().optional(),
    /** 한국어 뜻(가나표 줄은 한글 소리) */
    ko: z.string().optional(),
    /** 소리로 읽는 묶음 머리(예: "1. 가리키는 말"). 머리 줄은 ja에 한국어가 들어간다 */
    heading: z.boolean().optional(),
    /** 수를 읽는 줄이면 그 값(읽는 법을 수 읽기 규칙과 대조한다) */
    n: z.number().int().nonnegative().optional(),
    /** n을 어떤 규칙으로 읽는지(기본: 수만 읽기). 시·분·월·날짜는 읽기가 따로 정해져 있다 */
    rule: z.enum(["number", "hour", "minute", "month", "day"]).optional(),
    cell: appendixCellSchema.optional(),
  })
  .refine((l) => l.end >= l.start, { message: "end가 start보다 앞이다" });
export type AppendixLine = z.infer<typeof appendixLineSchema>;

export const appendixItemSchema = z.object({
  /** 오디오 파일 이름에서 확장자를 뺀 것(`A03-1`) */
  id: z.string().regex(/^A\d{2}-\d{1,2}$/),
  /** 교재 자료 폴더 기준 상대 경로(`3. 특별 부록/A03-1.mp3`) */
  file: z.string().min(1),
  durationSec: z.number().nonnegative(),
  /** 이 오디오가 담은 것(세션이 붙인 이름) */
  title: z.string().min(1),
  lines: z.array(appendixLineSchema),
});
export type AppendixItem = z.infer<typeof appendixItemSchema>;

export const appendixSchema = z.object({
  book: z.literal("ilmuta-appendix"),
  items: z.array(appendixItemSchema),
});
export type Appendix = z.infer<typeof appendixSchema>;
