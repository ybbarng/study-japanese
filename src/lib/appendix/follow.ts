// 부록 화면의 "지금 줄" 고르기. 화면을 모르는 순수 함수다.

export interface TimedLine {
  start: number;
  end: number;
}

/**
 * 재생 위치에 맞는 줄 번호. 줄 사이 말 없는 틈에서는 방금 끝난 줄을 그대로 둔다
 * (다음 줄이 나오기 전에 화면이 비거나 깜빡이지 않게). 첫 줄 앞이면 -1.
 * 줄은 시작 시각 차례로 놓여 있다고 본다. 줄을 눌러 시작보다 조금 앞(`seekPoint`)으로 옮겼을 때
 * 앞 줄로 잠깐 돌아가 보이지 않게, 시작 `leadSec` 전부터 그 줄로 본다.
 */
export function lineAt(
  lines: readonly TimedLine[],
  pos: number,
  leadSec = 0.25,
): number {
  let at = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].start > pos + leadSec) break;
    at = i;
  }
  return at;
}

/** 줄을 눌렀을 때 옮겨 갈 자리: 시작보다 조금 앞(첫 소리가 잘리지 않게), 0 아래로는 가지 않는다 */
export function seekPoint(line: TimedLine, leadSec = 0.15): number {
  return Math.max(0, line.start - leadSec);
}
