/** 화면 위·아래에 붙어 가리는 높이(폰 강 화면 위 재생기, 다른 화면의 아래 재생 막대) */
export function covered(): { top: number; bottom: number } {
  let top = 0;
  let bottom = 0;
  for (const el of document.querySelectorAll<HTMLElement>(
    "[data-player-bar]",
  )) {
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    const position = getComputedStyle(el).position;
    if (position === "fixed" && r.bottom >= window.innerHeight - 1)
      bottom = Math.max(bottom, window.innerHeight - r.top);
    // 위에 붙어 있는(sticky가 걸린) 재생기
    if (position !== "sticky" || r.top > 1) continue;
    // 접힌 재생기의 긴 자막은 재생기 상자 밖으로 덮으며 내려온다(lecture-context.tsx)
    const text = el.querySelector("[data-lines-text]")?.getBoundingClientRect();
    top = Math.max(top, r.bottom, text?.bottom ?? 0);
  }
  return { top, bottom };
}

/**
 * 같은 화면의 요소로 옮기되 위에 붙은 재생기 밑에 가리지 않게 한다.
 * 폰 강 화면의 위 재생기는 지금 줄·길 단추를 품어 높이가 바뀌므로 고정 여백(scroll-margin)으로는 모자란다.
 */
export function scrollBelowCover(el: HTMLElement, gap = 8) {
  // 옮긴 뒤 재생기가 위에 붙거나 화면 짜임이 바뀌어 어긋나면 몇 번 다시 재서 바로잡는다
  let tries = 0;
  const step = () => {
    const delta = el.getBoundingClientRect().top - stuckTop() - gap;
    if (Math.abs(delta) > 2) window.scrollBy({ top: delta, behavior: "auto" });
    tries += 1;
    if (tries < 4) window.setTimeout(step, 150);
  };
  step();
}

/** 위에 붙는(sticky) 재생기가 붙었을 때 가리는 높이. 아직 붙지 않았어도 붙은 뒤 높이로 잰다 */
function stuckTop(): number {
  let top = 0;
  for (const el of document.querySelectorAll<HTMLElement>(
    "[data-player-bar]",
  )) {
    const r = el.getBoundingClientRect();
    if (r.height === 0) continue;
    const style = getComputedStyle(el);
    if (style.position !== "sticky") continue;
    top = Math.max(top, (Number.parseFloat(style.top) || 0) + r.height);
  }
  return top;
}
