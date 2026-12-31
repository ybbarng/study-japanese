import { cn } from "@/lib/cn";
import { partPlace, type TrackPart } from "@/lib/player/part";
import { clock } from "@/lib/player/time";

/** 강 전체 막대: 파일마다 한 칸, 칸 폭은 파일 길이만큼. 지금 파일 칸이 들은 만큼 찬다 */
export function PartBar({
  part,
  pos,
  className,
}: {
  part: TrackPart;
  pos: number;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex h-1 gap-0.5", className)}>
      {partPlace(part, pos).segments.map((s, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: 파일 차례가 곧 열쇠다
          key={i}
          className={cn(
            "min-w-1 overflow-hidden rounded-full",
            i === part.index ? "bg-accent/30" : "bg-line",
          )}
          style={{ flexGrow: s.share, flexBasis: 0 }}
        >
          <div
            className="h-full bg-accent"
            style={{ width: `${s.done * 100}%` }}
          />
        </div>
      ))}
    </div>
  );
}

/** "이 강의 7개 중 3번째"와 강 전체에서 지금 시각 */
export function PartProgress({
  part,
  pos,
  unit,
  className,
}: {
  part: TrackPart;
  pos: number;
  /** 일무따는 강, 일문따는 과 */
  unit: string;
  className?: string;
}) {
  const p = partPlace(part, pos);
  return (
    <div data-part-progress className={className}>
      <p className="mb-1 flex justify-between gap-2 text-xs text-ink-soft tabular-nums">
        <span>
          오디오 {p.count}개 중{" "}
          <b className="font-medium text-accent">{p.no}번째</b>
        </span>
        <span>
          {unit} 전체 {clock(p.at)} / {clock(p.total)}
        </span>
      </p>
      <PartBar part={part} pos={pos} />
    </div>
  );
}

export function partUnit(book: string): string {
  return book === "ilmunta" ? "과" : "강";
}
