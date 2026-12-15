// 화면에 떠 있는 것(position: fixed·sticky)이 단추·글을 가리는지 화면 안에서 계속 재는 검사.
// 페이지가 열릴 때부터 짧은 간격으로 재서, 흐름을 끝까지 조작하는 동안 지나간 모든 순간을 본다.

import type { Page } from "@playwright/test";

export interface Overlap {
  path: string;
  /** 가려진 것(단추 글·이름표 앞부분) */
  what: string;
  /** 단추·링크·입력 칸이면 참, 글이면 거짓 */
  control: boolean;
  /** 가린 것의 태그와 클래스 앞부분 */
  by: string;
  scrollY: number;
  maxScroll: number;
}

/**
 * 열기 전에 부른다. 새로 찾은 겹침마다 `onFound`를 한 번 부른다.
 * `oneScreen`px까지만 내려가는 화면은 한 화면짜리로 보고 내리기 전에도 잰다. 그보다 긴 화면은
 * 막대 뒤로 글이 지나가는 것이 정상이라 맨 끝까지 내렸을 때만 잰다.
 */
export async function watchOverlaps(
  page: Page,
  oneScreen: number,
  onFound: (o: Overlap) => Promise<void> | void,
) {
  const seen = new Set<string>();
  await page.exposeFunction("__overlap", async (o: Overlap) => {
    const key = `${o.path}|${o.what}|${o.by}`;
    if (seen.has(key)) return;
    seen.add(key);
    await onFound(o);
  });
  // tsx가 화면으로 넘기는 함수 속 이름 붙은 함수에 __name(…)을 끼워 넣는다. 화면에는 없어서 검사가 조용히 멈췄다
  await page.addInitScript("globalThis.__name ??= (f) => f");
  await page.addInitScript((oneScreen) => {
    const report = (o: unknown) =>
      (window as unknown as Record<string, (o: unknown) => void>).__overlap(o);
    const floating = (el: Element | null): HTMLElement | null => {
      for (let e = el; e && e !== document.body; e = e.parentElement) {
        const p = getComputedStyle(e).position;
        if (p === "fixed" || p === "sticky") return e as HTMLElement;
      }
      return null;
    };
    /** 따로 내리는 칸(곁칸) 밖으로 잘려 애초에 보이지 않는 높이인지 */
    const clipped = (el: Element, y: number): boolean => {
      for (
        let e = el.parentElement;
        e && e !== document.body;
        e = e.parentElement
      ) {
        if (getComputedStyle(e).overflowY === "visible") continue;
        const r = e.getBoundingClientRect();
        if (y < r.top || y > r.bottom) return true;
      }
      return false;
    };
    let last = "";
    const measure = () => {
      if (!document.body) return;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (max > oneScreen && scrollY < max - 2) return;
      const now: string[] = [];
      const found: unknown[] = [];
      for (const el of document.querySelectorAll<HTMLElement>(
        "button, a, input, canvas, main p, main li, main span",
      )) {
        const control = /^(BUTTON|A|INPUT|CANVAS)$/.test(el.tagName);
        if (!control && (el.children.length > 0 || !el.textContent?.trim()))
          continue;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) continue;
        if (r.bottom <= 0 || r.top >= innerHeight) continue;
        // 접어 둔 <details> 속처럼 크기는 있지만 보이지 않는 것은 뺀다
        if (!el.checkVisibility({ visibilityProperty: true })) continue;
        const mine = floating(el);
        for (const part of [0.15, 0.5, 0.85]) {
          const y = r.top + r.height * part;
          if (y < 0 || y >= innerHeight || clipped(el, y)) continue;
          const top = document.elementFromPoint(r.left + r.width / 2, y);
          const over = floating(top);
          if (!top || !over || el.contains(top) || top.contains(el)) continue;
          if (over === mine || over.contains(el)) continue;
          // 화면 전체를 덮는 창(펼친 재생 화면 등)은 겹침이 아니다
          const cover = over.getBoundingClientRect();
          if (cover.height > innerHeight * 0.7) continue;
          // 맨 위에 붙는 머리 뒤로 글이 지나가는 것도 정상이다(위로 올리면 보인다)
          if (max > 0 && cover.top < innerHeight * 0.2) continue;
          const what = (el.getAttribute("aria-label") ?? el.textContent ?? "")
            .trim()
            .slice(0, 24);
          const by = `${over.tagName}.${String(over.className).slice(0, 40)}`;
          now.push(`${what}|${by}`);
          found.push({
            path: location.pathname,
            what,
            control,
            by,
            scrollY: Math.round(scrollY),
            maxScroll: Math.round(max),
          });
          break;
        }
      }
      // 화면이 바뀌는 사이의 한순간은 빼려고, 두 번 이어 보인 것만 알린다
      const key = now.join("\n");
      if (key && key === last) for (const o of found) report(o);
      last = key;
    };
    // 시험이 시계를 멈추거나 빨리 돌려도(page.clock) 실제 시간대로 재게 원래 타이머를 쓴다
    const realSetInterval = window.setInterval;
    realSetInterval.call(window, measure, 200);
  }, oneScreen);
}
