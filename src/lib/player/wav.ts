/** 모노 PCM WAV의 머리 44바이트를 채우고 소리 자리는 0으로 비워 둔 파일 */
export function wavFile(
  samples: number,
  rate: number,
  bits: 8 | 16,
): Uint8Array<ArrayBuffer> {
  const block = bits / 8;
  const dataBytes = samples * block;
  const buf = new Uint8Array(new ArrayBuffer(44 + dataBytes));
  const view = new DataView(buf.buffer);
  const ascii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) buf[offset + i] = s.charCodeAt(i);
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // fmt 크기
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // 모노
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * block, true); // 초당 바이트
  view.setUint16(32, block, true); // 블록 크기
  view.setUint16(34, bits, true);
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  return buf;
}
