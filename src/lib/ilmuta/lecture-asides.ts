// 강의 중 강사가 "책 몇 쪽을 보라"고 가리키는 곳. 종이책 없이도 그 내용으로 바로 가는 길을 둔다.
// 시각은 강의 오디오 처음부터 센 초다(강사가 가리키는 말이 나오는 즈음부터 그 뒤 연습이 끝날 때까지).

export interface LectureAside {
  lesson: number;
  /** 이 구간에 재생 위치가 있으면 지금 하는 말 칸에 길을 띄운다 */
  from: number;
  to: number;
  /** 강사가 책을 가리키는 말이 나오는 시각(강 화면 안내에 "강의 6:49쯤"으로 보인다) */
  at: number;
  href: string;
  /** 단추 글 */
  label: string;
  /** 강사가 무엇을 가리키는지 한 줄 */
  note: string;
}

export const LECTURE_ASIDES: readonly LectureAside[] = [
  {
    lesson: 45,
    from: 400,
    to: 455,
    at: 409,
    // 강사가 "보고 다시 돌아오라"고 한 뒤 값 대답 연습이 시작되는 자리(약 416초)로 돌아올 수 있게
    href: "/ilmuta/appendix/a03-4?from=45&t=416",
    label: "부록 숫자 읽기 보기",
    note: "강사가 부록의 숫자 읽기를 보고 오라고 합니다",
  },
  {
    lesson: 51,
    from: 320,
    to: 420,
    at: 340,
    href: "/ilmuta/51#give-receive",
    label: "あげる·くれる 정리 보기",
    note: "강사가 あげる·くれる 차이를 정리해 둔 곳을 보라고 합니다",
  },
  {
    lesson: 52,
    from: 218,
    to: 300,
    at: 238,
    href: "/ilmuta/52#give-receive",
    label: "あげる·くれる 정리 보기",
    note: "3인칭끼리 주고받을 때는 누가 나에게 더 가까운지로 정한다는 설명입니다",
  },
];

/** 일무따 강의 항목 이름(`L45`)에서 강 번호. 강의가 아니면 null */
function lectureNo(item: string): number | null {
  const m = /^L(\d{2})$/.exec(item);
  return m ? Number(m[1]) : null;
}

/** 이 강의의 이 재생 위치에서 띄울 길 */
export function asidesAt(
  book: string,
  item: string,
  pos: number | null,
): LectureAside[] {
  if (book !== "ilmuta" || pos === null) return [];
  const no = lectureNo(item);
  return LECTURE_ASIDES.filter(
    (a) => a.lesson === no && pos >= a.from && pos <= a.to,
  );
}

/** 이 강에 있는 길 전부(강 화면에 늘 보이는 안내) */
export function asidesOf(lesson: number): LectureAside[] {
  return LECTURE_ASIDES.filter((a) => a.lesson === lesson);
}

/** 51·52강처럼 あげる·くれる 정리를 그 강 화면에 두는지 */
export function hasGiveReceiveNote(lesson: number): boolean {
  return lesson === 51 || lesson === 52;
}
