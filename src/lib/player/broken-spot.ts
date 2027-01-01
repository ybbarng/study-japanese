/** MediaError.MEDIA_ERR_DECODE. 받기는 했는데 소리로 풀지 못했다 */
const DECODE_ERROR = 3;

/** mp3 프레임 하나(0.026초)를 넉넉히 넘기되 말이 잘리지 않을 만큼 */
const STEP_SEC = 0.1;

/**
 * 오류가 난 소리를 다시 받을 때 이어 들을 자리.
 * 통신이 끊긴 것이면 듣던 자리다. 크롬은 멀쩡한 mp3도 어떤 프레임으로 바로 옮기면 머리를 잘못 읽어
 * 해독 오류로 멈추는데, 같은 자리로 다시 옮기면 또 실패하므로 가려던 자리에서 조금 비켜 연다.
 */
export function recoverAt(
  audio: { error: { code: number } | null; currentTime: number },
  lastPos: number,
): number {
  if (audio.error?.code !== DECODE_ERROR) return lastPos;
  return (audio.currentTime || lastPos) + STEP_SEC;
}
