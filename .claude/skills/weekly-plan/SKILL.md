---
name: weekly-plan
description: 주간업무 정리 비서. 구글 캘린더의 이번 주·다음 주 일정과 상담일지 기록을 읽어 "이번 주 한 일·다음 주 계획·밀린 일지" 주간업무 초안을 만들고 구글 문서로 올린다. "주간업무 정리해줘", "이번 주 업무 정리", 금요일 예약 실행, 또는 "주간업무 확정"(사례관리자가 고친 초안 확정)일 때 쓴다.
---

# 주간업무 정리 비서 (weekly-plan)

먼저 `CLAUDE.md`의 개인정보 규칙을 지킨다. 이 비서는 일정만 다루고 상담 내용은 읽지 않는다.
두 가지 모드가 있다. 요청에 "확정"이 있으면 **B. 확정**, 아니면 **A. 초안 만들기**.

## A. 초안 만들기

1. **날짜와 설정**
   - `node scripts/log.mjs week` → `thisWeek`, `nextWeek`, `lastWeek`를 쓴다. 날짜를 직접 계산하지 않는다.
   - `config/office.json`을 읽는다: `사례관리자`, `구분코드_형식`, `캘린더.캘린더ID`, `캘린더.상담_표시`, `주간업무.양식_문서ID`, `주간업무.저장_폴더ID`.
   - `node scripts/log.mjs add --skill weekly-plan --event start --week <thisWeek.from>`

2. **캘린더 읽기 (W1)**
   - 구글 캘린더 `list_events`로 `thisWeek.from`T00:00:00 ~ `thisWeek.to`T23:59:59, `nextWeek` 같은 범위를 각각 읽는다(`calendarId`는 설정값, `orderBy: startTime`).
   - 캘린더 도구가 없거나 실패하면 `--event failed --reason "캘린더 연결 실패"`를 남기고 멈춘다. 일정을 지어내지 않는다.
   - 일정마다 구분을 붙인다: 상담 / 사례관리 / 회의 / 행정 / 교육 / 외부 / 기타. 제목에 `상담_표시`(기본 `[상담]`)가 있으면 상담이다.
   - 취소된 일정, 종일 휴가는 "한 일"에서 빼고 비고에만 적는다.

3. **상담 일정과 밀린 일지 (W3)**
   - 상담 일정 제목에서 `구분코드_형식`에 맞는 코드를 찾는다.
   - `node scripts/log.mjs done --from <thisWeek.from> --to <thisWeek.to>` 결과와 (코드, 상담일)로 맞춘다.
     - `확정` 또는 `시스템 입력 완료` → 일지 끝남
     - `초안만 있음`·`작성 중` → 밀린 일지(상태 그대로 적기)
     - 기록이 없음 → 밀린 일지(일지 없음)
   - 오늘 이후의 상담은 밀린 일지로 세지 않는다.
   - **코드가 없는 상담 일정**은 제목을 옮기지 말고 "코드 없는 상담 일정: 12/9(화) 14:00"처럼 날짜·시각만 적고, 캘린더 제목을 코드로 바꿔 달라고 확인 필요에 남긴다. 제목에 실명·전화번호가 보여도 초안에 옮기지 않는다.

4. **지난주 문서 (W5, 있으면)**
   - 구글 드라이브 `search_files`로 제목에 `주간업무_<lastWeek.from>`이 들어간 문서를 찾고 `read_file_content`로 "다음 주 계획"을 읽는다(없으면 `drafts/주간업무_<lastWeek.from>_초안.md`).
   - 지난주 계획 중 이번 주 캘린더에 없는 일은 "미룬 일 후보"로 적는다. 확실하지 않으면 "확인 필요"를 붙인다.

5. **한글 양식이 연결돼 있으면**: `config/connections.json`의 `templates`에 `skill`이 `weekly-plan`인 양식이 있으면, 아래 초안과 함께 `form-fill` 절차로 그 양식도 채워 `output/`에 저장하고 경로를 보고한다.

6. **초안 쓰기 (W2)**
   - `주간업무.양식_문서ID`가 있으면 그 문서를 `read_file_content`로 읽고 그 항목 순서와 말투를 따른다. 없으면 이 폴더의 `template.md`를 따른다.
   - 캘린더에 있는 사실만 쓴다. 내용을 부풀리거나 성과를 지어내지 않는다.
   - `drafts/주간업무_<thisWeek.from>_초안.md`로 저장한다.
   - `node scripts/pii-check.mjs drafts/주간업무_<thisWeek.from>_초안.md`가 1을 내면 해당 줄을 고친 뒤 다시 검사한다.

7. **구글 문서로 올리기**
   - 구글 드라이브 `create_file`: `title` = `주간업무_<thisWeek.from> (초안)`, `textContent` = 초안 내용, `contentMimeType` = `text/markdown`, `저장_폴더ID`가 있으면 `parentId`로 쓴다. 공유(`share_file`)는 하지 않는다.
   - 올리기에 실패해도 로컬 초안은 남아 있으니 `failed --reason "구글 문서 올리기 실패"`만 남기고 8로 간다.

8. **기록과 보고**
   - `node scripts/log.mjs add --skill weekly-plan --event draft --week <thisWeek.from> --missing <밀린 일지 건수>`
   - 마지막 답변은 다섯 줄 안으로: 문서 링크(또는 로컬 파일), 한 일 N건, 다음 주 계획 N건, 상담 N건 중 밀린 일지 N건, 확인 필요 N건. 일정 제목을 길게 늘어놓지 않는다.

## B. 확정

사례관리자가 "주간업무 확정"이라고 하면:

1. `node scripts/log.mjs week`로 이번 주를 정한다(다른 주를 말하면 그 주).
2. 구글 문서 `주간업무_<주 시작일> (초안)`을 `read_file_content`로 읽어 `drafts/주간업무_<주 시작일>_확정.md`로 저장한다(구글 문서가 없으면 사례관리자가 고친 로컬 초안을 쓴다).
3. `node scripts/log.mjs ratio drafts/주간업무_<주>_초안.md drafts/주간업무_<주>_확정.md` → 수정 비율.
4. `node scripts/log.mjs add --skill weekly-plan --event confirmed --week <주 시작일> --editRatio <수정 비율>`
5. 문서 제목의 "(초안)"은 사례관리자가 직접 지우도록 안내한다.

## 하지 말 것

- 상담일지 내용, `inbox/`·`drafts/`의 상담 파일을 읽지 않는다(필요한 건 `log.mjs done`의 상태뿐).
- 캘린더 일정을 만들거나 고치거나 지우지 않는다.
- 문서를 다른 사람에게 공유하거나 메일로 보내지 않는다.
