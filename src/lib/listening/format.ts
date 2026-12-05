import { kstDate } from "@/lib/today/kst";
import type { ListenHistory, ListenSession } from "./history";

// 재생 기록 칸의 글. 시각은 한국 시각으로(서버가 UTC로 돌아도 같은 글).

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** `11/2 (월) 09:05` */
export function sessionWhen(ms: number): string {
  const d = kstDate(ms);
  const t = new Date(ms + KST_OFFSET_MS);
  const hh = String(t.getUTCHours()).padStart(2, "0");
  const mm = String(t.getUTCMinutes()).padStart(2, "0");
  return `${d.month}/${d.day} (${WEEKDAY[d.weekday]}) ${hh}:${mm}`;
}

/** 들은 시간: 1분 안쪽은 초, 1시간 안쪽은 분, 넘으면 시간과 분 */
export function listenedText(sec: number): string {
  if (sec < 60) return `${Math.round(sec)}초`;
  const min = Math.round(sec / 60);
  if (min < 60) return `${min}분`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 주 숫자: 끝까지 들은 횟수 */
export function historyHeadline(h: ListenHistory): string {
  if (h.full > 0) return `${h.full}번 들음`;
  if (h.sessions > 0) return "아직 끝까지 듣지 않음";
  return "아직 안 들음";
}

/** 보조 줄: 누적 시간과 길이로 환산한 회분 */
export function historyTotals(h: ListenHistory): string | null {
  if (h.listenedSec <= 0) return null;
  const total = `누적 ${listenedText(h.listenedSec)}`;
  return h.equivalent === null
    ? total
    : `${total} · 길이로 ${h.equivalent.toFixed(1)}회분`;
}

/** 회차 한 줄의 오른쪽 글: 끝까지 여부(반복이면 n번) */
export function sessionResult(s: ListenSession): string {
  if (s.full === 0) return "중간까지";
  return s.full === 1 ? "끝까지" : `끝까지 ${s.full}번`;
}
