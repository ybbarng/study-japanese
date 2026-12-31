// 다음 파일을 미리 받아 둔다. 화면이 꺼진 폰은 소리가 멎는 순간 통신과 화면 일을 재우므로, 파일이 끝난 뒤에야
// 다음 것을 받기 시작하면 거기서 재생이 멈춘다(강의 → 예문으로 넘어가지 못함).

/** 지금 파일이 이만큼 남으면 다음 파일을 받기 시작한다 */
export const PRELOAD_BEFORE_SEC = 90;

/** 받다가 실패한 파일을 다시 받아 보기까지 */
const RETRY_MS = 10_000;

export function shouldPreload(pos: number, duration: number): boolean {
  return Number.isFinite(duration) && duration - pos <= PRELOAD_BEFORE_SEC;
}

interface Slot {
  src: string;
  abort: AbortController;
  /** 다 받으면 이 기기 안의 주소(blob) */
  url: string | null;
}

/** 파일 하나를 미리 받아 두는 자리. 다른 파일을 받으면 앞의 것은 버린다 */
export class PreloadSlot {
  private slot: Slot | null = null;
  private failed: { src: string; at: number } | null = null;

  start(src: string, now = Date.now()): void {
    if (this.slot?.src === src) return;
    if (this.failed?.src === src && now - this.failed.at < RETRY_MS) return;
    this.drop();
    const slot: Slot = { src, abort: new AbortController(), url: null };
    this.slot = slot;
    fetch(src, { signal: slot.abort.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (this.slot === slot) slot.url = URL.createObjectURL(blob);
      })
      .catch(() => {
        // 못 받았으면 원래 주소로 튼다. 남은 동안 잠시 뒤 다시 받아 볼 수 있게 비운다
        if (this.slot !== slot) return;
        this.slot = null;
        this.failed = { src, at: Date.now() };
      });
  }

  /** 다 받은 것이면 그 주소를 넘기고 자리를 비운다(주소를 놓아주는 일은 받은 쪽이 한다) */
  take(src: string): string | null {
    if (this.slot?.src !== src || !this.slot.url) return null;
    const { url } = this.slot;
    this.slot = null;
    return url;
  }

  drop(): void {
    this.slot?.abort.abort();
    if (this.slot?.url) URL.revokeObjectURL(this.slot.url);
    this.slot = null;
  }
}
