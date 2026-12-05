import { connection } from "next/server";
import type { ActivityEvent } from "@/lib/activity/schema";
import { goalLine } from "@/lib/buzz/goal-text";
import {
  buzzQuarter,
  entryQuarter,
  QUARTERS,
  quarterById,
} from "@/lib/buzz/quarter";
import { doneTimes } from "@/lib/buzz/records";
import { loadBuzzData } from "@/lib/buzz/server-data";
import { SKILL_BY_KEY, skillLabel } from "@/lib/ilmunta/curriculum";
import { readDrillData } from "@/lib/ilmunta/drill-state";
import { testsDataSchema } from "@/lib/ilmunta/test-state";
import { emptyKanaData, type KanaData, parseKanaData } from "@/lib/kana/state";
import { type WeekPoint, weeklyTrend } from "@/lib/kana/weekly";
import { bookDurations, summarizeBook } from "@/lib/listening/server";
import { listActivityEvents } from "@/lib/store/activity";
import { getDb } from "@/lib/store/db";
import { listAllListenEvents } from "@/lib/store/listen";
import { getState } from "@/lib/store/state";
import { countWritten, listWritings } from "@/lib/store/writings";
import {
  type AnswerTotals,
  type AnswerWeek,
  answerTotals,
  answerWeeks,
  ilmutaQuizGroup,
  tallyCards,
  type WeakSpot,
  weakSpots,
  weakSpotsOf,
} from "./answers";
import {
  type HeatCell,
  heatmapWeeks,
  type Streaks,
  streaks,
  type WeekStack,
  weeklyStacks,
} from "./calendar";
import {
  type ConfusedPair,
  KANA_TOTAL,
  type MasteryCounts,
  type MissedChar,
  masteryCounts,
  mostMissed,
  overallAccuracy,
  topConfusions,
} from "./kana";
import { type LectureStats, lectureStats } from "./lectures";
import { type StepTotal, stepTotals } from "./steps";
import {
  type CategoryMs,
  emptyCategoryMs,
  msByDay,
  msByHour,
  msByWeekday,
  studyIntervals,
} from "./time";

// 통계 화면이 쓰는 값을 서버 DB에서 한 번에 만든다. 방문자에게도 관리자 기록이 보인다(사이트 규칙).

/** 달력 열지도 주 수(PC는 1년, 폰은 끝 26주만 그린다) */
export const HEATMAP_WEEKS = 52;
export const TREND_WEEKS = 12;

export interface StatsData {
  nowMs: number;
  time: {
    heatmap: HeatCell[][];
    streaks: Streaks;
    weeks: WeekStack[];
    byHour: number[];
    byWeekday: number[];
    /** 지금까지 갈래별 합 */
    total: CategoryMs;
  };
  lectures: { ilmuta: LectureStats; ilmunta: LectureStats };
  kana: {
    total: number;
    mastery: MasteryCounts;
    missed: MissedChar[];
    confusions: ConfusedPair[];
    accuracy: number | null;
    /** 활동 기록으로 센 문제 답(지금까지) */
    answers: AnswerTotals;
    answerWeeks: AnswerWeek[];
    checks: WeekPoint[];
    lessonsDone: number;
    steps: StepTotal[];
  };
  ilmuta: {
    /** 강 화면 구역별 머문 시간 */
    steps: StepTotal[];
    quiz: AnswerTotals;
    weak: WeakSpot[];
    sentences: number;
    lessonsWritten: number;
  };
  ilmunta: {
    drill: AnswerTotals;
    weak: WeakSpot[];
    tests: { month: number; best: number; passed: boolean }[];
  };
  buzz: {
    quarterId: string;
    name: string;
    unit: string;
    done: number;
    total: number;
    /** 가까운 마감 목표 한 줄(`1/31까지 18강 중 2강`). 다 달성했으면 null */
    next: string | null;
  };
  /** 활동 기록 줄 수(아직 쌓이지 않았으면 0) */
  activityCount: number;
}

function readKana(value: unknown): KanaData {
  try {
    return parseKanaData(JSON.stringify(value));
  } catch {
    return emptyKanaData();
  }
}

export async function loadStats(nowMs = Date.now()): Promise<StatsData> {
  await connection();
  const db = getDb();
  const activity: ActivityEvent[] = listActivityEvents(db);
  const listens = listAllListenEvents(db);

  const intervals = studyIntervals(listens, activity);
  const byDay = msByDay(intervals);
  const total = emptyCategoryMs();
  for (const c of byDay.values())
    for (const k of Object.keys(total) as (keyof CategoryMs)[])
      total[k] += c[k];

  const kana = readKana(getState(db, "kana")?.value);
  const drill = readDrillData(getState(db, "ilmunta-drill")?.value);
  const testsParsed = testsDataSchema.safeParse(
    getState(db, "ilmunta-tests")?.value,
  );
  const testResults = testsParsed.success ? testsParsed.data.results : [];
  const tests = [4, 5, 6].flatMap((month) => {
    const rs = testResults.filter((r) => r.month === month);
    if (rs.length === 0) return [];
    return [
      {
        month,
        best: Math.max(...rs.map((r) => r.score)),
        passed: rs.some((r) => r.passed),
      },
    ];
  });

  const writings = listWritings(db, "ilmuta");

  const ilmutaDur = bookDurations("ilmuta");
  const ilmuntaDur = bookDurations("ilmunta");

  const q1 = await loadBuzzData(QUARTERS[0]);
  const def =
    quarterById(entryQuarter(nowMs, doneTimes(q1.records))) ?? QUARTERS[0];
  const buzzData = def.id === QUARTERS[0].id ? q1 : await loadBuzzData(def);
  const quarter = buzzQuarter(def, doneTimes(buzzData.records), nowMs);
  const next = quarter.nextDeadline;

  return {
    nowMs,
    time: {
      heatmap: heatmapWeeks(byDay, nowMs, HEATMAP_WEEKS),
      streaks: streaks(byDay, nowMs),
      weeks: weeklyStacks(byDay, nowMs, TREND_WEEKS),
      byHour: msByHour(intervals),
      byWeekday: msByWeekday(intervals),
      total,
    },
    lectures: {
      ilmuta: lectureStats(summarizeBook(db, "ilmuta"), (i) =>
        ilmutaDur.get(i),
      ),
      ilmunta: lectureStats(summarizeBook(db, "ilmunta"), (i) =>
        ilmuntaDur.get(i),
      ),
    },
    kana: {
      total: KANA_TOTAL,
      mastery: masteryCounts(kana.cards),
      missed: mostMissed(kana.cards),
      confusions: topConfusions(kana.confusions),
      accuracy: overallAccuracy(kana.cards),
      answers: answerTotals(activity, "kana"),
      answerWeeks: answerWeeks(activity, "kana", nowMs, TREND_WEEKS),
      checks: weeklyTrend(kana.checks),
      lessonsDone: Object.keys(kana.lessons).length,
      steps: stepTotals(activity, "kana"),
    },
    ilmuta: {
      steps: stepTotals(activity, "ilmuta"),
      quiz: answerTotals(activity, "ilmuta"),
      weak: weakSpots(activity, "ilmuta", ilmutaQuizGroup),
      sentences: writings.reduce((s, w) => s + countWritten(w), 0),
      lessonsWritten: writings.filter((w) => countWritten(w) > 0).length,
    },
    ilmunta: {
      drill: answerTotals(activity, "ilmunta"),
      weak: weakSpotsOf(tallyCards(drill?.skills ?? {}), (key) => {
        const s = SKILL_BY_KEY.get(key);
        return s ? { key, label: skillLabel(s) } : null;
      }),
      tests,
    },
    buzz: {
      quarterId: def.id,
      name: def.name,
      unit: def.unit,
      done: quarter.done,
      total: quarter.total,
      next: next ? goalLine(next.goal, def.unit) : null,
    },
    activityCount: activity.length,
  };
}
