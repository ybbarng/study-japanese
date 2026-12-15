"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { draftLabel, type LessonDraft } from "@/lib/kana/lesson-draft";
import { useKanaStore } from "@/lib/kana/store";

/** 이 화면에서 이어 할 자리와, 그 자리를 적는 손잡이 */
export interface DraftHandle {
  /** 이어 할 자리. 처음부터 하면 null */
  draft: LessonDraft | null;
  save: (draft: Omit<LessonDraft, "at">) => void;
  /** 레슨을 끝낸 것으로 적고 자리를 지운다(화면은 새로 그리지 않는다) */
  complete: () => void;
  /** 이어 하는 중이고 아직 아무것도 하지 않았을 때만 보일 안내(그 밖에는 null) */
  notice: React.ReactNode;
}

/**
 * 레슨 화면을 멈춘 자리에서 다시 연다. `key`가 바뀌면 레슨 화면을 새로 그려야 한다:
 *   - "처음부터"를 눌렀을 때
 *   - 다른 기기에서 멈춘 자리가 화면을 연 뒤에 서버에서 도착했을 때. 이미 하나라도 하기 시작했으면
 *     하던 것을 빼앗지 않는다
 */
export function useLessonDraft(lessonId: string): DraftHandle & {
  key: number;
} {
  const saveDraft = useKanaStore((st) => st.saveDraft);
  const completeLesson = useKanaStore((st) => st.completeLesson);
  const [opened, setOpened] = useState<{
    key: number;
    draft: LessonDraft | null;
  }>(() => ({
    key: 0,
    draft: useKanaStore.getState().drafts[lessonId] ?? null,
  }));
  const [touched, setTouched] = useState(false);
  const touchedRef = useRef(false);

  useEffect(
    () =>
      useKanaStore.subscribe((st, prev) => {
        const now = st.drafts[lessonId] ?? null;
        if (touchedRef.current || now === (prev.drafts[lessonId] ?? null))
          return;
        setOpened((o) =>
          o.draft?.at === now?.at ? o : { key: o.key + 1, draft: now },
        );
      }),
    [lessonId],
  );

  const touch = useCallback(() => {
    touchedRef.current = true;
    setTouched(true);
  }, []);

  const save = useCallback(
    (draft: Omit<LessonDraft, "at">) => {
      touch();
      saveDraft(lessonId, draft);
    },
    [lessonId, saveDraft, touch],
  );

  // 이어 하자마자 마지막 하나를 끝내면 save 없이 여기로 온다. 먼저 하기 시작한 것으로 적어야
  // 자리가 지워진 것을 "처음부터"로 잘못 보고 레슨을 다시 열지 않는다
  const complete = useCallback(() => {
    touch();
    completeLesson(lessonId);
  }, [lessonId, completeLesson, touch]);

  const restart = () => {
    // 지운 것이 위 구독으로 돌아와 새 key로 다시 그린다
    saveDraft(lessonId, null);
  };

  const { key, draft } = opened;
  return {
    key,
    draft,
    save,
    complete,
    notice:
      draft && !touched ? (
        <p
          role="status"
          data-lesson-resumed={draft.step}
          className="mx-auto mb-3 flex w-fit items-center gap-3 rounded-full bg-accent-soft py-1 pr-1 pl-4 text-sm"
        >
          <span>{draftLabel(draft)}부터 이어서 해요</span>
          <button
            type="button"
            onClick={restart}
            className="h-9 rounded-full bg-bg-raised px-3 text-ink-soft"
          >
            처음부터
          </button>
        </p>
      ) : null,
  };
}
