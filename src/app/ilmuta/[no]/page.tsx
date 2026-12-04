import { notFound } from "next/navigation";
import { LessonFlow } from "@/components/ilmuta/lesson-flow";
import { NoTextbook } from "@/components/ilmuta/no-textbook";
import { SourceCredit } from "@/components/sources/source-credit";
import { lessonLabel } from "@/lib/ilmuta/labels";
import { loadLessonData } from "@/lib/ilmuta/server-data";
import { lessonSteps, parseStep } from "@/lib/ilmuta/steps";
import { sourceById } from "@/lib/sources/registry";
import { nowParamAllowed, resolveNow } from "@/lib/today/now";

interface Props {
  params: Promise<{ no: string }>;
  searchParams: Promise<{
    step?: string | string[];
    now?: string | string[];
  }>;
}

function parseNo(value: string): number | null {
  return /^\d{1,2}$/.test(value) ? Number(value) : null;
}

export async function generateMetadata({ params }: Props) {
  const no = parseNo((await params).no);
  return { title: `${no === null ? "일무따" : lessonLabel(no)} — にほんご` };
}

export default async function IlmutaLessonPage({
  params,
  searchParams,
}: Props) {
  const no = parseNo((await params).no);
  if (no === null) notFound();
  const loaded = await loadLessonData(no);
  if (loaded.kind === "missing") return <NoTextbook />;
  if (loaded.kind === "notFound") notFound();
  const steps = lessonSteps(loaded.data.lesson);
  const query = await searchParams;
  const initialStep = parseStep(query.step, steps);
  // 기대 일정 판정의 오늘(개발 서버·E2E는 ?now=로 넣어 본다)
  const nowMs = resolveNow(query.now, Date.now(), nowParamAllowed(process.env));
  const source = sourceById("gilbut-ilmuta");
  return (
    <LessonFlow
      key={no}
      data={loaded.data}
      steps={steps}
      initialStep={initialStep}
      nowMs={nowMs}
      footer={
        source ? (
          <div className="mx-auto mt-8 max-w-md px-5 pb-6 lg:mt-0 lg:max-w-[96rem] lg:px-10">
            <SourceCredit source={source} closed={loaded.data.sourceClosed} />
          </div>
        ) : null
      }
    />
  );
}
