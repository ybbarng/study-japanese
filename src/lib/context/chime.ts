// 회화 바퀴나 문제 사이에 나는 두 음짜리 알림 소리. 받아쓰기는 이것을 1초짜리 「아」로 적는다
// (두 책에 300곳 남짓, 길이가 모두 1초 안팎). 말로 읽히지 않게 음표로 바꿔 보인다.

export const CHIME = "♪";

const MAX_SEC = 1.3;

export function isChime(s: { start: number; end: number; text: string }) {
  return (
    /^아(?:\s+아)?[.\s]*$/u.test(s.text.trim()) && s.end - s.start <= MAX_SEC
  );
}
