import { shortDate } from "@/lib/today/pace-text";

// 버즈챌린지 화면 글: 끝낸 때(한국 시각)와 주소.

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** `1/2 (토) 07:05` (한국 시각) */
export function doneAtLabel(ms: number): string {
  const d = new Date(ms + KST_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${shortDate(ms)} ${hh}:${mm}`;
}

/**
 * 버즈챌린지 화면 주소. 달 고르기(`m`)를 주소에 남기고, 날짜를 넣어 보는 중이면(`now`) 그것도 이어 붙인다
 */
export function buzzHref(
  quarter: string,
  opts: { month?: number; now?: string },
): string {
  const params = new URLSearchParams();
  if (opts.month !== undefined) params.set("m", String(opts.month));
  if (opts.now) params.set("now", opts.now);
  const qs = params.toString();
  return `/buzz/${quarter}${qs ? `?${qs}` : ""}`;
}
