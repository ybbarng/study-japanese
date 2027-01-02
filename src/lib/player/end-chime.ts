import { wavFile } from "./wav";

// 강의 마지막 오디오가 끝났을 때 한 번 울리는 알림음. 원본에는 마무리 말이 없어, 화면을 보지 않고
// 걸으며 들으면 끝난 것인지 끊긴 것인지 모른다. 교재의 "따라 말하세요" 신호음과 헷갈리지 않게 세 음이 올라간다.

const RATE = 22_050;
/** 도·미·솔. 마지막 음은 길게 남는다 */
const NOTES = [
  { hz: 523.25, at: 0, sec: 0.5 },
  { hz: 659.25, at: 0.2, sec: 0.5 },
  { hz: 783.99, at: 0.4, sec: 1.2 },
];
/** 말소리보다 튀지 않을 크기(최대 1) */
const VOLUME = 0.22;
/** 음이 시작할 때 딱 소리가 나지 않게 키우는 시간 */
const ATTACK_SEC = 0.01;

export const CHIME_SEC = Math.max(...NOTES.map((n) => n.at + n.sec));

export function endChimeWav(): Uint8Array<ArrayBuffer> {
  const samples = Math.round(CHIME_SEC * RATE);
  const buf = wavFile(samples, RATE, 16);
  const view = new DataView(buf.buffer);
  for (let i = 0; i < samples; i++) {
    const t = i / RATE;
    let v = 0;
    for (const n of NOTES) {
      const into = t - n.at;
      if (into < 0 || into >= n.sec) continue;
      const fade = Math.min(1, into / ATTACK_SEC) * (1 - into / n.sec) ** 2;
      v += Math.sin(2 * Math.PI * n.hz * into) * fade;
    }
    view.setInt16(44 + i * 2, Math.round(v * VOLUME * 32_767), true);
  }
  return buf;
}

/**
 * 알림음을 튼다. 재생기의 <audio>와 따로 틀어 이어 들을 자리·재생 위치를 건드리지 않는다.
 * 브라우저가 거절하면 소리 없이 넘어간다(화면의 끝 안내는 그대로 뜬다).
 */
export function playEndChime(): void {
  const url = URL.createObjectURL(
    new Blob([endChimeWav()], { type: "audio/wav" }),
  );
  const a = new Audio(url);
  const done = () => URL.revokeObjectURL(url);
  a.addEventListener("ended", done, { once: true });
  a.play().catch(done);
}
