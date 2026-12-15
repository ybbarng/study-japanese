# 인계

## 지금 상태 (2026-12-16)
- 12-16 사용자가 12-15에 가나를 해 보고 남긴 세 가지(비서 전달):
  - 하다 멈춘 레슨을 멈춘 곳부터 이어 하기: 가나 진도의 `drafts`(`src/lib/kana/lesson-draft.ts`, 화면은 `use-lesson-draft.tsx`). 레슨·점검일·첫 읽기에 같이 쓰고, 문제는 씨앗으로 다시 만든다. 레슨에 단계를 더하면 `STEP_LABEL`과 `startOf`·`onPos`도 함께 잇는다.
  - 아래쪽 겹침: 재생 막대 높이는 `src/lib/player/bar-space.ts` 하나로 두고, 가나 화면은 `Screen`이 내려 주는 `--bar`를 화면 높이에서 뺀다. 다시 겹치는지는 `pnpm verify:app --flows overlap`이 잰다.
  - 손으로 쓰기 판정이 엄격함: 책상 카드 `kana-hand-judge`(비교 그림 `private/kana-judge/index.html`, git 밖). 답을 받기 전에는 `STROKE_RULES`·`judgeStroke`를 바꾸지 않는다. 추천은 지금까지 쓴 획 묶음을 본보기의 같은 획들 상자에 맞춘 뒤 보는 것이다(절대 자리로 맞으면 그대로 통과).
  - 재면서 찾은 다른 빈틈: 손 쓰기 판정이 れ·わ, ス·ヌ, コ·ユ를 서로 바꿔 써도 맞다고 본다(고치지 않음).
- 12-10 사용량 한도 전 정리: 하던 일·돌고 있는 서브에이전트·백그라운드 명령·작업 트리 없음. 커밋하지 않은 변경 없음(main = origin/main a333c18). 다시 열면 책상 기다림 두 개(DB 백업 방식, 일본어 시작 전 알려 줄 것)만 보고, 새 일은 사용자가 시킬 때 한다. 가나 드릴 조정은 2027-01-12 reminders에 있다.
- 운영 학습 DB는 세션이 암호 없이 읽기 전용으로 질의한다(12-10 사용자 승인, servers 7418379): `printf '%s' "SELECT …" | ssh byb-ops study-db`. SELECT·WITH 한 문장만 받고, 결과 첫 줄은 열 이름이며 탭으로 나눈다. 5000줄에서 자르고 songs 표는 막힌다. 12-10 activity_events는 4건(12-06 가나 화면 한 번)뿐이었다. 가나를 해 보신 뒤 이 명령으로 기록을 보고 드릴 값(`src/lib/kana/drill.ts` baseTargetMs)과 입력 힌트를 고친다.
- 12-06~07 배포(마지막 e3b1e48, 원격 E2E·Image 통과, 운영 방문자 폰·PC 확인): 로그인 화면 암호 보기 단추·틀림 안내(a8da47e), 쓰기 요청이 401이면 "로그인이 풀렸어요" 안내와 다시 로그인 링크(bbe6bb3, 화면을 옮겨도 남게 bc8d647, `src/lib/auth/session-lost.ts`), 폰 첫 화면 "도구" 묶음에 로그인했을 때만 설정 칸(로그아웃으로 가는 길, e3b1e48). 운영 암호는 12-06 사용자가 바꿨고 옛 세션은 그대로 둠.
- 12-05 밤 배포(마지막 Image 47521086107, 운영 점검 1101건 실패 0, 방문자 폰·PC 확인 문제 0): 가나 설명 장 해요체·소리 먼저 안내 고침, 첫 화면을 진도로 다음 할 것부터(설치 안내는 폰 브라우저에서만·닫기 기억, `src/lib/shell/install-hint.ts`), 가나 레슨 "입력" 단계(로마자, `src/lib/kana/typing.ts`), 이어 듣기(기기 사이, 상태 문서 `player-resume`, `src/lib/player/resume*.ts`, 첫 화면 카드), 빠르게 쓰기 드릴(`/kana/drill`, `src/lib/kana/drill.ts`), 활동 기록(`activity_events` 표·`POST /api/activity`, `pnpm progress:pull`이 받음)과 통계 `/stats`(`src/lib/stats/`). e2e 포트는 `E2E_PORT_BASE`로 옮길 수 있다(작업 트리끼리 부딪힘 방지). 이어서 사이트 화면 글을 해요체로 통일하고 통계 빈 칸 안내를 고쳐 배포했다(12-05 22시 17분, 운영 점검 실패 0, 운영 화면 합니다체 0 — 일무따 지도의 교재 강 제목 번역만 남김).
- 다음 이어갈 지점(12-05 밤, 돌고 있는 일·작업 트리 없음): 사용자가 가나 25일 과정을 12월에 시작하기로 했으나 12-09까지 드릴·가나 기록이 없다고 했다(사용자 말). 기록이 쌓인 뒤(reminders 2027-01-12) `pnpm progress:pull`로 활동 기록(activity_events)을 받아 하루 짐·틀린 글자·드릴 목표 시간(`src/lib/kana/drill.ts` baseTargetMs, 첫 어림값)·입력 힌트 줄이는 속도를 보고 조정한다. 책상 기다림(DB 백업 방식 등)은 사용자 답이 오면 잇는다.
- 마지막 배포 531c059(12-05 20시 30분, 운영 점검 1101건 실패 0, 뒤이어 규칙 문서 커밋 cce2637). 운영에서 방문자로 폰·PC 확인 15개 판정 통과·문제 0(스크립트 scratchpad `postdeploy/release-1205.ts`, git 밖). 12-04~05에 들어간 것:
  - 기대 일정(0530ab3, 12-04 배포): 일무따·일문따·가나를 날마다 고르게 나눈 날짜와 빠름·지연, `src/lib/today/schedule.ts` `PLANS`.
  - 가나 25일 과정(`src/lib/kana/lessons.ts` d01~d25, 일무따 강의와 하루씩 나란히)과 잊지 않게 보강(주간 점검·헷갈리는 짝·소리 듣고 쓰기·낱말 놀이·강 화면 가나 읽기·오늘 할 것 흐름).
  - 강의 재생 기록: 줄을 청취 회차로 묶어 끝까지 들은 횟수·누적 시간·최근 회차(`src/lib/listening/`), 강·과 화면 칸, 60강 지도 "n번". lectureDone·기대 일정·버즈도 같은 회차 규칙.
  - 버즈챌린지 화면 `/buzz`(`src/lib/buzz/`): 1분기 일무따 60강·2분기 일문따 56과, 기준은 강의 완료, 달 목표는 누적 마감(1/31까지 1~18강 등, 미리 끝낸 것 인정, 마감 지난 것만 실패 색). 월말 시험은 챌린지와 별도.
  - 일문따 2분기 달 나눔을 책 60일 일정 기준 1~24·25~45·46~56과로(f542b62, 시험 범위 months.ts도 PLANS를 읽음).
- 12-05 정한 것(노트 `언어 학습 로드맵.md`에도 적음): 버즈 기준 강의 완료·누적 마감, 문장 3개 쓰기는 연습일 뿐. 사이트 변경은 시험·앱 확인 통과하면 묻지 않고 올린다. 학습 추천은 제2언어 습득 연구 기준을 먼저 세운다(docs/standing-rules.md). 사용자가 가나 25일 과정을 여건에 맞춰 12월에 시작하기로 함. 2028 언어는 2027-11-01에 다시 정함(비서 reminders).
- 12-03 배포 7301678(12-03 22시 40분, 운영 점검 1101건 실패 0). 일무따 종이책에만 있던 것을 채웠다: 특별 부록 17개 화면(`/ilmuta/appendix`, 소리 따라 지금 줄·줄/표 칸 누르면 그 자리, 홈·60강 지도 입구), 45강 6:49 부록 숫자로 가는 길과 돌아오기(6:56), 51·52강 あげる/くれる 정리(세션이 쓴 글·지은 예문·골라 보기, `src/lib/ilmuta/give-receive.ts`)와 강의 속 길(`lecture-asides.ts`). 부록 글은 git 밖 `content/textbook/ilmuta-appendix.json`(rsync함), 숫자 읽기 대조 `pnpm appendix:check`(127줄 문제 0), 앱 확인 지도 `maps/appendix.md`. 운영에서 폰·PC로 17개 항목·재생·줄 누르기·45·51·52강 길을 확인했다(확인 스크립트 scratchpad, git 밖). 배포 뒤 폰에서 정리 제목이 위 재생기에 가리던 것을 찾아 고쳤다(7301678).
- 12-02 배포 b2d0d30(운영 점검 1101건 실패 0). 교정 파일 412개도 rsync함(서버 쪽이 더 새 파일 0, 올린 뒤 차이 0). 운영 화면 확인: 가나 써 보기 12글자 폰·PC 바른 획 통과·직선 막힘, 강의 재생(일무따 3강·일문따 32강), 끊긴 상태 가나 화면.
- 12-02 "새로 남는 거 남기지 말고 완성도 최대" 지시로 이어 고친 것(위 배포로 운영 반영): 써 보기 살짝 굽은 획·탁점 순서(ebc954b·97128a4), verify:app 일문따 강의(`maps/lecture-ilmunta.md`), 칩 규칙·그림 남기기·오타 판정(2d1f5c0~e44d46f), 빠진 그림 58장과 그리지 않는 낱말 표(`src/lib/pictures/no-draw-words.ts`, `pnpm pictures:gaps` 빠짐 0), 짧은 교정 줄·대답 카드·「일본어 (뜻)」 줄 올리기(4fe97a4), '주어진' 표기 오판(494e960), 대답 조각·같은 소리 낱말·한자 어긋난 짝(8340a05~2d415dc). git 밖 교정 파일: 일무따 강사 줄 오타 391줄(6b), 안내 줄 오타 232·한글로 받아 적은 일본어 약 210(6c), 흐린 줄 소리 확인 170줄·강의 한국어 오타 1,085줄(6d). 이어서 읽는 법 소리 확인·여러 번 나누기·한글 원문 낱말 줄(c18a415, docs/transcript-review.md에 꼴), 한자 글자 범위가 한글을 품던 버그(0b291a0, `src/lib/text/scripts.ts` `KANJI_RANGE`), 그 꼴로 교정 파일 62개(6e). 흐림 388→70, 뜻 없음 106→4. 백업 `content/transcripts-review-before-audit6{b,c,d,e}/`.
- 남은 흐린 줄 70은 소리로 확인할 수 없는 줄이다: 고친 글과 다르게 들림 약 42, そう가 さあ로 9, へえ 4, おっす(촉음 빠짐) 5, 과 번호 4, 숫자 줄 6 등. 장음·촉음 차이를 봐주면 올릴 수 있으나 틀린 글을 정답처럼 보일 수 있어 봐주지 않는다(12-02 정함). 27-5는 소리대로 行きます로 고쳤다.
- 12-01 앱 확인 스킬을 들였다(비서 요청 R-20261201-1142-qf): `pnpm verify:app`, `.claude/skills/verify-app/`(기능 지도 셋: 강의 재생·그림 비율·가나 써 보기). 실제 교재로 로컬에 띄워 폰·PC로 조작하고 증거를 git 밖 `.claude/screenshots/verify/<시각>/`에 남긴다. 첫 회차 22개 판정 모두 통과(`2026-12-01T02-56-58`). worktree에서는 `VERIFY_DATA_ROOT=<원래 저장소>`로 교재를 읽는다.
- 12-01 학습자 점검 6차(운영 f0926cf, `docs/audit/2026-12-01-learner-audit-6.md`, git 밖): 5차 고칠 목록 10개 중 7개 고쳐짐·3개 일부. 새 결함 "혼자 쓰기가 획을 직선으로 뭉갠 글자를 통과시킴"은 고쳐 커밋했다(b96efdb 등, 획 모양 거리 `shapeDistance`·`STROKE_RULES.shape`).
- 12-01 점검 6차 고칠 목록도 비서 지시(토큰 여유, 미뤄 둔 일)로 마저 고쳤다: 숫자 뒤 한자 읽기 나눔(0570e7c), 가나 화면 저절로 받아 두기(f75af96, 처음 6.1MB, `maps/kana-offline.md`), 같은 일본어·다른 뜻 카드 고르기(4682d63, 32과 どうぞ). 강사 줄 오타 25줄·빈 뜻 28장은 git 밖 교정 파일(`content/transcripts-review/`, 32개 파일, 새 줄에 `fixedBy: learner-audit-6`)로 고쳤고, 고치기 전 원본 20개는 `content/transcripts-review-before-audit6/`(git 밖)에 있고, 새로 만든 12개는 지우면 원래대로다.
- 화면 동작을 고친 일을 "끝"이라 하기 전에 이 스킬로 확인한다(docs/standing-rules.md). 새 화면 기능은 지도를 더한다.
- docs/plan.md 계획 표의 항목은 모두 끝(학습자 점검 3·5차로 판정). 남은 끝 기준은 실제 안드로이드 폰 확인뿐이다. 12-10 책상 정리로 확인 카드는 내렸다: 사용자가 폰으로 쓰다가 안 되는 것을 말하면 고친다(47·48줄). 같은 날 노래 박자 맞추기 카드도 내렸다(노래 화면이 맞추기 전이면 스스로 안내한다). 가나 ほ·ぽ 소리 카드도 내렸다(받아쓰기로 ほほ·ほん·ぽぽ·ぽん이 お와 구별됨).
- 일본어 계획·자료 일(언어 로드맵의 일본어 부분 포함)은 이 세션이 맡는다(2026-11-30 사용자 요청, study-french에서 옮김).
- 다시 열면: 책상(`~/.local/state/secretary/desk/study-japanese.json`)의 기다림 두 개(DB 백업 방식, 일본어 시작 전 알려 줄 것)부터 본다. 사용자 답이 온 것만 이어 하고, 새 일은 사용자가 시킬 때 한다.
- 학습자 점검 보고서: `docs/audit/2026-11-24-learner-audit*.md`, `docs/audit/2026-11-25-learner-audit-5.md`(보고서·스크린샷 모두 교재 글이 섞여 git 밖, 이 맥에만 있다). 요구를 "끝"으로 볼 때는 이 점검으로 판정한다(docs/standing-rules.md).

## git 밖 데이터(서버에 rsync로 올림, docs/DEPLOY.md)
- `content/textbook/` 교재에서 뽑은 글, `content/transcripts/` 자막(다시 받아 적은 판), `content/transcripts-before-retry/` 옛 자막 사본
- `content/textbook-analysis/ilmuta/` 일무따 1~60강 예문 낱말 분석(docs/textbook-analysis.md)
- `content/transcripts-review/` Claude 교정 자막(강의 전부, 예문은 진행 중)과 `ilmunta/readings/` 일문따 문장 읽기 파일(docs/transcript-review.md)
- `content/songs/` 노래 가사 분석
- 이 폴더들은 `.gitignore`의 `/content/textbook*/`·`/content/transcripts*/`·`/content/songs/`와 pre-commit `scripts/guard-textbook-files.sh`가 막는다.

## 운영 점검
- 배포 때마다 GitHub Actions `Image` 워크플로의 deploy job 마지막 단계 "운영 점검"이 `pnpm check:prod --wait-sha <커밋>`을 돈다. 새 커밋이 `/api/version`에 뜰 때까지 기다린 뒤 모든 강 화면·교재 미디어(화면에서 뽑은 전부)·자막 표본·노래 접근을 GET으로 확인하고, 실패가 있으면 워크플로가 실패로 보인다.
- 결과 보는 곳: `gh run list -R ybbarng/study-japanese --workflow image.yml` → `gh run view <id> --log | grep -E '확인 [0-9]+건|실패'`.
- 로컬에서 자막까지 전부 보려면 `pnpm check:prod`(로컬 `content/`가 있으면 자막 전부·부록 오디오를 합친다).
- 이 점검은 GET으로 받아지는지만 본다. 재생 위치가 늘어나는지·자막이 따라가는지 같은 화면 동작은 배포 뒤 브라우저로 따로 본다(docs/standing-rules.md "운영에서 직접 확인한다").
- 자막·카드 비율: `CONTENT_DIR=<content> pnpm context:report`(`--items`, `--no-text`, `--no-review`).

## 남은 작은 것
- 써 보기: 휨이 칸 4% 아래인 거의 곧은 획(イ 첫 획 등)은 직선이어도 통과한다(손떨림과 구별 안 됨).
- 연습 문제 카드 4장(10-5 #32, 60-5 #32, 38-5 #14, 39-5 #7)은 틀린 대로다. 기준을 엄격하게 하면 맞던 카드 수십 장이 빠져 되돌렸다.
- 「じゃあ」 9줄·「うっす」 1줄은 소책자 표기가 아니라 들리는 소리대로 올렸다.

## 사용자가 할 일·정할 일(책상에도 있음)
- 노래 네 곡 가사 시각 맞추기(`/songs/<곡>/sync`)
- 안드로이드 폰에서 설치·화면 끈 채 재생·녹음·오프라인
- 안드로이드 확인에 가나 써 보기 채점이 너무 엄격·너그럽지 않은지도 포함(고칠 곳: `src/lib/writing`의 `STROKE_RULES`)
- 가나 ほ·ぽ 소리 듣기
- 12월 안에 알려 줄 것 두 가지(2027-01-01 일본어 시작 전, 언어 로드맵 노트 `~/personal/notes/언어/언어 학습 로드맵.md` 12월 할 일): ① 일본어 자막으로 볼 애니·드라마 몇 개 → 작품별 자막 볼 곳을 노트에 정리 ② 회사 일본어 스터디 그룹이 있는지·언제 시작하는지 → 로드맵·1분기 계획에 반영. 11-30 study-french 세션에서 옮겨 옴.
- 정할 것: 학습 기록 DB 백업 방식(권함: 배포 전 사본 + 하루 한 번 날짜별 사본 14일치). 정하면 비서를 거쳐 servers 세션에 요청하고 사본이 생기는지 확인한다.
- 2026-11-25에 정한 것(docs/standing-rules.md·docs/security.md에 기록): 방문자에게 학습 기록 보여도 됨, 로그아웃 단추 없음, 폰 웹 글꼴 유지, KanjiVG 들임, 그림은 직접 그림, 원문 없는 글 줄별 뜻 공개.

## 나중에 할 수 있는 일(시키지 않음)
- 한자 써 보기: KanjiVG 한자 전체를 넣고 화면은 필요한 글자만 받는다(docs/writing-practice.md).
- 다른 문자(키릴·태국·베트남어 부호)는 같은 쓰기 부품에 획 데이터만 바꿔 끼운다. 다른 언어 세션에서 쓸 수 있다.
