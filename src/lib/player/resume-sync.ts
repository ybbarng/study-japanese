import { isAdminClient } from "@/lib/auth/client";
import { reportAuthStatus } from "@/lib/auth/session-lost";
import { parseResumeDoc, planResumeSync, type ResumeDoc } from "./resume";

/** 서버 상태 문서 키 */
export const RESUME_SYNC_KEY = "player-resume";

type ServerDoc = { value: ResumeDoc; updatedAt: number };

function toServerDoc(raw: unknown): ServerDoc | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { value?: unknown; updatedAt?: unknown };
  if (typeof r.updatedAt !== "number") return null;
  return { value: parseResumeDoc(r.value), updatedAt: r.updatedAt };
}

/**
 * 이어 들을 자리를 서버와 맞춰 이 기기가 쓸 문서를 돌려준다. 문서 통째로가 아니라 트랙마다
 * 늦게 남긴 쪽을 골라 합친다(폰에서 들은 강과 PC에서 들은 강이 서로를 지우지 않게).
 * 방문자는 맞추지 않고 자기 브라우저 기록만 쓴다. 오프라인이면 local을 그대로.
 */
export async function syncResume(
  local: ResumeDoc,
  fetchImpl: typeof fetch = fetch,
  isAdmin: boolean = isAdminClient(),
  now: () => number = Date.now,
): Promise<ResumeDoc> {
  if (!isAdmin) return local;
  const url = `/api/state/${RESUME_SYNC_KEY}`;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return local;
    let server = toServerDoc(await res.json());
    let base = local;
    // 다른 기기가 그사이 먼저 보냈으면 서버가 받지 않고 지금 문서를 돌려준다. 한 번 더 합쳐 보낸다
    for (let attempt = 0; attempt < 2; attempt++) {
      const plan = planResumeSync(base, server, now());
      if (!plan.put) return plan.merged;
      const put = await fetchImpl(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan.put),
      });
      if (!put.ok) {
        // 401이면 로그인이 풀렸다. 합친 문서는 이 기기에 남고 다시 로그인하면 올라간다
        reportAuthStatus(put.status);
        return plan.merged;
      }
      const { applied, current } = (await put.json()) as {
        applied: boolean;
        current: unknown;
      };
      if (applied) return plan.merged;
      base = plan.merged;
      server = toServerDoc(current);
    }
    return base;
  } catch {
    return local;
  }
}
