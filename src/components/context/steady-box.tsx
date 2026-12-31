"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

/** 이보다 크게는 자리를 잡아 두지 않는다(드물게 긴 줄 하나 때문에 빈칸이 크게 남지 않게) */
const MAX_KEEP_PX = 320;

/**
 * 자막이 바뀔 때마다 칸이 커졌다 작아졌다 하지 않게, 지금까지 가장 컸던 높이를 비워 둔다.
 * 폭이 바뀌면(폰을 돌림) 다시 잰다.
 */
export function SteadyBox({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [keep, setKeep] = useState(0);
  useEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = 0;
    const seen = new ResizeObserver(() => {
      const h = Math.min(MAX_KEEP_PX, el.offsetHeight);
      const sameWidth = width === el.offsetWidth;
      width = el.offsetWidth;
      setKeep((k) => (sameWidth ? Math.max(k, h) : h));
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <div data-steady style={{ minHeight: keep }}>
      <div ref={inner} className="flow-root">
        {children}
      </div>
    </div>
  );
}
