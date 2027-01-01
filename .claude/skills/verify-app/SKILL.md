---
name: verify-app
description: study-japanese 앱을 로컬에 실제 교재로 띄워 사람처럼 조작하고 그림·로그 증거를 남겨 화면 동작을 확인한다. 강 화면·재생기·자막·그림·가나 써 보기를 고친 뒤, 기능을 "끝났다"·"됐다"고 말하기 전에, 배포 전 확인, "앱 확인", "화면 확인", "실제로 돌려 봐", "/verify-app" 요청에 쓴다. 운영 서버·운영 DB는 쓰지 않는다.
---

# 앱 확인(verify-app)

"끝났다"고 말하기 전에 실제 교재·실제 브라우저로 학습자가 보는 화면 동작을 돌려 보고, 증거 그림을 직접 열어 본다.
까닭: 11-24에 오디오 404와 그림 30%를 "끝"으로 넘겼고, 가짜 교재 E2E와 GET만 하는 점검으로는 잡지 못했다.

## 무엇이 무엇을 보나(겹치지 않게)

| 도구 | 보는 것 | 못 보는 것 |
| --- | --- | --- |
| `pnpm test:e2e` | 가짜 교재로 핵심 흐름 규칙(로그인·기록·오프라인·반복) | 실제 교재 데이터, 실제 자막 짝짓기, 그림 비율 |
| `pnpm check:prod` | 운영이 모든 화면·미디어·자막을 GET으로 내주는지 | 재생이 흐르는지, 자막이 따라가는지, 채점 |
| **이 스킬** | 실제 교재로 재생 위치·자막 따라감·써 보기 채점·그림 붙은 비율, 폰(412px)·PC(1440px) | 운영 서버 상태(배포 뒤엔 `check:prod`), 실제 안드로이드 폰(사람 확인) |

## 돌리는 법

```sh
pnpm verify:app                        # 빌드 → 띄우기 → 기능 전부(두 책 강의 포함) → 정리(4분쯤)
pnpm verify:app --no-build             # 방금 빌드했으면
pnpm verify:app --flows lecture --lesson 12 --views desktop
pnpm verify:app --flows lecture --book ilmunta --lesson 5
pnpm verify:app --flows pictures --lesson 30 --min-picture-rate 0.5
```

- `--flows`: `lecture`(재생·자막), `steady`(문장 표시가 튀지 않음·몇 번째 파일·다음 파일로 이어짐·강 끝 안내), `notes`(듣는 동안 짚는 교재 글·자막이 소리와 맞는지, `--all-lessons`면 두 책 전부), `subtitle-fit`(실제 자막에서 가장 긴 줄이 폰·PC에서 잘리지 않는지), `pictures`(그림 비율, PC에서만), `kana-write`(써 보기), `kana-offline`(가나 받아 두기·끊긴 채 열기), `kana-retention`(25일 과정 하루 레슨·오늘 할 것·주간 점검·헷갈리는 짝·받아쓰기·강 화면 가나 읽기), `kana-drill`(빠르게 쓰기: 배운 글자 범위, 자판 60초 판, 손 쓰기 한 문제, 실제 가나 소리, 레슨 끝 범위), `appendix`(특별 부록 화면과 45·51·52강 강의 속 길, 판정 이름 `appendix`·`lecture-aside`), `schedule`(기대 일정과 빠름·지연, 날짜는 `?now=`·clock으로), `buzz`(버즈챌린지 두 분기 화면, 날짜는 `?now=`로), `listen-history`(강 화면·지도·과 화면의 재생 기록), `resume`(이어 듣기: 다른 기기에서 멈춘 자리부터, 처음부터, 끝까지 들으면 지움, 방문자), `stats`(활동 기록이 쌓이는지와 통계 화면, 버즈·재생 기록 흐름 뒤에 돈다). 쉼표로 여럿.
- `--book`: 강의 흐름을 돌릴 책. `ilmuta`(일무따 강), `ilmunta`(일문따 과), 기본은 둘 다(`ilmuta,ilmunta`). 판정 이름은 일무따 `lecture`, 일문따 `lecture-ilmunta`. `pictures`는 일무따만 본다.
- `--lesson`: 일무따 강·일문따 과 번호(기본 1, 두 책에 같이 쓴다). 고친 기능이 특정 강·과에 걸리면 그 번호로 돌린다.
- 끝 코드 0이면 판정 전부 통과, 1이면 실패가 있거나 정리 뒤 증거가 사라졌거나 서버가 남았다.
- 처음 돌릴 때 브라우저가 없다고 하면 `pnpm exec playwright install chromium`.
- git worktree에서 돌릴 때: 실제 교재(content/·media/)는 git 밖이라 worktree에 없다. 복사·링크하지 말고 `VERIFY_DATA_ROOT=<원래 저장소> pnpm verify:app …`로 원래 저장소의 폴더를 읽기만 하게 가리킨다. 빌드·증거 폴더는 worktree 쪽에 생긴다.

## 스크립트가 하는 일(scripts/verify/)

1. **띄우기 전 읽기 전용 점검**(`instance.ts` `preflight`): `content/textbook/ilmuta.json`·`ilmunta.json`, `content/transcripts/ilmuta/`·`ilmunta/`, `media/ilmuta`·`media/ilmunta`, `media/kana`가 있는지. 없으면 띄우지 않는다(docs/DEPLOY.md의 git 밖 데이터).
2. **이 인스턴스를 조작해도 되는지**: 3490~3499에서 빈 포트를 고르고(남이 쓰는 포트는 건드리지 않음), 주소가 127.0.0.1이 아니면 멈춘다. 학습 기록 DB는 `data/study.db`(운영에서 받은 것)가 아니라 매번 새 임시 폴더. 암호는 `.env.local`을 읽지 않고 띄울 때마다 새로 만든다. 브라우저는 로컬 밖 요청을 막고 `events.jsonl`에 `blocked`로 적는다.
3. **띄우기와 준비 신호**: `next start --hostname 127.0.0.1`(자기 프로세스 묶음), `/login`이 200을 주면 준비됨. 60초 넘으면 실패.
4. **조작**: 기능 지도(아래)의 길을 실제 선택자로 따라간다.
5. **증거**: `.claude/screenshots/verify/<시각>/`(git 밖). `report.md`(판정 표·그림 링크·정리 기록), `summary.json`, `*.png`, `events.jsonl`(콘솔 오류·미디어/API 응답 상태·칸 글·판정), `server.log`, `build.log`. 교재 글이 찍히므로 git에 넣지 않는다.
6. **정리**: 띄울 때 받은 프로세스 묶음과 임시 DB 폴더만 지운다. 끈 뒤 주소가 답하지 않는지 확인하고, 증거 폴더에 보고서·그림이 남았는지 다시 본다. 사라졌으면 실패다.

## 돌린 뒤 할 일

- `report.md`를 열고, **실패 줄과 고친 화면의 그림을 Read로 직접 본다.** "통과"여도 그림이 이상하면(빈 칸, 겹침, 잘림) 그것을 실패로 다룬다.
- 보고에는 판정 수·실패 수·증거 폴더 경로·본 그림을 적는다. 교재 글은 옮기지 않는다.
- 실패가 판정 잘못(화면은 맞음)이면 판정을 고치고 `scripts/verify/judge.test.ts`에 그 경우를 더한다. 화면 잘못이면 고치고 다시 돌린다.

## 기능 지도

기능마다 사용자 눈으로 가는 길, 조작법(선택자), 끝 상태, 걸리는 점을 적는다. 화면을 고쳐 선택자나 문구가 바뀌면 지도와 `scripts/verify/flows/`를 함께 고친다.

- [maps/lecture.md](maps/lecture.md) 일무따 강 화면 강의 재생: 재생 위치, 지금 하는 말 칸이 재생을 따라감
- [maps/lecture-ilmunta.md](maps/lecture-ilmunta.md) 일문따 과 화면 강의 재생: 같은 판정을 과의 첫 강의(`L<과>-01`)로
- [maps/steady.md](maps/steady.md) 이어서 듣기: 지금 문장이 되돌아가지 않음, 몇 번째 파일인지, 다음 파일로 이어짐, 강 끝 안내
- [maps/notes.md](maps/notes.md) 듣는 동안 짚는 교재 글: 단어·문형·회화 강조와 따라 굴리기, 회화 몇째 바퀴, 자막 목록. `--all-lessons`로 두 책 전수
- [maps/subtitle-fit.md](maps/subtitle-fit.md) 자막이 잘리지 않음: 실제 자막에서 가장 긴 순간마다 글자가 화면에 다 그려졌는지, 접힌 재생기에서 읽던 글이 밀리지 않는지
- [maps/pictures.md](maps/pictures.md) 낱말 그림 붙은 비율
- [maps/kana-write.md](maps/kana-write.md) 가나 써 보기 채점
- [maps/kana-offline.md](maps/kana-offline.md) 가나 화면 받아 두기: 저절로 받기, 끊겨도 가나 화면·소리·획 데이터, 받지 않았을 때 안내
- [maps/kana-retention.md](maps/kana-retention.md) 가나 기억 유지: 하루 레슨(실제 강의 낱말 읽기 비율), 오늘 할 것 흐름, 주간 점검·주별 그래프, 헷갈리는 짝, 소리 듣고 쓰기, 강 화면 가나 읽기, 새 화면 받아 두기
- [maps/kana-drill.md](maps/kana-drill.md) 가나 빠르게 쓰기: 배운 글자만 범위, 자판 60초 판(맞힘·틀린 뒤 다시 치기·결과·기록), 실제 가나 소리 파일, 손 쓰기 한 문제, 레슨 끝 "더 해 보기" 범위
- [maps/appendix.md](maps/appendix.md) 특별 부록: 재생 시작, 지금 줄 따라감, 줄·표 칸 누르기, 45강 링크로 부록에 가고 돌아옴, 51·52강 あげる·くれる 정리가 보임
- [maps/buzz.md](maps/buzz.md) 버즈챌린지: `/buzz`가 날짜에 맞는 분기로, 위 칸(분기 탭·달 고르기·사각형·끝낸 수)이 폰 첫 화면에, 사각형 상태·달 판정·목록·진행 그림·분기 요약
- [maps/schedule.md](maps/schedule.md) 기대 일정: 시작 전 안내, 미리 끝낸 강의 빠름·앞섬, 1월 20일 지연·늦음과 요약(일무따 지도·강 화면·첫 화면), 가나 홈 레슨 날짜·상태
- [maps/resume.md](maps/resume.md) 이어 듣기: 멈춘 자리가 서버에 올라가 다른 기기 카드에 `m:ss부터 이어 듣기`, 그 자리 3초 앞부터 시작·"처음부터"로 0초, 끝 무렵까지 들으면 지움, 방문자는 자기 브라우저 안에서만
- [maps/listen-history.md](maps/listen-history.md) 재생 기록: 이어 들은 회차를 한 번으로, 반복 재생은 n번, 잠깐 재생은 따로. 강 화면 칸·지도 "n번"·방문자·일문따 트랙과 과 단위 칸
- [maps/stats.md](maps/stats.md) 통계 화면과 활동 기록: 강 화면 구역 시간이 서버에 쌓임, 요약·달력·시간대·강의 순위·가나·확인 문제 카드, 방문자도 같은 숫자
- [maps/overlap.md](maps/overlap.md) 아래쪽 겹침: 재생 막대·붙박이 줄이 단추·글을 가리지 않음(화면 24개와 레슨 두 날, 폰·PC 높이 둘씩)

새 기능을 지도에 더할 때: `maps/<기능>.md`를 같은 네 칸으로 쓰고, `flows/<기능>.ts`에 조작을 두고 `run.ts`의 `--flows`에 이름을 더한다. 판정 계산은 `judge.ts`의 순수 함수로 떼어 시험한다.
