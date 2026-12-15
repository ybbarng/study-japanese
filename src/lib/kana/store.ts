"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from "zustand/middleware";
import { recordActivity, recordAnswer } from "@/lib/activity/record";
import type { CardId } from "./data";
import { applyDrillResult, type DrillResult } from "./drill";
import type { LessonDraft } from "./lesson-draft";
import { migrateLessons } from "./lesson-migrate";
import * as S from "./state";

interface KanaActions {
  introduce: (ids: readonly CardId[], now?: number) => void;
  /** 문제에 답했다. 틀렸을 때 고른 글자(`picked`)를 주면 헷갈린 짝도 적는다 */
  answer: (id: CardId, correct: boolean, picked?: CardId, now?: number) => void;
  completeLesson: (lessonId: string, now?: number) => void;
  /** 레슨을 멈춘 자리를 적는다. null이면 지운다(state.ts `saveDraft`) */
  saveDraft: (
    lessonId: string,
    draft: Omit<LessonDraft, "at"> | null,
    now?: number,
  ) => void;
  /** "오늘 할 것"의 한 단계를 끝냈다 */
  markDone: (step: string, now?: number) => void;
  /** 주간 점검을 끝냈다 */
  recordCheck: (
    check: Omit<S.CheckRecord, "week" | "at">,
    week: string,
    now?: number,
  ) => void;
  /** 헷갈리는 짝 묶음을 연습했다 */
  recordPairs: (
    groupId: string,
    cards: readonly CardId[],
    allCorrect: boolean,
    now?: number,
  ) => void;
  /** 새 최고 기록이면 true */
  recordBest: (
    gameId: string,
    score: number,
    higherIsBetter?: boolean,
    now?: number,
  ) => boolean;
  /** 써 보기에서 글자 하나를 다 썼다 */
  recordWrite: (id: CardId, solo: boolean, now?: number) => void;
  /** 빠르게 쓰기에서 글자 하나를 썼다(drill.ts `applyDrillResult`) */
  recordDrill: (mode: S.DrillMode, result: DrillResult, now?: number) => void;
  replace: (data: S.KanaData) => void;
  reset: () => void;
}

export type KanaStore = S.KanaData & KanaActions;

/** localStorage가 막힌 환경(사생활 보호 창 등)에서도 화면이 돌게 try/catch로 감싼다. */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // 저장 못 해도 이번 화면에서는 계속 쓴다
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // 무시
    }
  },
};

const pickData = (s: KanaStore): S.KanaData => ({
  version: s.version,
  updatedAt: s.updatedAt,
  cards: s.cards,
  lessons: s.lessons,
  bests: s.bests,
  days: s.days,
  writes: s.writes,
  checks: s.checks,
  confusions: s.confusions,
  pairs: s.pairs,
  today: s.today,
  drills: s.drills,
  drafts: s.drafts,
});

export const useKanaStore = create<KanaStore>()(
  persist(
    (set, get) => ({
      ...S.emptyKanaData(),
      introduce: (ids, now = Date.now()) =>
        set(S.introduce(pickData(get()), ids, now)),
      // 상태를 바꾸는 동작마다 활동 기록도 한 줄 남긴다(관리자만, src/lib/activity/record.ts)
      answer: (id, correct, picked, now = Date.now()) => {
        set(S.answer(pickData(get()), id, correct, now, picked));
        recordAnswer(
          "kana",
          id,
          correct,
          picked && !correct ? { picked } : null,
          now,
        );
      },
      completeLesson: (lessonId, now = Date.now()) =>
        set(S.completeLesson(pickData(get()), lessonId, now)),
      saveDraft: (lessonId, draft, now = Date.now()) =>
        set(S.saveDraft(pickData(get()), lessonId, draft, now)),
      markDone: (step, now = Date.now()) =>
        set(S.markDone(pickData(get()), step, now)),
      recordCheck: (check, week, now = Date.now()) => {
        set(S.recordCheck(pickData(get()), check, week, now));
        recordActivity({
          kind: "check",
          area: "kana",
          item: week,
          at: now,
          ms: check.ms,
          ok: check.total > 0 && check.correct === check.total,
          data: { total: check.total, correct: check.correct },
        });
      },
      recordPairs: (groupId, cards, allCorrect, now = Date.now()) => {
        set(S.recordPairs(pickData(get()), groupId, cards, allCorrect, now));
        recordActivity({
          kind: "pairs",
          area: "kana",
          item: groupId,
          at: now,
          ok: allCorrect,
        });
      },
      recordBest: (gameId, score, higherIsBetter = true, now = Date.now()) => {
        const r = S.recordBest(
          pickData(get()),
          gameId,
          score,
          now,
          higherIsBetter,
        );
        set(r.data);
        // 게임 한 판이 끝날 때 불린다
        recordActivity({
          kind: "game",
          area: "kana",
          item: gameId,
          at: now,
          data: { score, best: r.isNew },
        });
        return r.isNew;
      },
      recordWrite: (id, solo, now = Date.now()) => {
        set(S.recordWrite(pickData(get()), id, solo, now));
        recordActivity({
          kind: "write",
          area: "kana",
          item: id,
          at: now,
          ok: solo,
        });
      },
      recordDrill: (mode, result, now = Date.now()) => {
        set(applyDrillResult(pickData(get()), mode, result, now));
        // 빠르게 쓰기 답: 글자·맞음·걸린 ms와 방식(손·자판), 자판으로 잘못 친 글자
        recordActivity({
          kind: "answer",
          area: "kana",
          item: result.id,
          at: now,
          ms: result.ms,
          ok: result.correct,
          data: {
            drill: mode,
            ...(result.picked ? { picked: result.picked } : {}),
          },
        });
      },
      replace: (data) => set(data),
      reset: () => set(S.emptyKanaData(Date.now())),
    }),
    {
      name: "kana-state",
      // 2: 옛 18레슨 기록을 25일 과정 id로 옮겼다(lesson-migrate.ts)
      version: 2,
      migrate: (persisted) => {
        const p = persisted as Partial<S.KanaData> | null;
        if (p?.lessons) return { ...p, lessons: migrateLessons(p.lessons) };
        return p as S.KanaData;
      },
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: pickData,
      skipHydration: true,
    },
  ),
);

/** 상태 전체를 JSON 한 줄로(서버 동기화·백업용) */
export function exportKanaState(): string {
  return S.serializeKanaData(pickData(useKanaStore.getState()));
}

/** JSON을 읽어 상태를 통째로 바꾼다. 모양이 틀리면 오류를 던지고 아무것도 바꾸지 않는다. */
export function importKanaState(json: string): void {
  useKanaStore.getState().replace(S.parseKanaData(json));
}

let hydrationStarted = false;

/** localStorage에서 읽어 오기가 끝났는지. 끝나기 전에는 빈 상태로 그리지 않게 쓴다. */
export function useKanaHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const unsub = useKanaStore.persist.onFinishHydration(onChange);
      if (!hydrationStarted) {
        hydrationStarted = true;
        void useKanaStore.persist.rehydrate();
      }
      return unsub;
    },
    () => useKanaStore.persist.hasHydrated(),
    () => false,
  );
}
