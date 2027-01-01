// Apps Script판 주간업무 비서(apps-script/Code.gs)의 순수 함수 검사. 실행: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs를 구글 서비스 없이 불러온다 (최상위에서는 구글 서비스를 부르지 않음)
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8'), ctx);
const gs = (name) => vm.runInContext(name, ctx);

const cfg = { 상담_표시: '[상담]', 구분코드_형식: '^[A-Z]{1,3}-\\d{2,5}$', 사례관리자: '박주임' };
const ev = (date, title, start = '10:00', end = '11:00', allDay = false) => ({ key: `${title}|${date}`, date, title, start, end, allDay });

test('주 계산과 날짜 표시', () => {
  const w = gs('weeks_')('2026-12-11');
  assert.deepEqual(JSON.parse(JSON.stringify(w.thisWeek)), { from: '2026-12-07', to: '2026-12-13' });
  assert.equal(w.lastWeek.from, '2026-11-30');
  assert.equal(gs('dayLabel_')('2026-12-08'), '12/8(화)');
});

test('구분 코드 찾기와 일정 구분', () => {
  const findCode = gs('findCode_');
  assert.equal(findCode('[상담] C-012 가정방문', cfg.구분코드_형식), 'C-012');
  assert.equal(findCode('[상담] 홍길동 가정방문', cfg.구분코드_형식), '');
  assert.equal(findCode('[상담] XC-0123', cfg.구분코드_형식), 'XC-0123');
  const classify = gs('classify_');
  assert.equal(classify('[상담] C-012', '[상담]'), '상담');
  assert.equal(classify('통합사례회의', '[상담]'), '사례관리');
  assert.equal(classify('팀 회의', '[상담]'), '회의');
  assert.equal(classify('연차', '[상담]'), '휴가');
  assert.equal(classify('점심', '[상담]'), '기타');
});

test('상담 일정은 제목을 옮기지 않고, 다른 일정은 개인정보 모양을 가린다', () => {
  const row = gs('eventRow_');
  assert.equal(row(ev('2026-12-08', '[상담] C-012 홍길동 어머님 가정방문'), cfg).text, 'C-012 상담');
  assert.equal(row(ev('2026-12-08', '[상담] 홍길동 가정방문'), cfg).text, '상담(구분 코드 없음)');
  assert.equal(row(ev('2026-12-08', '병원 동행 010-1234-5678'), cfg).text, '병원 동행 [가림]');
  assert.equal(row(ev('2026-12-08', '휴가', '', '', true), cfg).time, '종일');
});

test('밀린 일지: 체크 안 된 지난 상담만', () => {
  const notes = [
    { date: '2026-12-01', time: '10:00', code: 'C-001', done: false },
    { date: '2026-12-08', time: '14:00', code: 'C-012', done: true },
    { date: '2026-12-09', time: '10:00', code: 'C-021', done: false },
    { date: '2026-12-11', time: '16:00', code: 'C-030', done: false },
  ];
  const missing = gs('missing_')(notes, '2026-12-11 15:00');
  assert.deepEqual(missing.map((m) => m.code), ['C-001', 'C-021']);
});

test('지난주 계획 대비 미룬 일', () => {
  const lastPlan = gs('planFromTable_')([
    ['날짜', '시간', '구분', '내용', '비고'],
    ['12/8(월)', '10:00~11:00', '회의', '팀 회의', ''],
    ['12/9(화)', '14:00~15:00', '행정', '예산 정산 보고', ''],
    ['-', '', '', '', ''],
  ]);
  assert.equal(lastPlan.length, 2);
  const done = [{ text: '팀 회의' }, { text: 'C-012 상담' }];
  const deferred = gs('deferred_')(lastPlan, done);
  assert.deepEqual(deferred.map((d) => d.plan), ['12/9(화) 예산 정산 보고']);
});

test('주간업무 내용 만들기', () => {
  const model = gs('buildWeekly_')({
    cfg,
    weeks: gs('weeks_')('2026-12-11'),
    thisEvents: [ev('2026-12-08', '팀 회의'), ev('2026-12-09', '[상담] C-012 가정방문'), ev('2026-12-10', '[상담] 김OO 전화')],
    nextEvents: [ev('2026-12-15', '통합사례회의')],
    notes: [{ date: '2026-12-09', time: '10:00', code: 'C-012', done: false }],
    lastPlan: [],
    nowStr: '2026-12-11 15:00',
  });
  assert.equal(model.title, '주간업무_2026-12-07 (초안)');
  assert.equal(model.done.length, 3);
  assert.equal(model.plan[0].category, '사례관리');
  assert.equal(model.counsel.total, 2);
  assert.equal(model.missing.length, 1);
  assert.ok(model.checks.some((c) => c.includes('구분 코드 없는 상담 일정') && !c.includes('김OO')));
  assert.ok(model.checks.some((c) => c.includes('지난주 주간업무 문서가 없어')));
});

test('AI 응답 정리: 글자만, 길이 제한, 개인정보 가림', () => {
  const clean = gs('cleanList_');
  assert.equal(clean('문자열', 5).length, 0);
  const out = clean(['팀 회의 참석', 42, { plan: '정산', note: '미룸' }, '연락처 010-1234-5678', 'x'.repeat(300)], 4);
  assert.equal(out.length, 4);
  assert.equal(out[1], '정산 — 미룸');
  assert.equal(out[2], '연락처 [가림]');
  assert.equal(out[3].length, 200);
});

test('수정 비율', () => {
  const ratio = gs('editRatio_');
  assert.equal(ratio('가 나 다 라', '가 나 다 라'), 0);
  assert.equal(ratio('가 나 다 라', '가 나 다 마'), 0.25);
});

test('미룬 일에도 개인정보 모양을 가리고, 전화번호 규칙은 스크립트와 같다', () => {
  const [d] = gs('deferred_')([{ day: '12/9(화)', text: '어르신 010-1234-5678 전화' }], []);
  assert.equal(d.plan, '12/9(화) 어르신 [가림] 전화');
  const rule = (file, type) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').split(/\r?\n/).find((l) => l.includes(`type: '${type}'`)).trim();
  for (const type of ['휴대전화', '전화번호', '주민등록번호']) assert.equal(rule('apps-script/Code.gs', type), rule('scripts/pii-check.mjs', type));
});
