import path from "node:path";
import { contentDir, readJson } from "@/lib/textbook/load";
import { type Appendix, appendixSchema } from "./schema";

/** 특별 부록 글(`textbook/ilmuta-appendix.json`). 없으면 null, 모양이 틀리면 던진다 */
export function loadIlmutaAppendix(
  dir: string = contentDir(),
): Appendix | null {
  return readJson(
    path.join(dir, "textbook", "ilmuta-appendix.json"),
    appendixSchema,
  );
}
