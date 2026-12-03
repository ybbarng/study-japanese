# 특별 부록 화면과 강의 속 길 (`--flows appendix`)

조작 코드: `scripts/verify/flows/appendix.ts` `appendixFlow`(판정 이름 `appendix`), `lectureAsideFlow`(판정 이름 `lecture-aside`)
데이터: `content/textbook/ilmuta-appendix.json`(git 밖, `VERIFY_DATA_ROOT`의 content). 없으면 "부록 글 파일" 실패.

## 사용자 눈으로 가는 길
1. 로그인 → `/ilmuta/appendix`(60강 지도·홈의 "특별 부록") → 숫자 항목(`/ilmuta/appendix/a03-4`)
2. "부록 오디오 듣기"를 누르면 소리가 흐르고, "지금 줄" 칸(폰은 위에 붙음, PC는 오른쪽 칸)에 지금 들리는 줄의 일본어·읽는 법·뜻이 뜬다
3. 아래 "들리는 차례" 목록의 줄이나 위쪽 표의 칸을 누르면 그 소리부터 듣는다
4. 45강 강의 6:49쯤 "지금 하는 말" 칸에 "부록 숫자 읽기 보기" 길이 뜨고, 누르면 숫자 항목으로 간다. 거기서 "45강 강의로 돌아가기"를 누르면 강의 6:56(416초)부터 이어 듣는다
5. 51강 5:40쯤·52강 3:58쯤 "あげる·くれる 정리 보기" 길이 뜨고, 누르면 그 강 강의 구역의 정리(`#give-receive`)로 굴러간다

## 조작법(실제 선택자)
- 재생: `getByRole("button", { name: /부록 오디오 듣기/ })`
- 지금 줄 칸: `getByRole("region", { name: "지금 줄" })`
- 줄 목록: `getByRole("region", { name: "부록 줄 목록" })` 안 `[data-line="<번호>"] button`(지금 줄은 `aria-current="true"`)
- 표 칸: `[data-grid-line="<줄 번호>"]`(지금 칸은 `aria-current="true"`)
- 강의 재생: `#step-lecture`의 `getByRole("button", { name: /이 강 강의/ })`. 재생기에 다른 오디오가 올라 있으면 재생기 쪽 "강의 듣기" 단추가 없어서 강의 구역 카드를 누른다
- 강의 속 길: `[data-lecture-aside]`(보이는 것 첫째). 돌아오기: `getByRole("button", { name: /45강 강의로 돌아가기/ })`
- 견줄 줄: 부록 글 파일을 직접 읽어(`loadIlmutaAppendix`) 고른다(`judge.ts` `sampleAppendixLines`·`showsLine`·`nearStart`)

## 끝 상태(판정)
- 부록 재생 시작: 20초 안에 `A03-4.mp3`가 `paused=false`, `currentTime>0`
- 재생 위치가 늘어남: 4초 동안 2초 넘게
- 옮긴 자리의 줄이 지금 줄 칸에 보임(3곳): 앞·가운데·끝 쪽 줄 시작 0.4초 뒤로 옮기고 1초 뒤 칸에 그 줄 일본어
- 흘려 들으면 다음 줄로 넘어감: 가운데 줄 끝 0.8초 전에서 흘려 다음 줄 시작 0.6초 뒤 칸에 다음 줄
- 목록 줄을 누르면 그 자리부터: 마지막 수 줄을 눌러 재생 위치가 그 줄 시작 무렵이고 칸도 그 줄
- 표 칸을 누르면 그 소리로: 셋째 칸을 눌러 그 줄 시작 무렵, 칸 강조
- 부록 항목 화면이 모두 열리고 옆으로 넘치지 않음: 17개 항목마다 줄 수가 파일과 같고 `scrollWidth - innerWidth <= 1`
- 45강 409초에 길이 보이고 눌러 `/ilmuta/appendix/a03-4?from=45&t=416`로 감, 돌아오기로 `/ilmuta/45`·`L45.mp3`·415~430초
- 51강 340초·52강 240초에 길이 보이고 눌러 `#give-receive`가 화면에 들어오며 あげる·くれる 글이 있음

## 걸리는 점
- 줄 시작보다 0.15초 앞으로 옮겨 틀므로(`seekPoint`) 화면은 시작 0.25초 전부터 그 줄로 본다(`lineAt`). 판정의 "시작 무렵"은 앞 0.5초~뒤 1.5초
- 두 소리를 이어 읽은 줄(よん・し)은 읽는 법을 `・`로 잇는다. 표 칸에서는 소리마다 한 줄로 쌓인다
- 부록 오디오를 튼 뒤 강 화면에 가면 재생기에는 부록이 남아 있다. 강의는 강의 구역 카드로 튼다
- 51·52강 길은 같은 강 화면 안의 `#give-receive`로 가는 링크다. 다른 화면(펼친 재생기 등)에서 눌러도 그 강 화면으로 간다
