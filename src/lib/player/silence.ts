import { wavFile } from "./wav";

// 따라 말하기 간격 동안 틀 무음 WAV. 소리가 나는 동안에는 안드로이드가 화면이 꺼져도
// 페이지를 멈추지 않으므로, setTimeout 대신 무음을 재생해 간격을 잰다.
// 8kHz·8bit·모노라 1초에 8KB.

const RATE = 8000;

export function silenceWav(seconds: number): Uint8Array<ArrayBuffer> {
  const buf = wavFile(Math.max(1, Math.round(seconds * RATE)), RATE, 8);
  buf.fill(128, 44); // 8bit PCM의 무음은 128
  return buf;
}
