import { redirect } from "next/navigation";
import { connection } from "next/server";
import { buzzHref } from "@/lib/buzz/format";
import { quarterOfNow } from "@/lib/buzz/quarter";
import { nowParamAllowed, resolveNow } from "@/lib/today/now";

interface Props {
  searchParams: Promise<{ now?: string | string[] }>;
}

// 버즈챌린지 입구: 오늘(한국 날짜)이 든 분기로 보낸다. 3월 31일까지(시작 전 12월 포함)는 1분기, 4월부터 2분기.
export default async function BuzzPage({ searchParams }: Props) {
  await connection();
  const sp = await searchParams;
  const allowed = nowParamAllowed(process.env);
  const nowMs = resolveNow(sp.now, Date.now(), allowed);
  const now = allowed && typeof sp.now === "string" ? sp.now : undefined;
  redirect(buzzHref(quarterOfNow(nowMs), { now }));
}
