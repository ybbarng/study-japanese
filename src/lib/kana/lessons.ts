import { type CourseDay, type CourseUnit, lectureOfDay, unit } from "./course";
import { type CardId, cardId, type Script } from "./data";
import type { Mark } from "./text";

/**
 * 가나 과정: 1월 1일부터 하루 하나, 25일. 일무따 1월분(0~18강)과 같은 달에 나란히 간다.
 *
 * 짜임을 고른 까닭(scripts/kana/course-compare.ts로 견줌, 2026-12-04):
 * - 일무따 0~18강 단어는 거의 모두 히라가나다. 히라가나를 먼저 끝내야 그날 강의 낱말을 읽는다.
 * - 행을 지키며 일찍 많이 나오는 행을 앞당긴 짜임은 평균이 오히려 낮았다(70% 대 72%).
 *   한 행만으로 읽히는 낱말이 드물어서, 앞당겨도 그날 읽는 낱말이 늘지 않는다.
 *   그래서 오십음도 차례 그대로(표로 기억·연상 힌트·써 보기가 행 단위로 짜여 있다).
 * - 가타카나는 소리를 이미 알고 1월 강의에 거의 안 나와 두 행씩 빠르게 간다.
 * - 7일마다 새 글자 없는 점검일(시간 재는 전체 점검, 틀린 글자 되돌리기).
 * 하루 새 글자는 기본 글자 다섯 자 안팎(탁음·요음은 아는 글자에 점·작은 글자를 붙인 것이라 가볍다).
 *
 * 하루 레슨의 짜임: ① 새 글자 소개(소리·연상 힌트)·알아보기·써 보기 ② 지금까지 배운 글자 섞어 복습
 * ③ 게임 한 판(배운 글자만) ④ 입력(낱말 몇 개를 로마자로 쳐 보기, typing.ts) ⑤ 그날 강의 낱말 중 배운 글자로 읽히는 것 읽기.
 * 레슨 목록의 차례가 곧 날짜 차례다(기대 일정이 "1월 1일부터 하루 하나"로 읽는다).
 */

export interface Word {
  kana: string;
  meaning: string;
}

export interface Note {
  title: string;
  body: string;
  /** 보기 낱말(가나) */
  example?: string;
}

export interface Lesson {
  /** `d01`~`d25`. 숫자가 과정의 날 */
  id: string;
  /** new: 새 글자 날, check: 새 글자 없는 점검일 */
  kind: "new" | "check";
  title: string;
  /** 지도에 짧게 보일 글자들 */
  glyphs: string;
  script: Script;
  /** 이날 배우는 단위(course.ts) */
  units: string[];
  /** 이 레슨에서 새로 배우는 소리 id */
  sounds: string[];
  /** 이 레슨에서 새로 배우는 표시(촉음·장음) */
  marks?: Mark[];
  notes?: Note[];
  /** 지금까지 배운 글자만으로 된 낱말(세션이 고른 낱말. 교재 낱말은 화면이 서버에서 받아 더한다) */
  words: Word[];
  /** 이날 듣는 일무따 강(1월을 0~18강으로 고르게 나눈 것) */
  lecture: number;
  /** 과정의 마지막 날(최종 점검과 첫 읽기) */
  final?: boolean;
}

const w = (kana: string, meaning: string): Word => ({ kana, meaning });

type DayDef = Omit<Lesson, "id" | "sounds" | "marks" | "lecture" | "kind"> & {
  kind?: Lesson["kind"];
};

const check = (title: string, script: Script, final = false): DayDef => ({
  kind: "check",
  title,
  glyphs: final ? "仕上げ" : "点検",
  script,
  units: [],
  words: [],
  final: final || undefined,
});

const DAYS: DayDef[] = [
  // ── 1주: 히라가나 기본 ──
  {
    title: "あ행",
    glyphs: "あいうえお",
    script: "hira",
    units: ["h-a"],
    notes: [
      {
        title: "가나는 한 글자가 한 박",
        body: "히라가나는 글자 하나가 소리 한 박이에요. 오늘은 모음 다섯(あいうえお)만 익혀요. 내일부터 그 앞에 자음을 하나씩 붙여 나가요.",
        example: "あい",
      },
    ],
    words: [
      w("あい", "사랑"),
      w("いえ", "집"),
      w("うえ", "위"),
      w("あおい", "파랗다"),
      w("いいえ", "아니요"),
      w("おい", "조카"),
    ],
  },
  {
    title: "か행",
    glyphs: "かきくけこ",
    script: "hira",
    units: ["h-k"],
    words: [
      w("かお", "얼굴"),
      w("あか", "빨강"),
      w("いけ", "연못"),
      w("えき", "역"),
      w("きく", "듣다"),
      w("こえ", "목소리"),
      w("おおきい", "크다"),
      w("あき", "가을"),
      w("ここ", "여기"),
    ],
  },
  {
    title: "さ행",
    glyphs: "さしすせそ",
    script: "hira",
    units: ["h-s"],
    notes: [
      {
        title: "し는 '시'",
        body: "さ행은 사·시·스·세·소예요. し는 로마자로 shi로 적어요.",
        example: "すし",
      },
    ],
    words: [
      w("あさ", "아침"),
      w("いす", "의자"),
      w("かさ", "우산"),
      w("すし", "초밥"),
      w("すき", "좋아함"),
      w("あし", "다리"),
      w("うそ", "거짓말"),
      w("おかし", "과자"),
      w("そこ", "거기"),
    ],
  },
  {
    title: "た행",
    glyphs: "たちつてと",
    script: "hira",
    units: ["h-t"],
    notes: [
      {
        title: "ち는 '치', つ는 '쓰'",
        body: "た행은 타·치·쓰·테·토예요. ち·つ만 소리가 바뀌어요. 로마자도 chi·tsu로 적어요.",
        example: "ちかてつ",
      },
    ],
    words: [
      w("した", "아래"),
      w("あした", "내일"),
      w("ちかい", "가깝다"),
      w("つくえ", "책상"),
      w("そと", "밖"),
      w("うた", "노래"),
      w("くつ", "신발"),
      w("たかい", "높다, 비싸다"),
      w("ちかてつ", "지하철"),
      w("おいしい", "맛있다"),
    ],
  },
  {
    title: "な행",
    glyphs: "なにぬねの",
    script: "hira",
    units: ["h-n"],
    words: [
      w("なつ", "여름"),
      w("ねこ", "고양이"),
      w("いぬ", "개"),
      w("さかな", "생선"),
      w("なに", "무엇"),
      w("にく", "고기"),
      w("おかね", "돈"),
      w("あなた", "당신"),
    ],
  },
  {
    title: "は행",
    glyphs: "はひふへほ",
    script: "hira",
    units: ["h-h"],
    notes: [
      {
        title: "ふ는 '후'",
        body: "ふ는 입술을 살짝 모아 바람을 내는 '후'예요. 로마자는 fu로 적어요.",
        example: "ふね",
      },
    ],
    words: [
      w("はな", "꽃, 코"),
      w("ひと", "사람"),
      w("ふね", "배(타는 것)"),
      w("ほし", "별"),
      w("ひとつ", "하나"),
      w("ふたつ", "둘"),
      w("はこ", "상자"),
      w("へそ", "배꼽"),
    ],
  },
  check("1주 점검 · あ~は행", "hira"),
  // ── 2주: 히라가나 나머지 ──
  {
    title: "ま행",
    glyphs: "まみむめも",
    script: "hira",
    units: ["h-m"],
    words: [
      w("みみ", "귀"),
      w("め", "눈(보는 것)"),
      w("むし", "벌레"),
      w("もも", "복숭아"),
      w("うみ", "바다"),
      w("あめ", "비"),
      w("くも", "구름"),
      w("みせ", "가게"),
      w("さむい", "춥다"),
      w("なまえ", "이름"),
      w("あたま", "머리"),
    ],
  },
  {
    title: "や행 · ら행",
    glyphs: "やゆよ らりるれろ",
    script: "hira",
    units: ["h-y", "h-r"],
    notes: [
      {
        title: "や행은 셋뿐",
        body: "や행은 や·ゆ·よ 세 글자만 있어요. ら행은 한국어 'ㄹ'과 'ㄷ' 사이 소리예요.",
        example: "さくら",
      },
    ],
    words: [
      w("やま", "산"),
      w("ゆき", "눈(내리는 것)"),
      w("ゆめ", "꿈"),
      w("へや", "방"),
      w("よむ", "읽다"),
      w("さくら", "벚꽃"),
      w("よる", "밤"),
      w("くるま", "자동차"),
      w("はる", "봄"),
      w("いろ", "색"),
      w("くすり", "약"),
      w("ふゆ", "겨울"),
    ],
  },
  {
    title: "わ행 · ん",
    glyphs: "わをん",
    script: "hira",
    units: ["h-w"],
    notes: [
      {
        title: "を는 조사로만",
        body: "を는 '~을/를'을 뜻하는 조사로만 쓰고, 소리는 お와 같은 '오'예요. 입력기에서는 wo로 쳐요.",
        example: "ほんをよむ",
      },
      {
        title: "ん은 받침",
        body: "ん은 홀로 한 박을 차지하는 받침 소리예요. 뒤 소리에 따라 ㄴ·ㅁ·ㅇ처럼 들려요.",
        example: "にほん",
      },
    ],
    words: [
      w("わたし", "나, 저"),
      w("ほん", "책"),
      w("にほん", "일본"),
      w("みかん", "귤"),
      w("せんせい", "선생님"),
      w("てんき", "날씨"),
      w("ほんをよむ", "책을 읽다"),
      w("かわ", "강"),
    ],
  },
  {
    title: "탁음 が행 · ざ행",
    glyphs: "がぎぐげご ざじずぜぞ",
    script: "hira",
    units: ["h-g", "h-z"],
    notes: [
      {
        title: "점 두 개(゛)는 탁한 소리",
        body: "か에 점 두 개를 찍으면 が(가), さ에 찍으면 ざ(자)가 돼요. 새 글자가 아니라 이미 아는 글자에 점만 더한 거예요.",
        example: "かぎ",
      },
    ],
    words: [
      w("かぎ", "열쇠"),
      w("めがね", "안경"),
      w("ごはん", "밥"),
      w("かぜ", "바람, 감기"),
      w("みず", "물"),
      w("ちず", "지도"),
      w("かぞく", "가족"),
      w("げんき", "기운, 건강"),
      w("じかん", "시간"),
      w("かんじ", "한자"),
      w("ぎんこう", "은행"),
    ],
  },
  {
    title: "탁음 だ·ば행 · 반탁음 ぱ행",
    glyphs: "だぢづでど ばびぶべぼ ぱぴぷぺぽ",
    script: "hira",
    units: ["h-d", "h-b", "h-p"],
    notes: [
      {
        title: "동그라미(゜)는 ㅍ 소리",
        body: "は행에 점 두 개를 찍으면 ば(바), 작은 동그라미를 달면 ぱ(파)가 돼요.",
        example: "さんぽ",
      },
      {
        title: "ぢ·づ는 드물어요",
        body: "ぢ·づ는 じ·ず와 소리가 같아 몇몇 낱말에만 나와요. 보면 알아보는 정도면 돼요.",
        example: "はなぢ",
      },
    ],
    words: [
      w("でんわ", "전화"),
      w("まど", "창문"),
      w("からだ", "몸"),
      w("ことば", "말, 낱말"),
      w("えんぴつ", "연필"),
      w("さんぽ", "산책"),
      w("ぶた", "돼지"),
      w("かばん", "가방"),
      w("どこ", "어디"),
      w("てんぷら", "튀김"),
      w("はなぢ", "코피"),
    ],
  },
  {
    title: "요음 きゃ·しゅ·ちょ",
    glyphs: "きゃ しゅ ちょ にゃ ひゅ みょ りゃ",
    script: "hira",
    units: ["h-yoon"],
    notes: [
      {
        title: "작은 ゃゅょ는 한 박으로",
        body: "き 뒤에 작게 쓴 ゃ를 붙이면 '키야'가 아니라 한 박의 '캬'가 돼요. 새 모양이 아니라 아는 글자 둘을 붙이는 규칙이에요. 글자 크기를 잘 보세요.",
        example: "おちゃ",
      },
    ],
    words: [
      w("きょう", "오늘"),
      w("しゃしん", "사진"),
      w("おちゃ", "차(마시는 것)"),
      w("いしゃ", "의사"),
      w("ひゃく", "백(100)"),
      w("りょこう", "여행"),
      w("しゅくだい", "숙제"),
      w("かいしゃ", "회사"),
      w("りょうり", "요리"),
      w("しゅみ", "취미"),
    ],
  },
  check("2주 점검 · 히라가나 거의 전부", "hira"),
  {
    title: "탁음 요음 · 촉음 っ · 장음",
    glyphs: "ぎゃ じゅ びょ ぴゃ っ",
    script: "hira",
    units: ["h-yoonv", "h-sokuon"],
    notes: [
      {
        title: "작은 っ는 한 박 쉬기",
        body: "작게 쓴 っ는 소리 없이 한 박을 멈춰요. 다음 자음을 미리 물고 있는 느낌이라, きって는 '킷테'에 가까워요.",
        example: "きって",
      },
      {
        title: "장음: 모음을 겹쳐 길게",
        body: "おかあさん처럼 같은 모음이 이어지면 한 박 더 길게 끌어요. えい·おう는 보통 '에-'·'오-'로 길게 읽어요.",
        example: "おかあさん",
      },
    ],
    words: [
      w("じゅぎょう", "수업"),
      w("ぎゅうにゅう", "우유"),
      w("びょういん", "병원"),
      w("きって", "우표"),
      w("がっこう", "학교"),
      w("ざっし", "잡지"),
      w("ちょっと", "조금"),
      w("きっぷ", "표(승차권)"),
      w("いっしょ", "함께"),
      w("おかあさん", "어머니"),
      w("おとうさん", "아버지"),
      w("はっぴゃく", "팔백(800)"),
    ],
  },
  // ── 3주: 가타카나(소리는 이미 안다, 두 행씩) ──
  {
    title: "ア행 · カ행 · ー",
    glyphs: "アイウエオ カキクケコ ー",
    script: "kata",
    units: ["k-a", "k-k", "k-chouon"],
    notes: [
      {
        title: "가타카나는 외래어 글자",
        body: "소리는 히라가나와 똑같고 모양만 달라요. 주로 외래어·의성어에 쓰고, 각진 획이 많아요.",
        example: "ココア",
      },
      {
        title: "ー는 길게",
        body: "가타카나에서는 긴 소리를 ー로 적어요. ケーキ는 '케-키'예요.",
        example: "ケーキ",
      },
    ],
    words: [
      w("ココア", "코코아"),
      w("カカオ", "카카오"),
      w("キウイ", "키위"),
      w("ケーキ", "케이크"),
      w("エコ", "에코, 친환경"),
    ],
  },
  {
    title: "サ행 · タ행",
    glyphs: "サシスセソ タチツテト",
    script: "kata",
    units: ["k-s", "k-t"],
    notes: [
      {
        title: "シ와 ツ",
        body: "シ는 점이 왼쪽에 세로로 놓이고 마지막 획을 아래에서 위로 쓸어 올려요. ツ는 점이 위에 나란히 놓이고 마지막 획을 위에서 아래로 내려요.",
        example: "スーツ",
      },
    ],
    words: [
      w("タクシー", "택시"),
      w("テスト", "시험"),
      w("スキー", "스키"),
      w("ソース", "소스"),
      w("セーター", "스웨터"),
      w("トースト", "토스트"),
      w("テキスト", "교재"),
      w("スーツ", "정장"),
    ],
  },
  {
    title: "ナ행 · ハ행",
    glyphs: "ナニヌネノ ハヒフヘホ",
    script: "kata",
    units: ["k-n", "k-h"],
    words: [
      w("ナイフ", "칼(나이프)"),
      w("ノート", "공책"),
      w("コーヒー", "커피"),
      w("ネクタイ", "넥타이"),
      w("テニス", "테니스"),
      w("ハート", "하트"),
      w("ヒーター", "히터"),
      w("スニーカー", "운동화"),
    ],
  },
  {
    title: "マ행 · ヤ행",
    glyphs: "マミムメモ ヤユヨ",
    script: "kata",
    units: ["k-m", "k-y"],
    words: [
      w("メモ", "메모"),
      w("ハム", "햄"),
      w("トマト", "토마토"),
      w("マスク", "마스크"),
      w("ユーモア", "유머"),
      w("ヨーヨー", "요요"),
      w("ミス", "실수"),
      w("ホーム", "승강장, 홈"),
    ],
  },
  {
    title: "ラ행 · ワ행 · ン",
    glyphs: "ラリルレロ ワヲン",
    script: "kata",
    units: ["k-r", "k-w"],
    notes: [
      {
        title: "ソ와 ン",
        body: "ソ는 마지막 획을 위에서 아래로, ン은 아래에서 위로 써요. 점의 기울기도 ソ는 세로, ン은 가로에 가까워요.",
        example: "ワイン",
      },
    ],
    words: [
      w("ラーメン", "라멘"),
      w("レモン", "레몬"),
      w("ホテル", "호텔"),
      w("カメラ", "카메라"),
      w("ワイン", "와인"),
      w("メロン", "멜론"),
      w("トイレ", "화장실"),
      w("レストラン", "식당"),
      w("ライオン", "사자"),
    ],
  },
  check("3주 점검 · 히라가나 전부와 가타카나 기본", "kata"),
  // ── 4주: 가타카나 나머지와 마무리 ──
  {
    title: "가타카나 탁음 · 반탁음",
    glyphs: "ガ ザ ダ バ パ",
    script: "kata",
    units: ["k-g", "k-z", "k-d", "k-b", "k-p"],
    notes: [
      {
        title: "히라가나와 같은 점·동그라미",
        body: "カ에 점 두 개면 ガ, ハ에 작은 동그라미면 パ예요. 히라가나에서 익힌 규칙 그대로라 새로 외울 모양이 없어요.",
        example: "テレビ",
      },
    ],
    words: [
      w("ゲーム", "게임"),
      w("チーズ", "치즈"),
      w("サイズ", "크기"),
      w("ギター", "기타"),
      w("ラジオ", "라디오"),
      w("テレビ", "텔레비전"),
      w("パン", "빵"),
      w("バス", "버스"),
      w("ドア", "문"),
      w("デパート", "백화점"),
      w("ピアノ", "피아노"),
      w("バナナ", "바나나"),
    ],
  },
  {
    title: "가타카나 요음 · 촉음 ッ",
    glyphs: "キャ シュ チョ ジュ ピュ ッ",
    script: "kata",
    units: ["k-yoon", "k-yoonv", "k-sokuon"],
    notes: [
      {
        title: "히라가나와 같은 규칙",
        body: "작은 ャュョ로 요음을, 작은 ッ로 한 박 쉬기를 적어요. 히라가나에서 익힌 규칙 그대로예요.",
        example: "ジュース",
      },
    ],
    words: [
      w("シャツ", "셔츠"),
      w("ジュース", "주스"),
      w("メニュー", "메뉴"),
      w("ニュース", "뉴스"),
      w("キャベツ", "양배추"),
      w("チョコレート", "초콜릿"),
      w("ベッド", "침대"),
      w("サッカー", "축구"),
      w("カップ", "컵"),
      w("ショッピング", "쇼핑"),
    ],
  },
  {
    title: "외래어 소리 ファ·ティ",
    glyphs: "ファ フィ フェ フォ ティ ディ ウィ ウェ シェ ジェ チェ",
    script: "kata",
    units: ["k-ext"],
    notes: [
      {
        title: "작은 ァィゥェォ",
        body: "일본어에 원래 없는 외래어 소리는 작은 ァィゥェォ를 붙여 적어요. フ에 작은 ァ를 붙이면 ファ(fa)예요.",
        example: "カフェ",
      },
    ],
    words: [
      w("フォーク", "포크"),
      w("カフェ", "카페"),
      w("パーティー", "파티"),
      w("ソファ", "소파"),
      w("フィルム", "필름"),
      w("ウェブ", "웹"),
      w("シェフ", "요리사(셰프)"),
      w("チェック", "확인(체크)"),
      w("メロディー", "멜로디"),
      w("ファン", "팬"),
    ],
  },
  check("최종 점검과 첫 읽기", "kata", true),
];

function unitsOfDay(d: DayDef): CourseUnit[] {
  return d.units.map(unit);
}

export const LESSONS: Lesson[] = DAYS.map((d, i) => {
  const units = unitsOfDay(d);
  const marks = units.flatMap((u) => u.marks ?? []);
  const lesson: Lesson = {
    ...d,
    id: `d${String(i + 1).padStart(2, "0")}`,
    kind: d.kind ?? "new",
    sounds: units.flatMap((u) => u.sounds),
    lecture: lectureOfDay(i + 1),
  };
  if (marks.length) lesson.marks = marks;
  return lesson;
});

export const LESSON_BY_ID: ReadonlyMap<string, Lesson> = new Map(
  LESSONS.map((l) => [l.id, l]),
);

/** 비교 스크립트가 쓰는 꼴: 날마다 단위 또는 점검 */
export function courseDays(): CourseDay[] {
  return LESSONS.map((l) =>
    l.kind === "check"
      ? { kind: "check" as const }
      : { kind: "new" as const, units: l.units.map(unit) },
  );
}

/** 단위 차례(점검일 빼고) */
export const COURSE_ORDER: string[] = LESSONS.flatMap((l) => l.units);

/** 레슨에서 새로 생기는 카드 */
export function lessonCards(lesson: Lesson): CardId[] {
  return lesson.sounds.map((s) => cardId(lesson.script, s));
}

/** 이 레슨까지(포함) 배운 카드와 표시. 히라가나·가타카나 표시는 따로 센다. */
export function learnedThrough(lessonId: string): {
  cards: Set<CardId>;
  marks: Record<Script, Set<Mark>>;
} {
  const cards = new Set<CardId>();
  const marks: Record<Script, Set<Mark>> = { hira: new Set(), kata: new Set() };
  for (const lesson of LESSONS) {
    for (const c of lessonCards(lesson)) cards.add(c);
    for (const m of lesson.marks ?? []) marks[lesson.script].add(m);
    if (lesson.id === lessonId) return { cards, marks };
  }
  throw new Error(`없는 레슨: ${lessonId}`);
}

/** 끝낸 레슨 목록을 보고 다음에 할 레슨. 다 끝냈으면 null. */
export function nextLesson(completed: ReadonlySet<string>): Lesson | null {
  return LESSONS.find((l) => !completed.has(l.id)) ?? null;
}
