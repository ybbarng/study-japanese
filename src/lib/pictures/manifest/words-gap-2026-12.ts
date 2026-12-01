import type { WordPictureMap } from "../types";

// 화면(자막 카드 낱말 칩·회화에 나온 낱말·단어 단계)에 뜨는데 그림이 없던 낱말을 2026-12에 메운 표.
// 낱말(기본형) → public/pictures/words/<id>.svg. 새로 그린 그림은 `g12-`로 시작하고,
// 뜻이 같은 기존 그림이 있으면 그 id를 다시 쓴다.
// 다른 범위 표에 이미 있는 낱말은 넣지 않는다(index.ts 시험이 본다).

export const WORDS: WordPictureMap = {
  // 사람
  人: "g12-person",
  方: "g12-person",
  子: "child",
  お子さん: "child",
  お嬢さん: "girl",
  課長: "g12-manager",
  部長: "g12-manager",
  バイト: "g12-part-time-job",
  一人っ子: "g12-only-child",
  成人式: "g12-coming-of-age",
  頭: "g12-head",
  // 모습·동작
  一緒に: "g12-together",
  一緒: "g12-together",
  一人で: "g12-alone",
  説明: "g12-explain",
  欲しい: "g12-want",
  出す: "g12-submit",
  迎える: "g12-welcome",
  おごる: "g12-treat",
  ご馳走: "g12-treat",
  作る: "g12-make",
  選ぶ: "g12-choose",
  集める: "g12-collect",
  住む: "g12-live",
  締める: "g12-tie-tighten",
  案内: "n29-tour-guide",
  くれる: "receive",
  くださる: "receive",
  いただく: "receive",
  焼ける: "m46-grill",
  閉まる: "m16-close",
  召し上がる: "m16-eat",
  浴びる: "m16-shower",
  休み: "m16-rest",
  暇な: "m01-free-time",
  びっくり: "n01-surprised",
  // 물건·음식·때
  ソフト: "m46-app",
  韓国料理: "n29-bibimbap",
  日: "n29-calendar",
};
