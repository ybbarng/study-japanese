# 통계 화면과 활동 기록 (`--flows stats`)

조작 코드: `scripts/verify/flows/stats.ts` `statsFlow`(판정 이름 `stats`)
계산: `src/lib/stats/`(공부 시간 갈래 `time.ts`, 달력·이어서 한 날·주별 `calendar.ts`, 정답률·약점 `answers.ts`, 강의 `lectures.ts`, 가나 `kana.ts`, 단계 시간 `steps.ts`, 서버 값 모으기 `server-data.ts`)
기록: 활동 기록 표 `activity_events`(`src/lib/store/activity.ts`, 받는 곳 `POST /api/activity` 관리자만), 남기는 곳 `src/lib/activity/record.ts`·`src/components/activity/`

## 규칙
- 활동 기록은 관리자(암호로 들어온 사람)의 것만 남긴다. 방문자는 보내지도 폰에 쌓지도 않는다(들은 기록과 같다). 통계 화면은 방문자에게도 같은 기록을 보인다
- 화면에 머문 시간은 보이는 동안만(visibilitychange). 숨기거나 대상이 바뀌면 이어 보인 구간 하나가 한 줄(`at`, `ms`), 2초 안 되면 버린다
- 공부 시간은 듣기(들은 기록 줄)와 공부 화면(가나·일무따·일문따·노래 주소) 시간을 겹치지 않게 합친다. 강의를 틀어 둔 채 강 화면을 본 시간은 듣기로 한 번만. 날·시간대·요일은 한국 시각
- 문제 답의 걸린 시간은 앞 답(또는 화면·단계에 들어온 때)부터. 1분 넘으면 비운다
- 교재 글은 보내지 않는다(item은 카드 id·문제 열쇠·강 번호, data는 짧은 숫자)

## 사용자 눈으로 가는 길
1. 입구: 첫 화면 도구 "통계"(버즈챌린지와 함께 두 칸 너비), PC 왼쪽 탐색 "통계"(計)
2. 위: 요약 네 칸(모두 공부한 시간, 이어서 공부한 날·가장 길게, 공부한 날 수, 끝까지 들은 강의), 버즈챌린지 한 줄(누르면 `/buzz`)
3. 공부한 날 달력(폰 26주, PC 52주, 칸에 마우스를 올리면 날짜·시간), 주별 공부 시간(12주, 갈래별로 쌓음, 막대 위 분), 언제 공부하나(0~23시, 출퇴근 띠, 요일)
4. 일무따·일문따 강의(누적 시간·회분·끝까지 들은 강 수·많이 들은 강 다섯), 가나(익힌 글자/219와 상자 단계 막대, 자주 틀린 글자, 헷갈린 짝, 주별 정답률·속도, 주간 점검, 레슨 단계 시간), 일무따 강 화면(확인 문제 정답률·약한 문제 종류·구역 시간·쓴 문장), 일문따(드릴 정답률·약한 활용·월말 시험)
5. 기록이 없는 칸은 점선 안내 글

## 조작법(실제 선택자)
- 카드 `[data-stats-card="calendar|weeks|hours|lectures-ilmuta|lectures-ilmunta|kana|ilmuta-activity|ilmunta-activity"]`
- 숫자 `[data-stat="kana-answers"]`, `[data-stat="total-time"]`, `[data-stat="streak"]` 등
- 달력 칸 `svg:visible rect[data-day="YYYY-MM-DD"]`(`data-level` 0~4)
- 구역 시간 `[data-step-list="ilmuta"] [data-step="<구역>"]`(`data-step-ms`), 강의 순위 `[data-lecture-rank] li`
- 강 화면 구역 옮기기 `nav[aria-label="학습 단계"] [data-step]`, 숨기기는 `document.visibilityState`를 hidden으로 바꾸고 visibilitychange를 보낸다

## 끝 상태(판정)
- 일무따 1강 첫 구역을 2.6초 보고 둘째 구역으로 가면, 숨길 때 `/api/activity`가 200이고 export에 `L1:<첫 구역>` 줄이 2초 넘게 있다
- 오늘 8시대 출근길 화면 시간(가나 20분·강 화면 15분)과 가나 답 10개·확인 문제 답 4개를 넣으면: 카드 여덟 개, `kana-answers`가 export의 가나 답 수와 같고, 오늘 칸이 셋째 단계 이상, "가장 많이 한 때 8시대", 구역 시간 줄, 강의 순위(앞 흐름이 넣은 강의)가 보이고 옆으로 넘치지 않는다
- 방문자 화면의 가나 문제 수가 관리자 화면과 같다
- 카드 그림 넷(주별·일무따 강의·가나·강 화면)을 직접 열어 겹침·잘림·빈 칸을 본다

## 걸리는 점
- 다른 흐름(버즈·재생 기록) 뒤에 돌아 그 흐름이 넣은 들은 기록이 강의 순위·시간에 보인다. 흐름을 이 하나만 돌리면 강의 순위가 비어 판정이 실패한다(`--flows buzz,listen-history,stats`처럼 함께)
- 폰 다음 PC 차례에서는 같은 clientId라 넣은 줄이 다시 들어가지 않고, 화면 조작 줄만 하나 더 생긴다
- 통계 화면은 지금 시각(`Date.now()`)으로 계산한다. `?now=`는 받지 않는다
