# 낱말 그림 붙은 비율 (`--flows pictures`, PC에서만)

조작 코드: `scripts/verify/flows/lecture.ts` `picturesFlow`. 그림 규칙: `docs/pictures.md`

## 사용자 눈으로 가는 길
1. 강의를 들으면 "지금 하는 말" 칸의 낱말 칩 앞에 그림이 붙는다(자막 카드 낱말)
2. 강 화면 "4. 회화" 단계 아래 "회화에 나온 낱말" 목록의 낱말 카드 위에 그림이 붙는다

## 조작법(실제 선택자)
- 자막 카드 낱말: `GET /api/transcripts/ilmuta/L<두 자리>`의 `cards[*].words[*]`에서 `ja`와 `picture`(그린 그림)·`emoji`(그림 문자)·없음을 읽는다. 화면 칩(`[data-word-chip]`)이 그리는 값과 같다
- 회화 낱말: `/ilmuta/<강>?step=conversation` → `getByRole("heading", { name: "회화에 나온 낱말" })`의 가장 가까운 `section`(`xpath=ancestor::section[1]`) 안 `li[data-word]`마다 낱말(`data-word`)과 `img[src*="/pictures/words/"]`(그림), `span[aria-hidden]`(그림 문자), 없음
- 그림이 없는 낱말은 그리지 않는 표(`src/lib/pictures/no-draw-words.ts`)에 있으면 "그리지 않음"으로 분모에서 뺀다(`judge.ts` `shownStatus`, `drawCoverage`)
- 구역 그림: `section.screenshot()`

## 끝 상태(판정)
- 두 곳 모두 낱말이 1개 넘고, **그릴 대상**(그리지 않는 낱말을 뺀 것) 중 그림이나 그림 문자가 붙은 비율이 `--min-picture-rate`(기본 0.5) 이상
- 보고에는 수를 그대로 적는다(그린 그림, 그림 문자, 그리지 않음, 빠짐과 빠진 낱말, 그릴 대상 중 비율). "있다"가 아니라 덮은 비율로 말한다(docs/standing-rules.md)

## 걸리는 점
- 인사말·맞장구·문법어·추상어 등은 그리지 않는 표에 있어 분모에서 빠진다. 빠진 낱말이 나오면 그릴 대상인지 판단해 그리거나 표에 갈래와 함께 넣는다(`pnpm pictures:gaps -- --list`).
- 그림 표는 화면이 따로 받아 오므로 `networkidle`까지 기다린 뒤 센다. 바로 세면 0%로 나올 수 있다.
- 강 화면은 단계 구역(`section#step-conversation`)이 제목 구역을 감싸서 `section:has(제목)`은 두 개가 걸린다.
- 한 강만 본다. 전체 비율은 `CONTENT_DIR=content pnpm context:report`의 "그릴 대상 중 그림 붙은 낱말" 열로 따로 본다.
