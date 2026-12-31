// 화면이 소리를 따라 저절로 굴러가는 중인지. 폰 재생기는 위로 굴리면 펼쳐지는데, 저절로 굴러 올라간 것까지
// 사람이 올린 것으로 읽으면 문장이 바뀔 때마다 재생기가 커졌다 작아졌다 한다.

/** 부드러운 스크롤이 끝나기에 넉넉한 시간 */
const AUTO_SCROLL_MS = 1500;

let until = 0;

export function markAutoScroll(now = Date.now()): void {
  until = now + AUTO_SCROLL_MS;
}

/** 사람이 화면에 손을 댔다: 이제부터의 움직임은 사람 것이다 */
export function endAutoScroll(): void {
  until = 0;
}

export function isAutoScrolling(now = Date.now()): boolean {
  return now < until;
}
