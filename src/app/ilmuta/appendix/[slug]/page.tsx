import Link from "next/link";
import { notFound } from "next/navigation";
import { AppendixUnavailable } from "@/components/appendix/appendix-unavailable";
import { AppendixView } from "@/components/appendix/appendix-view";
import { PageFrame } from "@/components/shell/page-frame";
import { SourceCredit } from "@/components/sources/source-credit";
import { appendixHref, PART_TITLE, partOf } from "@/lib/appendix/parts";
import { loadAppendixPage } from "@/lib/appendix/server-data";
import { sourceById } from "@/lib/sources/registry";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ from?: string | string[]; t?: string | string[] }>;
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export const metadata = { title: "일무따 특별 부록 — にほんご" };

export default async function AppendixItemPage({
  params,
  searchParams,
}: Props) {
  const { slug } = await params;
  const q = await searchParams;
  const loaded = await loadAppendixPage(slug, {
    from: one(q.from),
    t: one(q.t),
  });
  if (loaded.kind === "notFound") notFound();
  if (loaded.kind !== "ok")
    return <AppendixUnavailable closed={loaded.kind === "closed"} />;
  const { item, track, prev, next, back } = loaded.data;
  const part = partOf(item.id);
  const source = sourceById("gilbut-ilmuta");
  return (
    <PageFrame width="full" className="pb-10">
      <p className="flex items-center gap-2 text-sm text-ink-faint">
        <Link href="/ilmuta">60강 지도</Link>
        <span aria-hidden>/</span>
        <Link href="/ilmuta/appendix">특별 부록</Link>
      </p>
      <h1 className="mt-2 text-2xl font-bold lg:text-4xl">{item.title}</h1>
      <p className="mt-1 mb-4 text-sm text-ink-soft lg:mb-8">
        부록 {part} · {PART_TITLE[part] ?? ""}
      </p>

      <AppendixView item={item} track={track} back={back ?? undefined} />

      <nav
        aria-label="앞뒤 부록"
        className="mt-10 grid grid-cols-2 gap-3 lg:max-w-3xl"
      >
        {prev ? (
          <Link
            href={appendixHref(prev.id)}
            className="rounded-2xl border border-line bg-bg-raised px-4 py-3 text-sm"
          >
            ← {prev.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link
            href={appendixHref(next.id)}
            className="rounded-2xl border border-line bg-bg-raised px-4 py-3 text-right text-sm"
          >
            {next.title} →
          </Link>
        ) : null}
      </nav>

      {source ? <SourceCredit source={source} className="mt-8" /> : null}
    </PageFrame>
  );
}
