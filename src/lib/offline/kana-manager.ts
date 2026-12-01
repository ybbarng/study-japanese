"use client";

import { HIRAGANA_SET, KATAKANA_SET } from "@/lib/writing/kana-sets";
import { getConnection, offlineSupported, openCache } from "./browser";
import { AUDIO_CACHE, PAGE_CACHE, STATIC_CACHE } from "./cache-names";
import { DownloadError, downloadGroups, inspectFiles } from "./download";
import {
  KANA_AUDIO,
  KANA_PAGES,
  KANA_SHARED_PAGES,
  kanaFiles,
  kanaNeedsSave,
  kanaText,
} from "./kana-pack";
import { cacheOfKind, loadedStaticUrls } from "./manager";
import { saveFonts, savePages, saveStaticAssets } from "./page-assets";
import { useOffline } from "./store";

// 가나 화면 받아 두기. 가나 화면을 열면(KanaOfflineAuto) 한가할 때 저절로 받고, 받아 둔 강 목록에서
// 받기·지우기를 한다. 화면 HTML·빌드 파일(획 데이터 덩어리 포함)·소리 71개·글꼴 조각을 담는다.
// 강 받기(manager.ts)와 같은 캐시·같은 service worker 규칙을 쓴다.

let running: AbortController | null = null;

/** 지금 떠 있는 빌드(배포 커밋). 모르면 null */
async function currentSha(): Promise<string | null> {
  try {
    const res = await fetch("/api/version", { cache: "no-store" });
    if (!res.ok) return null;
    return ((await res.json()) as { sha?: string | null }).sha ?? null;
  } catch {
    return null;
  }
}

/** 가나 파일이 캐시에 얼마나 남았나(화면·소리) */
export async function inspectKana() {
  let present = 0;
  let total = 0;
  let bytes = 0;
  for (const g of kanaFiles()) {
    const seen = await inspectFiles(g.urls, await cacheOfKind(g.kind));
    present += seen.present;
    total += seen.total;
    bytes += seen.bytes;
  }
  return { present, total, bytes };
}

/** 캐시에 든 JS 덩어리의 글(화면 문구). 글꼴 조각을 고를 때 쓴다 */
async function cachedScriptTexts(urls: readonly string[]) {
  const cache = await openCache(STATIC_CACHE);
  const out: string[] = [];
  for (const url of urls.filter((u) => u.endsWith(".js"))) {
    const hit = await cache.match(url);
    if (hit) out.push(await hit.text());
  }
  return out;
}

/** 가나 화면을 받아 둔다. 이미 받는 중이면 아무것도 하지 않는다 */
export async function saveKana(): Promise<void> {
  if (running || !offlineSupported()) return;
  const controller = new AbortController();
  running = controller;
  const { signal } = controller;
  const st = useOffline.getState();
  const total = KANA_AUDIO.length;
  st.setKanaJob({ phase: "running", progress: { done: 0, total, bytes: 0 } });
  try {
    const sha = await currentSha();
    const staticCache = await openCache(STATIC_CACHE);
    const net = (url: string, init?: RequestInit) => fetch(url, init);
    const pages = await savePages([...KANA_PAGES, ...KANA_SHARED_PAGES], {
      pageCache: await openCache(PAGE_CACHE),
      staticCache,
      fetch: net,
      signal,
    });
    // 써 보기의 획 데이터는 쓸 때 불러오는 덩어리다. 불러 두고 이 탭이 불러온 빌드 파일을 모두 담는다
    await Promise.all([HIRAGANA_SET.load([]), KATAKANA_SET.load([])]).catch(
      () => {},
    );
    const loaded = loadedStaticUrls();
    await saveStaticAssets(loaded, { staticCache, fetch: net, signal });
    await downloadGroups(
      [{ urls: KANA_AUDIO, cache: await openCache(AUDIO_CACHE) }],
      {
        fetch: net,
        signal,
        onProgress: (progress) =>
          useOffline.getState().setKanaJob({ phase: "running", progress }),
      },
    );
    const assets = [...pages.assets, ...loaded];
    await saveFonts(
      assets.filter((u) => u.endsWith(".css")),
      // 화면 문구는 JS 덩어리 안에 있다. 빼면 끊긴 뒤 문구 글자의 조각 요청이 실패했다(2026-12-01 verify)
      [...pages.html, kanaText(), ...(await cachedScriptTexts(assets))],
      { staticCache, fetch: net, signal },
    );
    st.setKana({ savedAt: Date.now(), sha });
    st.setKanaJob(null);
  } catch (err) {
    const prev = useOffline.getState().kanaJob?.progress;
    st.setKanaJob(
      err instanceof DownloadError && err.kind === "aborted"
        ? null
        : {
            phase: "error",
            progress: prev ?? { done: 0, total, bytes: 0 },
            message:
              err instanceof DownloadError
                ? err.message
                : "받다가 문제가 생겼습니다",
          },
    );
  } finally {
    running = null;
    useOffline.getState().bump();
  }
}

/** 받아 둔 가나 화면·소리를 지우고 저절로 받기를 끈다(공용 화면·빌드 파일은 강이 함께 쓰므로 남긴다) */
export async function removeKana(): Promise<void> {
  running?.abort();
  const st = useOffline.getState();
  for (const g of kanaFiles()) {
    const cache = await cacheOfKind(g.kind);
    for (const url of g.urls) await cache.delete(url);
  }
  st.setKana(null);
  st.setKanaAuto(false);
  st.setKanaJob(null);
  st.bump();
}

/**
 * 가나 화면을 열었을 때: 저절로 받기가 켜져 있고, 연결돼 있고, 데이터 절약 모드가 아니고,
 * service worker가 화면을 맡고 있으면, 받지 않았거나 빌드가 바뀌었거나 일부가 지워졌을 때 받는다
 */
export async function maybeSaveKana(): Promise<void> {
  const st = useOffline.getState();
  if (!st.kanaAuto || running || !offlineSupported()) return;
  if (!navigator.onLine || !navigator.serviceWorker?.controller) return;
  if ((getConnection() as { saveData?: boolean } | undefined)?.saveData) return;
  const sha = await currentSha();
  if (!kanaNeedsSave(st.kana, sha, await inspectKana())) return;
  await saveKana();
}
