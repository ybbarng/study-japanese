import { z } from "zod";
import type { Track } from "./queue";

// 이어 듣기: 트랙마다 멈춘 자리를 남겨, 다시 열거나 다른 기기에서 열어도 그 자리부터 튼다.
// 화면·저장과 떨어진 순수 판정만 둔다(남길지·지울지, 시작 자리, 두 기기 기록 합치기).

/** 이어서 틀 때 앞으로 되감는 초(문맥을 잃지 않게) */
export const REWIND_SEC = 3;
/** 처음 이만큼 안에서 멈췄으면 남기지 않는다(처음부터 틀어도 잃는 게 없다) */
export const MIN_KEEP_SEC = 10;
/** 이만큼 넘게 들었으면 끝까지 들은 것으로 보고 지운다 */
export const DONE_RATIO = 0.9;
/** 이보다 짧은 트랙(예문 한 문장 등)은 남기지 않는다 */
export const MIN_TRACK_SEC = 30;
/** 남겨 둘 기록 수(최근 것부터). 지운 표시도 함께 센다 */
export const MAX_ENTRIES = 60;
/** 지운 표시는 이만큼 지나면 버린다(다른 기기가 그사이 맞췄을 만큼) */
export const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type ResumeTrack = Pick<Track, "book" | "item" | "kind"> &
  Partial<Pick<Track, "src" | "title" | "subtitle">>;

export interface ResumeEntry {
  book: Track["book"];
  item: string;
  kind: Track["kind"];
  /** 첫 화면 "이어 듣기"가 그 트랙을 바로 틀 수 있게 남긴다 */
  src?: string;
  title?: string;
  subtitle?: string;
  /** 멈춘 자리(초) */
  sec: number;
  durationSec: number;
  updatedAt: number;
  /** 끝까지 들었거나 처음부터 다시 틀어 지운 자리. 다른 기기의 옛 자리가 되살아나지 않게 남긴다 */
  cleared?: true;
}

export interface ResumeDoc {
  entries: Record<string, ResumeEntry>;
}

export const EMPTY_RESUME: ResumeDoc = { entries: {} };

export function resumeKey(t: ResumeTrack): string {
  return `${t.book}:${t.kind}:${t.item}`;
}

export type RecordDecision = "keep" | "clear" | "ignore";

/** 지금 자리를 남길지, 지울지, 그냥 둘지 */
export function decideRecord(sec: number, durationSec: number): RecordDecision {
  if (!Number.isFinite(sec) || !Number.isFinite(durationSec)) return "ignore";
  if (durationSec < MIN_TRACK_SEC) return "ignore";
  if (sec < MIN_KEEP_SEC || sec >= durationSec * DONE_RATIO) return "clear";
  return "keep";
}

/**
 * 지금 자리를 기록에 반영한 문서. 바뀐 것이 없으면 받은 문서를 그대로 돌려준다
 * (같은 자리를 10초마다 다시 써서 서버와 맞추기를 부르지 않게).
 */
export function recordPosition(
  doc: ResumeDoc,
  track: ResumeTrack,
  sec: number,
  durationSec: number,
  now: number,
): ResumeDoc {
  const decision = decideRecord(sec, durationSec);
  if (decision === "ignore") return doc;
  const key = resumeKey(track);
  const prev = doc.entries[key];
  if (decision === "clear") {
    if (!prev || prev.cleared) return doc;
    return withEntry(doc, key, {
      ...prev,
      sec: 0,
      updatedAt: now,
      cleared: true,
    });
  }
  const rounded = Math.round(sec * 10) / 10;
  if (prev && !prev.cleared && Math.abs(prev.sec - rounded) < 1) return doc;
  return withEntry(doc, key, {
    book: track.book,
    item: track.item,
    kind: track.kind,
    ...(track.src ? { src: track.src } : {}),
    ...(track.title ? { title: track.title } : {}),
    ...(track.subtitle ? { subtitle: track.subtitle } : {}),
    sec: rounded,
    durationSec: Math.round(durationSec * 10) / 10,
    updatedAt: now,
  });
}

/** "처음부터"를 누른 트랙의 자리를 지운다 */
export function clearPosition(
  doc: ResumeDoc,
  track: ResumeTrack,
  now: number,
): ResumeDoc {
  const key = resumeKey(track);
  const prev = doc.entries[key];
  if (!prev || prev.cleared) return doc;
  return withEntry(doc, key, {
    ...prev,
    sec: 0,
    updatedAt: now,
    cleared: true,
  });
}

function withEntry(doc: ResumeDoc, key: string, entry: ResumeEntry): ResumeDoc {
  return pruneResume(
    { entries: { ...doc.entries, [key]: entry } },
    entry.updatedAt,
  );
}

/** 남은 자리(지운 표시가 아닌 것). 없으면 null */
export function resumePoint(
  doc: ResumeDoc,
  track: ResumeTrack,
): ResumeEntry | null {
  const e = doc.entries[resumeKey(track)];
  return e && !e.cleared ? e : null;
}

/** 이 트랙을 처음부터 틀 때 시작할 자리(초). 남은 자리가 없으면 null */
export function resumeStart(doc: ResumeDoc, track: ResumeTrack): number | null {
  const e = resumePoint(doc, track);
  return e ? startSecOf(e) : null;
}

/** 이 파일들 가운데 가장 최근에 듣다 멈춘 것의 차례. 없으면 0 */
export function lastStoppedIndex(
  doc: ResumeDoc,
  tracks: ResumeTrack[],
): number {
  let index = 0;
  let latest = 0;
  tracks.forEach((t, i) => {
    const at = resumePoint(doc, t)?.updatedAt ?? 0;
    if (at > latest) {
      index = i;
      latest = at;
    }
  });
  return index;
}

/**
 * 멈춰 있는 트랙을 서버에서 받은 기록에 맞춰 옮길 자리. 그대로 두면 null.
 * PC에 트랙을 올려 둔 채 폰으로 더 듣고 돌아왔을 때 폰에서 멈춘 자리로 옮기려고 쓴다.
 * here는 지금 위치(아직 불러오기 전이면 올릴 자리).
 */
export function followTarget(
  entry: ResumeEntry | undefined,
  here: number,
  durationSec: number,
): number | null {
  if (!entry) return null;
  if (entry.cleared) {
    // 처음 10초 안·끝 무렵에 있으면 이 기기가 지운 것이다. 중간에 멈춰 있는데 지워졌으면 다른 기기가 끝까지 들었다
    return decideRecord(here, durationSec) === "keep" ? 0 : null;
  }
  // 이 기기가 멈춘 그 자리이거나, 이미 그 자리 조금 앞에 올라 있다
  if (Math.abs(entry.sec - here) <= REWIND_SEC + 0.5) return null;
  return startSecOf(entry);
}

/** 남은 자리에서 이어 틀 때 실제로 시작하는 자리(조금 되감는다) */
export function startSecOf(entry: ResumeEntry): number {
  return Math.max(0, entry.sec - REWIND_SEC);
}

/** 오래된 지운 표시를 버리고 최근 MAX_ENTRIES개만 남긴다 */
export function pruneResume(doc: ResumeDoc, now: number): ResumeDoc {
  const kept = Object.entries(doc.entries)
    .filter(([, e]) => !e.cleared || now - e.updatedAt < TOMBSTONE_TTL_MS)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ENTRIES);
  return { entries: Object.fromEntries(kept) };
}

/** 두 기기의 기록을 합친다: 트랙마다 늦게 남긴 쪽이 이긴다 */
export function mergeResume(
  a: ResumeDoc,
  b: ResumeDoc,
  now: number,
): ResumeDoc {
  const entries: Record<string, ResumeEntry> = { ...a.entries };
  for (const [key, e] of Object.entries(b.entries)) {
    const mine = entries[key];
    if (!mine || e.updatedAt > mine.updatedAt) entries[key] = e;
  }
  return pruneResume({ entries }, now);
}

/** 문서가 마지막으로 바뀐 시각(기록 중 가장 늦은 것) */
export function resumeVersion(doc: ResumeDoc): number {
  let max = 0;
  for (const e of Object.values(doc.entries)) max = Math.max(max, e.updatedAt);
  return max;
}

/** 두 문서가 같은 기록을 담았는지(새 객체여도) */
export function sameResume(a: ResumeDoc, b: ResumeDoc): boolean {
  const keys = Object.keys(a.entries);
  if (keys.length !== Object.keys(b.entries).length) return false;
  return keys.every((k) => {
    const x = a.entries[k];
    const y = b.entries[k];
    return (
      !!y &&
      x.updatedAt === y.updatedAt &&
      x.sec === y.sec &&
      !!x.cleared === !!y.cleared
    );
  });
}

export interface ResumeSyncPlan {
  /** 이 기기가 쓸 문서 */
  merged: ResumeDoc;
  /** 서버에 보낼 문서. 서버 것과 같으면 null */
  put: { value: ResumeDoc; updatedAt: number } | null;
}

/**
 * 서버 문서와 이 기기 문서를 합쳐, 쓸 문서와 서버에 보낼 문서를 정한다.
 * 서버는 문서 시각이 더 늦을 때만 받으므로, 이 기기에만 있던 옛 자리를 보탤 때도 서버 시각보다 늦게 매긴다.
 */
export function planResumeSync(
  local: ResumeDoc,
  server: { value: ResumeDoc; updatedAt: number } | null,
  now: number,
): ResumeSyncPlan {
  const merged = server
    ? mergeResume(local, server.value, now)
    : pruneResume(local, now);
  if (server && sameResume(merged, server.value)) return { merged, put: null };
  if (!server && Object.keys(merged.entries).length === 0)
    return { merged, put: null };
  const updatedAt = Math.max(
    resumeVersion(merged),
    (server?.updatedAt ?? 0) + 1,
  );
  return { merged, put: { value: merged, updatedAt } };
}

const entrySchema = z.object({
  book: z.enum(["ilmuta", "ilmunta", "kana", "song"]),
  item: z.string().min(1).max(200),
  kind: z.enum(["lecture", "example", "extra"]),
  // 첫 화면이 그대로 틀므로 사이트 안 주소만 받는다
  src: z
    .string()
    .max(500)
    .regex(/^\/media\//)
    .optional(),
  title: z.string().max(200).optional(),
  subtitle: z.string().max(200).optional(),
  sec: z.number().finite().nonnegative(),
  durationSec: z.number().finite().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  cleared: z.literal(true).optional(),
});

/** 서버·기기에서 읽은 값을 문서로. 모양이 틀린 기록은 하나씩 버린다(나머지를 지키려고) */
export function parseResumeDoc(value: unknown): ResumeDoc {
  if (!value || typeof value !== "object") return EMPTY_RESUME;
  const raw = (value as { entries?: unknown }).entries;
  if (!raw || typeof raw !== "object") return EMPTY_RESUME;
  const entries: Record<string, ResumeEntry> = {};
  for (const v of Object.values(raw as Record<string, unknown>)) {
    const parsed = entrySchema.safeParse(v);
    if (!parsed.success) continue;
    const e = parsed.data;
    entries[resumeKey(e)] = e.cleared
      ? { ...e, cleared: true }
      : omitCleared(e);
  }
  return { entries };
}

function omitCleared(e: ResumeEntry): ResumeEntry {
  const { cleared: _, ...rest } = e;
  return rest;
}
