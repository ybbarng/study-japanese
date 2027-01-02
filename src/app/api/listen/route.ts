import { NextResponse } from "next/server";
import { z } from "zod";
import { rejectUnlessAdmin } from "@/lib/auth/server";
import { historiesOf, summarizeBook } from "@/lib/listening/server";
import { getDb } from "@/lib/store/db";
import { addListenEvents, listenEventSchema } from "@/lib/store/listen";
import { eventBatchSchema } from "@/lib/sync/batch";

const bodySchema = eventBatchSchema(listenEventSchema);

export async function POST(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "형식이 맞지 않음" }, { status: 400 });
  return NextResponse.json({
    added: addListenEvents(getDb(), parsed.data.events),
  });
}

/** 재생 기록을 물을 항목들(쉼표로, 20개까지) */
const historyItemsSchema = z
  .string()
  .transform((s) => s.split(","))
  .pipe(z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/)).max(20));

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const book = listenEventSchema.shape.book.safeParse(params.get("book"));
  if (!book.success) {
    return NextResponse.json({ error: "book이 필요함" }, { status: 400 });
  }
  // ?history=L01,L02 이면 그 항목들의 재생 기록(회차 목록 포함)
  const historyParam = params.get("history");
  if (historyParam !== null) {
    const items = historyItemsSchema.safeParse(historyParam);
    if (!items.success)
      return NextResponse.json({ error: "history 형식" }, { status: 400 });
    return NextResponse.json({
      histories: historiesOf(getDb(), book.data, items.data),
    });
  }
  return NextResponse.json({ items: summarizeBook(getDb(), book.data) });
}
