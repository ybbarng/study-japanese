import { NextResponse } from "next/server";
import { activityBatchSchema } from "@/lib/activity/schema";
import { rejectUnlessAdmin } from "@/lib/auth/server";
import { addActivityEvents } from "@/lib/store/activity";
import { getDb } from "@/lib/store/db";

// 활동 기록 받기. 들은 기록(/api/listen)과 같이 관리자의 학습 기록만 남기고, 방문자 요청은 거절한다.
export async function POST(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;
  const parsed = activityBatchSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json({ error: "형식이 맞지 않음" }, { status: 400 });
  return NextResponse.json({
    added: addActivityEvents(getDb(), parsed.data.events),
  });
}
