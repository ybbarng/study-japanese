# 강 화면 강의 재생 (`--flows lecture`)

조작 코드: `scripts/verify/flows/lecture.ts` `lectureFlow`

## 사용자 눈으로 가는 길
1. 로그인 → `/ilmuta/<강>?step=lecture`
2. "강의 듣기" 단추(강 카드·재생기 쪽 어느 것이든)를 누른다
3. 재생기 막대가 흐르고, "지금 하는 말" 칸에 지금 들리는 말이 뜬다. 폰은 재생기 아래 좁은 칸, PC는 가운데 큰 칸과 오른쪽 "자막" 목록(지금 줄 강조)
4. 자막 줄을 누르거나 막대를 옮기면 그 자리 말이 뜨고, 그냥 들으면 다음 줄로 넘어간다

## 조작법(실제 선택자)
- 로그인: `getByPlaceholder("암호")` → `getByRole("button", { name: "들어가기" })`
- 재생: `getByRole("button", { name: /강의 듣기/ }).first()`
- 재생 상태·위치: `document.querySelector("audio")`의 `paused`·`currentTime`·`currentSrc`(파일 `L01.mp3` 꼴)
- 자리 옮기기: `audio.currentTime = 초`
- 지금 하는 말 칸: `getByRole("region", { name: "지금 하는 말" }).locator("visible=true").first()`. 글은 `rt`·`rp`(읽는 법)를 뺀 `textContent`
- 견줄 자막: 같은 브라우저 로그인 상태로 `GET /api/transcripts/ilmuta/L<두 자리>`를 받아, 앱의 `transcriptCues`·`cueText`로 화면 글 줄을 만든다(`judge.ts` `shownSegments`)

## 끝 상태(판정)
- 강의 재생 시작: 20초 안에 `paused=false`, `currentTime>0`
- 재생 위치가 늘어남: 5초 기다리는 동안 2.5초 넘게 나아감(소리가 실제로 받아지고 흐른다)
- 옮긴 자리의 자막 줄이 보임(3곳): 일본어 줄 셋(앞·가운데·끝 쪽)으로 옮기고 1.2초 뒤, 칸 글에 그 시각의 줄(지금 줄 또는 붙든 일본어 줄)의 앞 8자가 있다
- 흘려 들으면 다음 줄로 넘어감: 이어지는 두 줄의 앞 줄 끝 1.2초 전으로 옮기고 그냥 들어, 다음 줄 시작 1초 뒤 칸에 다음 줄이 있다
- 강의 자막 받음: 재생 파일이 `L<강>`이고 자막이 비지 않았다. 다른 자막으로 대신 판정하지 않는다

## 걸리는 점
- 강의 자막은 화면이 이미 받아 둔 것을 쓰면 요청이 다시 나가지 않아 응답 엿듣기로는 못 잡는다. 그래서 직접 받는다.
- 받아 적은 글이 깨진 줄은 교정 파일(`content/transcripts-review/`)이나 소책자 글로 바뀌어 뜬다. 날 받아쓰기와 견주면 화면이 맞는데도 틀렸다고 나온다(2026-12-01 실제로 겪음). 꼭 `shownSegments`로 견준다.
- 강의는 한국어 설명이 대부분이라 일본어 줄끼리 이어지는 곳이 없는 강이 있다. 넘어감 확인은 일본어 짝이 없으면 한국어 줄로 한다.
- 줄 시작 0.8초 안에 옮기면 화면이 앞 줄을 붙드는 규칙이 있어 시작보다 1초쯤 뒤로 옮긴다.
- 이 흐름은 칸의 글 내용(`textContent`)만 보므로 글이 잘려 보여도 통과한다. 화면에 끝까지 그려졌는지는 `subtitle-fit` 흐름([subtitle-fit.md](subtitle-fit.md))이 잰다.
- 헤드리스 Chromium은 mp3를 실제로 재생한다. 소리는 나지 않는다.
