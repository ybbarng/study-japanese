"use client";

import Link from "next/link";
import { ListenHistoryCard } from "@/components/listening/listen-history-card";
import { useListenHistories } from "@/components/listening/use-listen-histories";
import {
  resumeLabel,
  useResumePoint,
} from "@/components/player/use-resume-point";
import { asidesOf, hasGiveReceiveNote } from "@/lib/ilmuta/lecture-asides";
import { examplesOf } from "@/lib/ilmuta/steps";
import { lectureItem, lessonQueue } from "@/lib/ilmuta/tracks";
import { clock } from "@/lib/player/time";
import { GiveReceiveNote } from "./give-receive-note";
import { LectureStage } from "./lecture-stage";
import type { StepProps } from "./lesson-types";
import { OrientationGuide } from "./orientation-guide";
import { PlayCard } from "./play-card";
import { useNowPlaying, usePlay } from "./use-player-bridge";

/**
 * 강의 구역: 이 강 강의를 고르는 단추(강의 다음에 그 강 예문이 이어진다)와 이 강의 문형.
 * 재생 위치·지금 하는 말은 화면 위(폰)·오른쪽 칸(PC)에 붙은 재생기에 있다. PC에서 강의를 재생하는
 * 동안에는 지금 하는 말을 이 구역(가운데 넓은 칸)에 크게 띄운다.
 */
export function StepLecture({ data, listens }: StepProps) {
  const { lesson } = data;
  const play = usePlay();
  const now = useNowPlaying();
  const item = lectureItem(lesson.no);
  const resumePoint = useResumePoint({ book: "ilmuta", item, kind: "lecture" });
  const patterns = examplesOf(lesson, "patterns").flatMap(
    (e) => e.patterns ?? [],
  );
  const histories = useListenHistories(
    "ilmuta",
    [item],
    data.history ? { [item]: data.history } : {},
  );

  return (
    <div className="space-y-5">
      <PlayCard
        title="이 강 강의"
        note={
          lesson.examples.length > 0
            ? `끝나면 이 강 예문 ${lesson.examples.length}개가 이어집니다`
            : undefined
        }
        durationSec={lesson.lecture.durationSec}
        count={listens[item]}
        playing={now.item === item && now.playing}
        onPress={() => play(lessonQueue(lesson), 0)}
        resume={
          resumePoint && !(now.item === item && now.playing)
            ? resumeLabel(resumePoint)
            : null
        }
      />

      {/* PC: 강의를 재생하는 동안 넓은 가운데에 지금 하는 말을 크게 */}
      <LectureStage data={data} />

      {lesson.no === 0 ? <OrientationGuide /> : null}

      {/* 강사가 책 부록을 가리키는 강: 종이책 없이 그 부록 화면으로 */}
      {asidesOf(lesson.no)
        .filter((a) => !a.href.startsWith(`/ilmuta/${lesson.no}#`))
        .map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="block rounded-2xl border border-accent px-4 py-3 active:opacity-80"
          >
            <span className="font-medium text-accent">📖 {a.label} →</span>
            <span className="block text-sm text-ink-soft">
              강의 {clock(a.at)}쯤 · {a.note}
            </span>
          </Link>
        ))}

      {hasGiveReceiveNote(lesson.no) ? <GiveReceiveNote /> : null}

      {patterns.length > 0 ? (
        <section>
          <h3 className="text-sm text-ink-faint">이 강에서 익힐 문형</h3>
          <ol className="mt-2 space-y-3 xl:grid xl:grid-cols-2 xl:gap-3 xl:space-y-0">
            {patterns.map((p) => (
              <li
                key={p.no}
                className="rounded-2xl bg-bg-raised px-4 py-3 lg:px-5 lg:py-4"
              >
                <p lang="ja" className="font-ja-serif text-xl lg:text-2xl">
                  {p.ja}
                </p>
                <p className="text-sm text-ink-soft lg:text-base">{p.ko}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <ListenHistoryCard history={histories[item] ?? null} />
    </div>
  );
}
