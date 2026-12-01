import { emojiOf, lookupForms } from "@/lib/context/emoji";
import { wordPictureId } from "./index";
import { NO_DRAW_WORDS } from "./no-draw-words";

// 그리지 않는 낱말: 그림 규칙(docs/pictures.md "무엇을 그리나")상 그림을 두지 않기로 정한 낱말과 그 까닭(갈래).
// 그림 비율을 셀 때 이 낱말은 분모에서 뺀다(context:report "그릴 대상 중 그림", verify:app pictures).

/** 그리지 않는 까닭 */
export type NoDrawKind =
  /** 조사·조동사·접속사·부사·의문사·대명사·접사 같은 문법어 */
  | "grammar"
  /** 그림으로 뜻이 바로 떠오르지 않는 추상어 */
  | "abstract"
  /** 인사말·맞장구·감탄 */
  | "greeting"
  /** 사람 이름·지명 */
  | "name"
  /** 나라·언어·국적(국기로 그 나라를 잘못 드러낼 수 있다) */
  | "country"
  /** 뜻이 둘 이상인데 한 그림에 담을 수 없다 */
  | "ambiguous"
  /** 날짜·요일·해(달력 숫자로만 갈려 그림이 뜻을 가르지 못한다) */
  | "date"
  /** 관계가 그림으로 보이지 않는 가족말 */
  | "family";

export const NO_DRAW_KIND_LABEL: Readonly<Record<NoDrawKind, string>> = {
  grammar: "문법어·부사·의문사·대명사·접사",
  abstract: "추상어",
  greeting: "인사말·맞장구·감탄",
  name: "사람 이름·지명",
  country: "나라·언어·국적",
  ambiguous: "뜻이 여럿",
  date: "날짜·요일·해",
  family: "관계가 안 보이는 가족말",
};

export { NO_DRAW_WORDS };

/** 그리지 않는 낱말이면 그 갈래. 키 찾기는 그림 표와 같다(`勉強する`→`勉強`) */
export function noDrawKind(ja: string): NoDrawKind | undefined {
  for (const form of lookupForms(ja))
    if (Object.hasOwn(NO_DRAW_WORDS, form)) return NO_DRAW_WORDS[form];
  return undefined;
}

/**
 * 화면 낱말 하나의 그림 상태: 그린 그림(picture), 그림 문자(emoji), 그리지 않는 낱말(noDraw),
 * 그릴 대상인데 아직 없음(missing). 화면이 이미 고른 표시(`mark`)가 있으면 그것을 먼저 본다
 */
export type PictureStatus = "picture" | "emoji" | "noDraw" | "missing";

export function pictureStatus(
  ja: string,
  mark?: { picture?: string; emoji?: string },
): PictureStatus {
  if (mark?.picture || wordPictureId(ja)) return "picture";
  if (mark?.emoji || emojiOf(ja)) return "emoji";
  return noDrawKind(ja) ? "noDraw" : "missing";
}

/** 그림도 그림 문자도 없고 그리지 않는 표에도 없는 낱말(차례 유지, 겹친 낱말은 한 번) */
export function missingPictures(words: Iterable<string>): string[] {
  return [...new Set(words)].filter((w) => pictureStatus(w) === "missing");
}

export interface DrawCoverage {
  /** 센 낱말 전체 */
  total: number;
  /** 그리지 않는 낱말을 뺀 그릴 대상 */
  targets: number;
  /** 그릴 대상 중 그림이나 그림 문자가 붙은 수 */
  covered: number;
  noDraw: number;
  missing: number;
  /** covered / targets(0~1). 그릴 대상이 없으면 1 */
  rate: number;
}

/** 그림 상태 목록을 그릴 대상 기준으로 센다 */
export function drawCoverage(statuses: PictureStatus[]): DrawCoverage {
  const count = (s: PictureStatus) => statuses.filter((x) => x === s).length;
  const noDraw = count("noDraw");
  const missing = count("missing");
  const targets = statuses.length - noDraw;
  const covered = targets - missing;
  return {
    total: statuses.length,
    targets,
    covered,
    noDraw,
    missing,
    rate: targets === 0 ? 1 : covered / targets,
  };
}
