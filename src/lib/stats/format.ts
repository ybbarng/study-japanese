// 통계 화면 글자: 시간·강 이름.

/** `1시간 5분`, `12분`, 1분 안 되면 `1분 미만`, 0이면 `0분` */
export function formatDuration(ms: number): string {
  if (ms <= 0) return "0분";
  const totalMin = Math.round(ms / 60_000);
  if (totalMin === 0) return "1분 미만";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 들은 기록 열쇠 → 화면 이름과 주소. 일무따 `L03` → 3강, 일문따 `L05-02` → 5과 강의 2 */
export function lectureLabel(
  book: "ilmuta" | "ilmunta",
  item: string,
): { label: string; href: string | null } {
  const m = item.match(/^L(\d+)(?:-(\d+))?$/);
  if (!m) return { label: item, href: null };
  const no = Number(m[1]);
  if (book === "ilmuta") return { label: `${no}강`, href: `/ilmuta/${no}` };
  const part = m[2] ? ` 강의 ${Number(m[2])}` : "";
  return { label: `${no}과${part}`, href: `/ilmunta/${no}` };
}

/** 주 열쇠(월요일 `2027-01-04`) → `1/4` */
export function weekLabel(week: string): string {
  const [, mo, d] = week.split("-").map(Number);
  return `${mo}/${d}`;
}
