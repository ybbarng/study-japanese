import { drillPool } from "./drill";
import { draftLabel } from "./lesson-draft";
import { LESSON_BY_ID, LESSONS, nextLesson } from "./lessons";
import { dailyReviewQueue, pickDictation } from "./maintain";
import { pairQueue } from "./pairs";
import { REVIEW_FIRST_AT, todayPlan } from "./plan";
import { dueQueue } from "./srs";
import { dayKey, doneToday, type KanaData } from "./state";
import { CHECK_MIN_CARDS, checkDue, thisWeekCheck } from "./weekly";
import { wordsOfLessons } from "./words";

/**
 * 가나 홈의 "오늘 할 것" 흐름. 학습자가 고르지 않아도 하루 몫을 차례대로 이끈다.
 *
 * - 가나 과정 기간(1월, 하루 레슨 하나): 그날 레슨(섞어 복습·게임·강의 낱말 읽기가 레슨 안에 있다)
 *   하나만. 점검일도 레슨이다. 며칠 거른 뒤 복습이 쌓였으면(8자 이상) 복습을 먼저.
 *   첫 읽기(다리)가 열리면 그날 레슨 뒤에 둔다.
 * - 과정을 끝낸 뒤(2~3월): 주간 점검(한 주에 한 번) → 복습 → 헷갈리는 짝 → 소리 듣고 쓰기
 *   → 빠르게 쓰기 → 낱말 놀이 → 강의 낱말 가나로 읽기. 하루 10분 남짓.
 *   과정 기간에는 빠르게 쓰기를 단계로 넣지 않고 레슨 끝 "더 해 보기"로만 둔다(하루 짐을 지키려고).
 * 각 단계는 끝나면 오늘 끝낸 것에 적히고(`markDone`, 레슨은 끝낸 시각), 끝 화면이 다음 단계로 데려간다.
 */

export type FlowStepId =
  | "check"
  | "review"
  | "lesson"
  | "bridge"
  | "pairs"
  | "dictation"
  | "drill"
  | "words"
  | "lecture";

export interface FlowStep {
  id: FlowStepId;
  href: string;
  title: string;
  sub: string;
  /** 대략 걸리는 분 */
  minutes: number;
  done: boolean;
}

/** 소리 듣고 쓰기를 열 만큼 소리 있는 글자를 배웠는지 */
const DICTATION_MIN = 3;
/** 빠르게 쓰기 단계를 둘 만큼 배운 글자 */
const DRILL_FLOW_MIN = 5;

function lessonTitle(id: string): string {
  const l = LESSON_BY_ID.get(id);
  return l ? `${LESSONS.indexOf(l) + 1}일째 · ${l.title}` : id;
}

export function todayFlow(data: KanaData, now: number): FlowStep[] {
  const done = doneToday(data, now);
  const learned = Object.keys(data.cards).length;
  const completed = new Set(Object.keys(data.lessons));
  const inCourse = nextLesson(completed) !== null;
  const plan = todayPlan(data, now);
  const today = dayKey(now);
  const steps: FlowStep[] = [];

  const reviewStep = (): FlowStep => {
    const q = dailyReviewQueue(data.cards, now);
    const n = q.due.length + q.extra.length;
    return {
      id: "review",
      href: "/kana/review",
      title: "오늘 복습",
      sub:
        q.extra.length > 0
          ? `${n}글자 · 오래 안 본 글자도 함께`
          : `${n}글자 · 틀렸던 글자와 잊을 때가 된 글자`,
      minutes: 3,
      done: done.has("review"),
    };
  };

  if (inCourse) {
    const due = dueQueue(
      data.cards as Parameters<typeof dueQueue>[0],
      now,
      Number.POSITIVE_INFINITY,
    ).length;
    if (due >= REVIEW_FIRST_AT || done.has("review")) steps.push(reviewStep());

    const doneTodayLesson = Object.entries(data.lessons)
      .filter(([id, t]) => dayKey(t) === today && LESSON_BY_ID.has(id))
      .sort(([, a], [, b]) => b - a)[0];
    if (doneTodayLesson)
      steps.push({
        id: "lesson",
        href: `/kana/lesson/${doneTodayLesson[0]}`,
        title: lessonTitle(doneTodayLesson[0]),
        sub: "오늘 레슨 끝",
        minutes: 12,
        done: true,
      });
    else if (plan.lesson) {
      const l = plan.lesson;
      steps.push({
        id: "lesson",
        href: `/kana/lesson/${l.id}`,
        title: lessonTitle(l.id),
        sub: data.drafts[l.id]
          ? `하던 곳: ${draftLabel(data.drafts[l.id])}부터 이어서 해요`
          : l.kind === "check"
            ? "새 글자 없이 시간 재는 점검 → 틀린 글자 되돌리기 → 낱말 읽기"
            : `일무따 ${l.lecture}강 듣고 → 새 글자 → 섞어 복습 → 게임 → 입력 → 강의 낱말 읽기`,
        // 새 글자 날은 입력 단계(낱말 3개)로 1~2분 늘어 14분, 점검일은 12분
        minutes: l.kind === "check" ? 12 : 14,
        done: false,
      });
    }
    if (plan.kind === "bridge")
      steps.push({
        id: "bridge",
        href: `/kana/read/${plan.bridge.id}`,
        title: `바로 읽기 · ${plan.bridge.title}`,
        sub: "배운 글자만으로 교재 문장을 읽어 봐요",
        minutes: 5,
        done: false,
      });
    return steps;
  }

  // ── 과정을 끝낸 뒤 ──
  if (learned >= CHECK_MIN_CARDS) {
    const check = thisWeekCheck(data, now);
    if (checkDue(data, now))
      steps.push({
        id: "check",
        href: "/kana/check",
        title: "주간 점검",
        sub: "배운 글자 전체에서 20문제, 시간을 재요",
        minutes: 3,
        done: false,
      });
    else if (check && dayKey(check.at) === today)
      steps.push({
        id: "check",
        href: "/kana/check",
        title: "주간 점검",
        sub: `${check.correct}/${check.total} 맞힘`,
        minutes: 3,
        done: true,
      });
  }
  if (learned > 0) steps.push(reviewStep());
  if (plan.kind === "bridge")
    steps.push({
      id: "bridge",
      href: `/kana/read/${plan.bridge.id}`,
      title: `바로 읽기 · ${plan.bridge.title}`,
      sub: "배운 글자만으로 교재 문장을 읽어 봐요",
      minutes: 5,
      done: false,
    });
  const pairs = pairQueue(data, now);
  if (pairs.length > 0)
    steps.push({
      id: "pairs",
      href: "/kana/pairs",
      title: "헷갈리는 짝",
      sub: `${pairs[0].cards.length}글자를 나란히 견주기`,
      minutes: 2,
      done: done.has("pairs"),
    });
  const dictation = pickDictation(data);
  if (dictation.length >= DICTATION_MIN)
    steps.push({
      id: "dictation",
      href: "/kana/dictation",
      title: "소리 듣고 쓰기",
      sub: `본보기 없이 ${dictation.length}글자`,
      minutes: 3,
      done: done.has("dictation"),
    });
  // 빠르게 쓰기 한 판: 정확하게 꺼내는 단계들 뒤에 아는 글자를 빨리 꺼내는 유창성 연습(drill.ts)
  if (drillPool({ kind: "auto" }, data, "keys").cards.length >= DRILL_FLOW_MIN)
    steps.push({
      id: "drill",
      href: "/kana/drill?flow=1",
      title: "빠르게 쓰기",
      sub: "60초 동안 소리 듣고 빨리 쓰기 · 느린 글자가 더 자주",
      minutes: 2,
      done: done.has("drill"),
    });
  if (wordsOfLessons(completed).length >= 4)
    steps.push({
      id: "words",
      href: "/kana/game/words",
      title: "낱말 놀이",
      sub: "빈칸 채우기와 읽는 법 고르기 10문제",
      minutes: 2,
      done: done.has("words"),
    });
  steps.push({
    id: "lecture",
    href: "/ilmuta",
    title: "강의 낱말 가나로 읽기",
    sub: "오늘 들은 일무따 강의 '단어' 단계 끝에 있어요",
    minutes: 2,
    done: done.has("lecture"),
  });
  return steps;
}

/** 아직 안 한 첫 단계. 다 했으면 null */
export function nextFlowStep(steps: readonly FlowStep[]): FlowStep | null {
  return steps.find((s) => !s.done) ?? null;
}

/** 이 단계를 끝낸 뒤 갈 곳: 남은 단계가 있으면 그 단계, 없으면 null(가나 홈) */
export function afterStep(
  data: KanaData,
  now: number,
  finished: FlowStepId,
): FlowStep | null {
  return todayFlow(data, now).find((s) => !s.done && s.id !== finished) ?? null;
}
