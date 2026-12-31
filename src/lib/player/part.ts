// 한 강(과)은 오디오 파일 여러 개로 나뉘어 있다. 지금 파일이 그 가운데 몇 번째이고 강 전체의 어디쯤인지.

export interface TrackPart {
  /** 0부터 센 차례 */
  index: number;
  /** 이 강 파일들의 길이(초), 듣는 차례대로 */
  secs: number[];
  /** 이 강의 이름("1강"·"3과") */
  lesson: string;
  /** 다 들은 뒤 갈 다음 강. 마지막 강이면 없다 */
  next?: { label: string; href: string };
}

export interface PartPlace {
  /** 1부터 센 차례 */
  no: number;
  count: number;
  /** 강 처음부터 지금까지, 강 전체 길이(초) */
  at: number;
  total: number;
  /** 파일마다 전체에서 차지하는 폭과 들은 정도(0~1) */
  segments: { share: number; done: number }[];
}

export function partPlace(
  part: Pick<TrackPart, "index" | "secs">,
  pos: number,
): PartPlace {
  const total = part.secs.reduce((a, b) => a + b, 0);
  const before = part.secs.slice(0, part.index).reduce((a, b) => a + b, 0);
  const own = part.secs[part.index] ?? 0;
  const here = Math.min(Math.max(0, pos), own);
  return {
    no: part.index + 1,
    count: part.secs.length,
    at: before + here,
    total,
    segments: part.secs.map((sec, i) => ({
      share: total > 0 ? sec / total : 0,
      done: i < part.index ? 1 : i > part.index || own === 0 ? 0 : here / own,
    })),
  };
}
