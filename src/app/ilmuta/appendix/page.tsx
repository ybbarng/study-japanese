import Link from "next/link";
import { AppendixUnavailable } from "@/components/appendix/appendix-unavailable";
import { PageFrame } from "@/components/shell/page-frame";
import { SourceCredit } from "@/components/sources/source-credit";
import { appendixHref } from "@/lib/appendix/parts";
import { loadAppendixIndex } from "@/lib/appendix/server-data";
import { clock } from "@/lib/player/time";
import { sourceById } from "@/lib/sources/registry";

export const metadata = { title: "일무따 특별 부록 — にほんご" };

/** 특별 부록 목록: 가나표·시간과 수·인사말. 종이책 부록을 소리와 함께 본다 */
export default async function AppendixIndexPage() {
  const loaded = await loadAppendixIndex();
  if (loaded.kind !== "ok")
    return <AppendixUnavailable closed={loaded.kind === "closed"} />;
  const source = sourceById("gilbut-ilmuta");
  return (
    <PageFrame className="pb-10">
      <Link href="/ilmuta" className="text-sm text-ink-faint">
        ← 60강 지도
      </Link>
      <h1 className="mt-3 text-2xl font-bold lg:text-3xl">특별 부록</h1>
      <p className="mt-1 text-sm text-ink-soft lg:text-base">
        책 뒤 부록을 소리로 듣습니다. 줄마다 일본어·읽는 법·뜻이 소리를 따라
        나오고, 숫자·날짜·시간은 표로도 봅니다.
      </p>

      <div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-3 lg:items-start lg:gap-8">
        {loaded.parts.map((part) => (
          <section key={part.no} aria-labelledby={`part-${part.no}`}>
            <h2
              id={`part-${part.no}`}
              className="mb-2 text-sm font-medium text-ink-faint"
            >
              부록 {part.no} · {part.title}
            </h2>
            <ul className="flex flex-col gap-2">
              {part.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={appendixHref(item.id)}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-bg-raised px-4 py-3 active:bg-bg-sunken lg:hover:ring-1 lg:hover:ring-accent"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium">{item.title}</span>
                      <span className="block text-xs text-ink-faint">
                        {item.lines.filter((l) => !l.heading).length}줄 ·{" "}
                        {clock(item.durationSec)}
                      </span>
                    </span>
                    <span aria-hidden className="text-ink-faint">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {source ? <SourceCredit source={source} className="mt-10" /> : null}
    </PageFrame>
  );
}
