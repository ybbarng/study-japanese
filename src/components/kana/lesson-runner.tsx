"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useLessonActivity } from "@/components/activity/use-lesson-activity";
import { KeyHelp } from "@/components/keyboard/key-help";
import {
  type CardId,
  cardChar,
  getSound,
  hasAudio,
  parseCardId,
} from "@/lib/kana/data";
import {
  dayReadWords,
  type LectureWord,
  lectureReadable,
} from "@/lib/kana/lecture-words";
import type { DraftResults, StepPos } from "@/lib/kana/lesson-draft";
import {
  chartViewFor,
  INTRO_KEY_HELP,
  type LessonStep,
  lessonConfusables,
  showCompare,
} from "@/lib/kana/lesson-side";
import {
  LESSON_BY_ID,
  LESSONS,
  type Lesson,
  learnedThrough,
  lessonCards,
} from "@/lib/kana/lessons";
import { dailyReviewQueue } from "@/lib/kana/maintain";
import {
  makeQuestion,
  makeQuiz,
  type Question,
  seededRng,
  shuffle,
} from "@/lib/kana/quiz";
import { useKanaStore } from "@/lib/kana/store";
import { makeWordRound, wordsOfLessons } from "@/lib/kana/words";
import { CheckDay } from "./check-day";
import { FlowNext } from "./flow-next";
import { IntroStep } from "./intro-step";
import s from "./kana.module.css";
import {
  type Answered,
  AnsweredPanel,
  CharChart,
  ComparePanel,
  LessonProgressPanel,
} from "./lesson-side";
import { LessonTypeStep } from "./lesson-type-step";
import { QuizRunner } from "./quiz-runner";
import { cn, Glyph, Screen, SecondaryButton } from "./ui";
import { type DraftHandle, useLessonDraft } from "./use-lesson-draft";
import { WordRound } from "./word-round";
import { WordsStep } from "./words-step";
import { WritePad } from "./write-pad";

/**
 * 하루 레슨의 차례: ① 새 글자 소개·알아보기·쓰기 ② 지금까지 배운 글자 섞어 복습
 * ③ 게임 한 판(배운 글자로 된 낱말) ④ 입력(그날 낱말 3개를 로마자로 쳐서 가나로)
 * ⑤ 방금 들은 강의 낱말 중 배운 글자로 읽히는 것 읽기
 *
 * 입력을 게임 뒤에 둔 까닭: 손으로 쓰기 바로 뒤에 또 만들어 내는 단계를 붙이면 지치고,
 * 섞어 복습·게임으로 한 번 사이를 둔 뒤 다시 꺼내 쓰는 편이 기억에 낫다. 게임에서 본 낱말 꼴을
 * 바로 쳐 보고, 하루의 끝(강의 낱말 읽기)은 그대로 둔다. 낱말 3개라 하루가 1~2분 늘어난다.
 */
const STEPS = [
  { key: "intro", label: "소개" },
  { key: "quiz", label: "알아보기" },
  { key: "write", label: "쓰기" },
  { key: "mix", label: "섞어 복습" },
  { key: "game", label: "게임" },
  { key: "type", label: "입력" },
  { key: "words", label: "낱말 읽기" },
] as const;
type StepKey = (typeof STEPS)[number]["key"] | "done";

/** 섞어 복습 문제 수 */
const MIX_SIZE = 8;
/** 게임 문제 수 */
const GAME_SIZE = 6;

/** PC 곁칸 "키보드로 하기": 단계마다 받는 키 */
function keyHelpFor(step: StepKey): { key: string; label: string }[] {
  if (step === "intro") return INTRO_KEY_HELP;
  if (step === "quiz" || step === "mix")
    return [
      { key: "1~4", label: "보기 고르기" },
      { key: "Enter", label: "틀린 뒤 다음 문제" },
    ];
  if (step === "game") return [{ key: "1~4", label: "보기 고르기" }];
  if (step === "type")
    return [{ key: "Enter", label: "확인 · 입력기는 확정한 뒤 한 번 더" }];
  return [{ key: "Tab", label: "단추 사이 옮기기 · Enter로 누르기" }];
}

/** 기본 글자는 모두 쓰고, 탁음·요음 등은 고르게 다섯 개만 쓴다(바탕 글자를 이미 썼으므로). */
function pickWriting<T>(items: T[], isBasic: boolean): T[] {
  if (isBasic || items.length <= 5) return items;
  const step = items.length / 5;
  return Array.from({ length: 5 }, (_, k) => items[Math.floor(k * step)]);
}

/** "소리 먼저" 안내 장: 그날 들을 일무따 강을 먼저 듣고 오게 한다 */
function withListenNote(lesson: Lesson): Lesson {
  const note = {
    title: `소리 먼저 · 일무따 ${lesson.lecture}강`,
    body:
      lesson.lecture === 0
        ? "이 레슨은 일무따 0강(오리엔테이션)과 짝이에요. 강사가 글자보다 소리에 먼저 익숙해지라고 권해서, 레슨 전에 0강을 들어 두면 좋아요. 아직 안 들었어도 레슨은 그대로 할 수 있어요."
        : `이 레슨은 일무따 ${lesson.lecture}강과 짝이에요. 레슨 전에 그 강을 들어 두면 소리가 귀에 익어 글자가 쉽게 붙어요. 안 들었어도 레슨은 그대로 할 수 있고, 끝에서 그 강 낱말 중 오늘까지 배운 글자로 된 것을 읽어요.`,
  };
  return { ...lesson, notes: [note, ...(lesson.notes ?? [])] };
}

export function LessonRunner({
  lessonId,
  lectureWords = [],
}: {
  lessonId: string;
  /** 그날 강까지의 일무따 단어(서버가 교재에서 읽어 넘긴다. 없으면 레슨 낱말만) */
  lectureWords?: LectureWord[];
}) {
  const lesson = LESSON_BY_ID.get(lessonId);
  if (!lesson) throw new Error(`없는 레슨: ${lessonId}`);
  const { key, ...resume } = useLessonDraft(lessonId);
  const Day = lesson.kind === "check" ? CheckDay : NewDay;
  return (
    <Day
      key={key}
      lesson={lesson}
      lectureWords={lectureWords}
      resume={resume}
    />
  );
}

function NewDay({
  lesson,
  lectureWords,
  resume,
}: {
  lesson: Lesson;
  lectureWords: LectureWord[];
  resume: DraftHandle;
}) {
  const introduce = useKanaStore((st) => st.introduce);
  const answer = useKanaStore((st) => st.answer);
  const { draft } = resume;

  const cards = useMemo(() => lessonCards(lesson), [lesson]);
  const withAudio = cards.some((c) => hasAudio(parseCardId(c).soundId));
  const isBasic = getSound(lesson.sounds[0]).kind === "basic";
  const introLesson = useMemo(() => withListenNote(lesson), [lesson]);
  const learned = useMemo(() => learnedThrough(lesson.id), [lesson.id]);
  const lessonIndex = LESSONS.findIndex((l) => l.id === lesson.id);

  const [step, setStep] = useState<StepKey>(
    () => STEPS.find((x) => x.key === draft?.step)?.key ?? "intro",
  );
  /** 멈췄던 단계에서만 그 안의 자리를 준다 */
  const startOf = (k: StepKey) => (draft?.step === k ? draft.pos : undefined);
  const [sub, setSub] = useState(0);
  const [results, setResults] = useState<DraftResults>(draft?.results ?? {});
  const [wordsRead, setWordsRead] = useState(0);
  const writing = useMemo(() => pickWriting(cards, isBasic), [cards, isBasic]);
  const [writeIndex, setWriteIndex] = useState(() =>
    Math.min(startOf("write")?.i ?? 0, writing.length - 1),
  );
  useLessonActivity(lesson.id, step);

  // 문제·낱말은 씨앗으로 만들어, 이어 할 때 멈추기 전과 같은 것이 같은 차례로 나오게 한다
  const [seed] = useState(
    () => draft?.seed ?? Math.floor(Math.random() * 2 ** 31),
  );
  const quiz = useMemo(
    () =>
      makeQuiz(
        cards,
        Math.min(cards.length * 2, 20),
        seededRng(seed),
        withAudio,
      ),
    [cards, withAudio, seed],
  );

  // ② 섞어 복습: 앞날까지 배운 글자(오늘 글자 빼고)에서 잊을 때가 된 것 먼저
  const [mix] = useState<Question[]>(() => {
    if (draft?.step === "mix" && draft.questions) return draft.questions;
    const all = useKanaStore.getState().cards;
    const today = new Set<string>(cards);
    const prior = Object.fromEntries(
      Object.entries(all).filter(([id]) => !today.has(id)),
    ) as typeof all;
    const q = dailyReviewQueue(prior, Date.now(), MIX_SIZE, MIX_SIZE);
    const ids = [...q.due, ...q.extra];
    const pool = [...Object.keys(all), ...cards] as CardId[];
    return ids.map((id, i) => {
      const { script, soundId } = parseCardId(id);
      const same = pool.filter((c) => parseCardId(c).script === script);
      const kind =
        hasAudio(soundId) && i % 2 === 1 ? "sound-to-char" : "char-to-sound";
      return makeQuestion(id, same, kind, Math.random);
    });
  });

  // ③ 게임: 오늘까지 레슨 낱말로 빈칸 채우기·읽는 법 고르기
  const game = useMemo(
    () =>
      makeWordRound(
        wordsOfLessons(
          new Set(LESSONS.slice(0, lessonIndex + 1).map((l) => l.id)),
        ),
        [...learned.cards],
        seededRng(seed + 1),
        GAME_SIZE,
      ),
    [lessonIndex, learned, seed],
  );

  // ④ 낱말 읽기: 방금 들은 강의 낱말 중 읽히는 것 → 레슨 낱말
  const lectureStat = useMemo(
    () => lectureReadable(lectureWords, lesson.lecture, learned),
    [lectureWords, lesson.lecture, learned],
  );
  const [readWords] = useState(() =>
    dayReadWords(lectureStat, shuffle(lesson.words, seededRng(seed + 2))),
  );

  const stepIndex = STEPS.findIndex((x) => x.key === step);
  const progress =
    step === "done" ? 1 : (stepIndex + Math.min(sub, 0.99)) / STEPS.length;
  const onProgress = useCallback((f: number) => setSub(f), []);
  /** 다음에 할 자리를 적어 둔다. 여기서 화면을 닫아도 이 자리부터 이어 한다 */
  const keep = (k: StepKey, pos?: StepPos, r: DraftResults = results) =>
    resume.save({
      seed,
      step: k,
      pos,
      results: r,
      questions: k === "mix" ? mix : undefined,
    });
  const goto = (k: StepKey, r: DraftResults = results) => {
    // 문제가 없는 단계(첫날의 섞어 복습 등)는 건너뛴다
    if (k === "mix" && mix.length === 0) return goto("game", r);
    if (k === "game" && game.length === 0) return goto("type", r);
    setSub(0);
    setResults(r);
    setStep(k);
    if (k !== "done") keep(k, undefined, r);
  };

  const nextWriting = () => {
    if (writeIndex + 1 >= writing.length) goto("mix");
    else {
      setWriteIndex(writeIndex + 1);
      setSub((writeIndex + 1) / writing.length);
      keep("write", { i: writeIndex + 1 });
    }
  };

  const nextLesson = LESSONS[lessonIndex + 1];
  const {
    quiz: quizResult,
    mix: mixResult,
    game: gameResult,
    type: typeResult,
  } = results;

  // PC 곁칸: 지금 글자, 퀴즈에서 푼 글자, 앞 레슨까지 배운 글자(비교할 짝 고르기)
  const [introCard, setIntroCard] = useState<CardId | null>(null);
  const [answered, setAnswered] = useState<Answered[]>([]);
  const storeCards = useKanaStore((st) => st.cards);
  const known = useMemo(
    () => new Set(Object.keys(storeCards) as CardId[]),
    [storeCards],
  );
  const pairs = useMemo(() => lessonConfusables(cards, known), [cards, known]);
  const doneLessons = useKanaStore((st) => Object.keys(st.lessons).length);
  const current =
    step === "intro"
      ? introCard
      : step === "write"
        ? (writing[writeIndex] ?? null)
        : null;
  const written = useMemo(
    () => new Set(writing.slice(0, writeIndex)),
    [writing, writeIndex],
  );
  const scriptName = lesson.script === "hira" ? "히라가나" : "가타카나";
  const sideStep: LessonStep = step;
  const percent = lectureStat.total
    ? Math.round((lectureStat.readable.length / lectureStat.total) * 100)
    : null;

  const aside = (
    <>
      <LessonProgressPanel
        title={`${lessonIndex + 1}일째 · ${lesson.title}`}
        position={lessonIndex + 1}
        total={LESSONS.length}
        done={doneLessons}
      />
      {(step === "quiz" || step === "mix") && (
        <AnsweredPanel
          answered={answered}
          total={step === "quiz" ? quiz.length : mix.length}
        />
      )}
      <CharChart
        title={`오늘 ${scriptName} ${cards.length}자`}
        cards={cards}
        current={current}
        view={chartViewFor(sideStep)}
        written={written}
      />
      {showCompare(sideStep) && (
        <ComparePanel pairs={pairs} current={current} />
      )}
      <KeyHelp items={keyHelpFor(step)} />
    </>
  );

  const lectureIntro = (
    <p
      className="text-center text-sm text-ink-soft"
      data-lecture-readable={percent ?? ""}
    >
      {percent === null
        ? "오늘까지 배운 글자로 읽을 수 있는 낱말이에요. 소리 내어 읽어 보세요."
        : `방금 들은 일무따 ${lesson.lecture}강 낱말 ${lectureStat.total}개 중 ${lectureStat.readable.length}개(${percent}%)를 오늘까지 배운 글자로 읽을 수 있어요.`}
    </p>
  );

  return (
    <Screen
      aside={aside}
      asideLabel="레슨 진도와 글자표"
      progress={progress}
      footer={
        step !== "done" && (
          <div className="flex flex-wrap justify-center gap-1.5 text-xs">
            {STEPS.map((x, k) => (
              <span
                key={x.key}
                className={cn(
                  "rounded-full px-2 py-0.5",
                  k === stepIndex
                    ? "bg-accent-soft text-accent"
                    : k < stepIndex
                      ? "text-ink-soft"
                      : "text-ink-faint",
                )}
              >
                {x.label}
              </span>
            ))}
          </div>
        )
      }
    >
      <p className="pt-3 pb-2 text-center text-sm text-ink-faint">
        {lessonIndex + 1}일째 · {scriptName} · {lesson.title}
      </p>
      {resume.notice}

      {step === "intro" && (
        <IntroStep
          lesson={introLesson}
          cards={cards}
          onProgress={onProgress}
          onCard={setIntroCard}
          start={startOf("intro")}
          onPos={(pos) => keep("intro", pos)}
          onDone={() => {
            introduce(cards);
            goto("quiz");
          }}
        />
      )}

      {step === "quiz" && (
        <QuizRunner
          questions={quiz}
          onAnswer={(id, ok, picked) => {
            answer(id, ok, picked);
            setAnswered((a) => [...a, { id, ok }]);
          }}
          onProgress={onProgress}
          start={startOf("quiz")}
          onPos={(pos) => keep("quiz", pos)}
          onDone={(r) => {
            setAnswered([]);
            goto("write", { ...results, quiz: r });
          }}
        />
      )}

      {step === "write" && (
        <div className="flex flex-1 flex-col">
          <WritePad
            key={writing[writeIndex]}
            char={cardChar(writing[writeIndex])}
            romaji={getSound(parseCardId(writing[writeIndex]).soundId).ko}
            onGrade={(ok) => {
              answer(writing[writeIndex], ok);
              if (ok) nextWriting();
            }}
            onSkip={nextWriting}
          />
          <p className="pt-2 text-center text-xs text-ink-faint">
            {writeIndex + 1} / {writing.length}
          </p>
        </div>
      )}

      {step === "mix" && (
        <>
          <p className="text-center text-sm text-ink-soft">
            앞에서 배운 글자도 섞어서 · 잊을 때가 된 글자부터
          </p>
          <QuizRunner
            questions={mix}
            onAnswer={(id, ok, picked) => {
              answer(id, ok, picked);
              setAnswered((a) => [...a, { id, ok }]);
            }}
            onProgress={onProgress}
            start={startOf("mix")}
            onPos={(pos) => keep("mix", pos)}
            onDone={(r) =>
              goto("game", {
                ...results,
                mix: { correct: r.correct, total: r.total },
              })
            }
          />
        </>
      )}

      {step === "game" && (
        <>
          <p className="text-center text-sm text-ink-soft">
            낱말 놀이 · 오늘까지 배운 글자만
          </p>
          <WordRound
            questions={game}
            onProgress={onProgress}
            onAnswer={(id, ok, picked) => answer(id, ok, picked)}
            start={startOf("game")}
            onPos={(pos) => keep("game", pos)}
            onDone={(r) => goto("type", { ...results, game: r })}
          />
        </>
      )}

      {step === "type" && (
        <LessonTypeStep
          lesson={lesson}
          day={lessonIndex + 1}
          rng={seededRng(seed + 3)}
          onProgress={onProgress}
          start={startOf("type")}
          onPos={(pos) => keep("type", pos)}
          onDone={(r) => goto("words", { ...results, type: r })}
        />
      )}

      {step === "words" && (
        <WordsStep
          words={readWords}
          intro={lectureIntro}
          onProgress={onProgress}
          start={startOf("words")}
          onPos={(pos) => keep("words", pos)}
          onDone={(n) => {
            setWordsRead(n);
            resume.complete();
            goto("done");
          }}
        />
      )}

      {step === "done" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <div className={cn("flex flex-wrap justify-center gap-2", s.pop)}>
            {cards.slice(0, 12).map((c) => (
              <Glyph key={c} className="text-3xl text-accent">
                {cardChar(c)}
              </Glyph>
            ))}
          </div>
          <h2 className="text-3xl font-bold">{lessonIndex + 1}일째 끝!</h2>
          <ul className="space-y-1 text-ink-soft">
            {quizResult && (
              <li>
                알아보기 {quizResult.correct} / {quizResult.total}
                {quizResult.bestCombo >= 3 &&
                  ` · 최고 ${quizResult.bestCombo} 연속`}
              </li>
            )}
            {mixResult && (
              <li>
                섞어 복습 {mixResult.correct} / {mixResult.total}
              </li>
            )}
            {gameResult && (
              <li>
                낱말 놀이 {gameResult.correct} / {gameResult.total}
              </li>
            )}
            {typeResult && (
              <li>
                입력 {typeResult.correct} / {typeResult.total}
              </li>
            )}
            <li>
              낱말 {wordsRead} / {readWords.length}개 읽음
            </li>
            {percent !== null && (
              <li>
                일무따 {lesson.lecture}강 낱말 {percent}% 읽을 수 있음
              </li>
            )}
          </ul>
          {quizResult && quizResult.missed.length > 0 && (
            <p className="text-sm text-ink-faint">
              헷갈린 글자{" "}
              <span lang="ja" className="text-ink-soft">
                {quizResult.missed.map(cardChar).join(" ")}
              </span>
              는 다음 복습에 먼저 나와요
            </p>
          )}
          <FlowNext finished="lesson" />
          {/* 하루 짐을 지키려고 레슨 단계가 아닌 "더 해 보기"로 둔다(drill.ts) */}
          <Link
            href={`/kana/drill?lesson=${lesson.id}`}
            className="block w-full"
          >
            <SecondaryButton tabIndex={-1}>
              더 해 보기 · 오늘 글자 빠르게 쓰기
            </SecondaryButton>
          </Link>
          {nextLesson && (
            <Link
              href={`/kana/lesson/${nextLesson.id}`}
              className="block w-full"
            >
              <SecondaryButton tabIndex={-1}>
                내일 레슨 미리 하기 · {nextLesson.title}
              </SecondaryButton>
            </Link>
          )}
        </div>
      )}
    </Screen>
  );
}
