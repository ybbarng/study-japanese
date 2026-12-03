import Link from "next/link";
import { PageFrame } from "@/components/shell/page-frame";
import { SourceCredit } from "@/components/sources/source-credit";
import { sourceById } from "@/lib/sources/registry";

/** 부록 글 파일이 없거나(서버에 올리기 전) 출처를 닫아 둔 때 */
export function AppendixUnavailable({ closed }: { closed: boolean }) {
  const source = sourceById("gilbut-ilmuta");
  return (
    <PageFrame width="reading" className="pb-10">
      <Link href="/ilmuta" className="text-sm text-ink-faint">
        ← 60강 지도
      </Link>
      <h1 className="mt-3 text-2xl font-bold">특별 부록</h1>
      {closed ? null : (
        <p className="mt-3 text-ink-soft">
          서버의 교재 폴더에 <code>textbook/ilmuta-appendix.json</code>을 두면
          열립니다.
        </p>
      )}
      {source ? (
        <SourceCredit source={source} closed={closed} className="mt-6" />
      ) : null}
    </PageFrame>
  );
}
