import { BRIDGE_BY_ID } from "@/lib/bridge/bridges";
import { lessonLabel } from "@/lib/ilmuta/labels";
import { draftLabel, type LessonDrafts } from "@/lib/kana/lesson-draft";
import { LESSON_BY_ID } from "@/lib/kana/lessons";
import type { TodayAction } from "@/lib/today/pick";
import type { HomeData } from "@/lib/today/server-data";

export interface ActionText {
  /** 위 작은 줄: 무엇을 하는지 */
  eyebrow: string;
  title: string;
  /** 일본어 제목(있으면 크게) */
  ja?: string;
  sub?: string;
}

/** 오늘 할 것의 화면 글 */
export function actionText(
  a: TodayAction,
  data: HomeData,
  /** 하다 멈춘 가나 레슨 자리(있으면 어디서 이어 하는지 보인다) */
  drafts: LessonDrafts = {},
): ActionText {
  const ilmutaTitle = (no: number) =>
    data.ilmuta?.titles.find((t) => t.no === no);
  switch (a.kind) {
    case "ilmuta-listen": {
      const t = ilmutaTitle(a.no);
      return {
        eyebrow: "일무따 · 강의 듣기",
        title: a.no === 0 ? "0강 · 오리엔테이션" : lessonLabel(a.no),
        ja: t?.title || undefined,
        sub: t?.titleKo ?? "걸으며 듣고 따라 말하기",
      };
    }
    case "ilmuta-write": {
      const t = ilmutaTitle(a.no);
      return {
        eyebrow: "일무따 · 문장 3개 쓰기",
        title: lessonLabel(a.no),
        ja: t?.title || undefined,
        sub: "앉아서 이 강 문형으로 내 문장을 써 봐요",
      };
    }
    case "kana-lesson": {
      const lesson = LESSON_BY_ID.get(a.lessonId);
      const draft = drafts[a.lessonId];
      if (draft)
        return {
          eyebrow: "가나 · 하던 레슨",
          title: lesson?.title ?? a.lessonId,
          ja: lesson?.glyphs,
          sub: `${draftLabel(draft)}부터 이어서 해요`,
        };
      return {
        eyebrow: a.first ? "가나 · 첫 레슨" : "가나 · 다음 레슨",
        title: lesson?.title ?? a.lessonId,
        ja: lesson?.glyphs,
        // 하루 레슨 단계(lesson-runner STEPS)와 맞춘다. 점검일은 새 글자 없이 시간 재는 점검
        sub:
          lesson?.kind === "check"
            ? "시간 재는 점검 → 틀린 글자 되돌리기 → 낱말 읽기"
            : "소리 → 알아보기 → 쓰기 → 복습·게임 → 입력 → 낱말 읽기",
      };
    }
    case "kana-bridge": {
      const bridge = BRIDGE_BY_ID.get(a.bridgeId);
      return {
        eyebrow: "가나 · 바로 읽기",
        title: bridge?.title ?? "첫 읽기",
        ja: bridge?.glyphs,
        sub: "배운 글자만으로 교재 문장을 읽어 봐요",
      };
    }
    case "kana-review":
      return {
        eyebrow: "가나 · 복습",
        title: `${a.due}글자가 기다려요`,
        sub: "잊을 때가 된 글자부터",
      };
    case "ilmunta": {
      const t = data.ilmunta?.titles.find((x) => x.no === a.no);
      return {
        eyebrow: "일문따 · 이어 듣기",
        title: `${a.no}과`,
        sub: t?.title,
      };
    }
    case "ilmunta-drill":
      return {
        eyebrow: "일문따 · 활용 드릴",
        title: "동사·형용사 활용 손 풀기",
      };
  }
}
