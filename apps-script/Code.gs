/**
 * 사례관리 비서실 · 주간업무 정리 비서 (Apps Script판)
 *
 * 기관 구글 시트에 붙여 쓰는 스크립트. 구글 캘린더의 이번 주·다음 주 일정을 읽어
 * "이번 주 한 일 · 다음 주 계획 · 밀린 일지 · 미룬 일" 주간업무 초안을 구글 문서로 만든다.
 * 비서는 초안만 만들고, 확정은 사례관리자가 시트 메뉴에서 한다.
 *
 * 개인정보: 상담 일정은 제목을 옮기지 않고 "구분 코드 + 상담"으로만 적는다.
 * Claude AI 요약은 설정에서 켰을 때만 쓰며, 보낼 때도 개인정보 모양은 가린다.
 */

const TZ = 'Asia/Seoul';
const SHEETS = { settings: '설정', notes: '일지현황', docs: '주간문서', log: '실행기록' };
const HEADERS = {
  settings: ['항목', '값', '설명'],
  notes: ['상담일', '시각', '구분 코드', '일지 완료', '일정 키'],
  docs: ['주 시작일', '문서 ID', '문서 주소', '상태', '초안 만든 시각', '초안 내용', '다음 주 계획'],
  log: ['시각', '기능', '결과', '주 시작일', '밀린 일지', '수정 비율', '걸린 시간(분)', '사유', '문서 주소'],
};
const DEFAULT_SETTINGS = [
  ['사례관리자', '', '주간업무 문서의 작성자 칸에 들어갈 이름'],
  ['구분코드_형식', '^[A-Z]{1,3}-\\d{2,5}$', '이용자 구분 코드 규칙(정규식). 기본은 C-012 같은 모양'],
  ['상담_표시', '[상담]', '캘린더 상담 일정 제목 앞에 붙이는 표시. 예: [상담] C-012 가정방문'],
  ['캘린더ID', '', '비우면 내 기본 캘린더'],
  ['저장_폴더ID', '', '주간업무 문서를 둘 드라이브 폴더 ID. 비우면 내 드라이브 첫 화면'],
  ['실행_요일', '금', '자동 실행 요일(월~금). 바꾼 뒤 메뉴에서 자동 실행을 다시 켜세요'],
  ['실행_시각', '15', '자동 실행 시각(0~23시)'],
  ['AI_요약', 'N', 'Y일 때만 Claude API로 한 일 요약·미룬 일 찾기. 일정 제목(개인정보 모양은 가림)이 Anthropic으로 전송됩니다'],
  ['AI_모델', 'claude-sonnet-5-5', 'AI 요약에 쓸 Claude 모델'],
];
const API_KEY_PROP = 'CLAUDE_API_KEY';
const TRIGGER_HANDLER = 'runWeeklyScheduled';
const WEEKDAYS = { 월: 'MONDAY', 화: 'TUESDAY', 수: 'WEDNESDAY', 목: 'THURSDAY', 금: 'FRIDAY' };

// ════════════════════════════════════════════════════════════════
// 메뉴
// ════════════════════════════════════════════════════════════════

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('사례관리 비서실')
    .addItem('처음 설정', 'setup')
    .addSeparator()
    .addItem('이번 주 주간업무 초안 만들기', 'runWeeklyNow')
    .addItem('주간업무 확정', 'confirmWeekly')
    .addSeparator()
    .addItem('자동 실행 켜기', 'enableSchedule')
    .addItem('자동 실행 끄기', 'disableSchedule')
    .addSeparator()
    .addItem('Claude API 키 넣기', 'setApiKey')
    .addItem('Claude API 키 지우기', 'clearApiKey')
    .addToUi();
}

/** 시트 탭과 머리글을 만든다. 이미 있는 값은 덮어쓰지 않는다. */
function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SHEETS).forEach((key) => {
    let sh = ss.getSheetByName(SHEETS[key]);
    if (!sh) sh = ss.insertSheet(SHEETS[key]);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEADERS[key]);
      sh.getRange(1, 1, 1, HEADERS[key].length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });
  // 설정: 없는 항목만 추가
  const settings = ss.getSheetByName(SHEETS.settings);
  const have = settings.getLastRow() > 1
    ? settings.getRange(2, 1, settings.getLastRow() - 1, 1).getValues().map((r) => String(r[0]).trim())
    : [];
  DEFAULT_SETTINGS.filter((row) => have.indexOf(row[0]) < 0).forEach((row) => settings.appendRow(row));
  settings.getRange('B:B').setNumberFormat('@'); // 15 → 숫자, 정규식 → 수식으로 바뀌지 않게 글자로 둔다
  ss.getSheetByName(SHEETS.docs).getRange('A:G').setNumberFormat('@'); // 날짜 글자가 날짜 값으로 바뀌지 않게
  ss.getSheetByName(SHEETS.log).getRange('A:I').setNumberFormat('@');
  ss.getSheetByName(SHEETS.docs).hideColumns(6, 2); // 초안 내용·계획 원본은 숨김
  ss.getSheetByName(SHEETS.notes).hideColumns(5);
  SpreadsheetApp.getUi().alert('설정 탭을 채운 뒤 "이번 주 주간업무 초안 만들기"를 눌러 보세요.');
}

function runWeeklyNow() {
  const ui = SpreadsheetApp.getUi();
  const result = runWeekly_({ interactive: true });
  if (result) ui.alert(result.message);
}

/** 시간 트리거가 부르는 함수 */
function runWeeklyScheduled() {
  runWeekly_({ interactive: false });
}

function setApiKey() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('Claude API 키', 'sk-ant- 로 시작하는 키를 붙여 넣으세요. 이 계정에만 저장되고 시트에는 보이지 않습니다.', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const key = res.getResponseText().trim();
  if (!/^sk-ant-/.test(key)) {
    ui.alert('키 모양이 아닙니다. 저장하지 않았습니다.');
    return;
  }
  PropertiesService.getUserProperties().setProperty(API_KEY_PROP, key);
  ui.alert('저장했습니다. AI 요약을 쓰려면 설정 탭의 AI_요약을 Y로 바꾸세요.');
}

function clearApiKey() {
  PropertiesService.getUserProperties().deleteProperty(API_KEY_PROP);
  SpreadsheetApp.getUi().alert('Claude API 키를 지웠습니다.');
}

function enableSchedule() {
  const cfg = readSettings_();
  const day = WEEKDAYS[String(cfg['실행_요일']).trim()];
  const hour = Number(cfg['실행_시각']);
  const ui = SpreadsheetApp.getUi();
  if (!day || !(hour >= 0 && hour <= 23)) {
    ui.alert('설정 탭의 실행_요일(월~금)과 실행_시각(0~23)을 확인해 주세요.');
    return;
  }
  removeTriggers_();
  ScriptApp.newTrigger(TRIGGER_HANDLER).timeBased().onWeekDay(ScriptApp.WeekDay[day]).atHour(hour).create();
  ui.alert(`자동 실행을 켰습니다: 매주 ${cfg['실행_요일']}요일 ${hour}시 무렵`);
}

function disableSchedule() {
  removeTriggers_();
  SpreadsheetApp.getUi().alert('자동 실행을 껐습니다.');
}

function removeTriggers_() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === TRIGGER_HANDLER)
    .forEach((t) => ScriptApp.deleteTrigger(t));
}

// ════════════════════════════════════════════════════════════════
// 주간업무 초안 만들기
// ════════════════════════════════════════════════════════════════

function runWeekly_(opts) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    if (opts.interactive) SpreadsheetApp.getUi().alert('다른 실행이 진행 중입니다. 잠시 뒤 다시 눌러 주세요.');
    return null;
  }
  const now = new Date();
  const today = fmtDate_(now);
  const wk = weeks_(today);
  try {
    const ss = SpreadsheetApp.getActive();
    const cfg = readSettings_();
    const docsSheet = ss.getSheetByName(SHEETS.docs);
    if (!docsSheet) throw new Error('시트 탭이 없음(처음 설정 필요)');

    // 이번 주 초안이 이미 있으면: 예약 실행은 건너뛰고, 직접 실행은 물어본다
    const existing = findDocRow_(docsSheet, wk.thisWeek.from);
    if (existing) {
      if (!opts.interactive) {
        if (existing.status === '확정' || existing.status === '초안') return null; // 고치던 초안을 밀어내지 않는다
      } else {
        const ui = SpreadsheetApp.getUi();
        const ans = ui.alert(`이번 주 주간업무가 이미 있습니다(${existing.status}). 새 초안을 하나 더 만들까요? 이전 문서는 지우지 않고 '대체됨'으로 표시합니다.`, ui.ButtonSet.YES_NO);
        if (ans !== ui.Button.YES) return null;
      }
    }

    const cal = cfg['캘린더ID'] ? CalendarApp.getCalendarById(cfg['캘린더ID']) : CalendarApp.getDefaultCalendar();
    if (!cal) throw new Error('캘린더를 찾을 수 없음');
    const thisEvents = readEvents_(cal, wk.thisWeek.from, wk.thisWeek.to);
    const nextEvents = readEvents_(cal, wk.nextWeek.from, wk.nextWeek.to);

    const notesSheet = ss.getSheetByName(SHEETS.notes);
    syncNotes_(notesSheet, thisEvents, cfg);
    const notes = readNotes_(notesSheet);
    const lastPlan = readLastPlan_(docsSheet, wk.lastWeek.from);

    const model = buildWeekly_({
      cfg: cfg,
      weeks: wk,
      thisEvents: thisEvents,
      nextEvents: nextEvents,
      notes: notes,
      lastPlan: lastPlan,
      nowStr: fmtDateTime_(now),
    });

    if (String(cfg['AI_요약']).trim().toUpperCase() === 'Y') applyAi_(model, cfg);

    const doc = writeDoc_(model, cfg);
    const url = doc.getUrl();
    const text = DocumentApp.openById(doc.getId()).getBody().getText();
    const row = [wk.thisWeek.from, doc.getId(), url, '초안', fmtDateTime_(now), text, JSON.stringify(model.plan)];
    // 다시 만들면 기록을 남기고 이전 초안은 '대체됨'으로 표시한다
    if (existing && existing.status === '초안') docsSheet.getRange(existing.row, 4).setValue('대체됨');
    docsSheet.appendRow(row);

    logRun_({ action: '초안', result: '성공', week: wk.thisWeek.from, missing: model.missing.length, url: url });
    return {
      url: url,
      message: `주간업무 초안을 만들었습니다.\n\n한 일 ${model.done.length}건 · 다음 주 계획 ${model.plan.length}건\n` +
        `이번 주 상담 ${model.counsel.total}건 · 밀린 일지 ${model.missing.length}건 · 확인 필요 ${model.checks.length}건\n\n${url}`,
    };
  } catch (err) {
    logRun_({ action: '초안', result: '실패', week: wk.thisWeek.from, reason: err.message });
    if (opts.interactive) SpreadsheetApp.getUi().alert('초안을 만들지 못했습니다: ' + err.message);
    return null;
  } finally {
    lock.releaseLock();
  }
}

function readSettings_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS.settings);
  const cfg = {};
  DEFAULT_SETTINGS.forEach((row) => { cfg[row[0]] = row[1]; });
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues().forEach((r) => {
      const key = String(r[0]).trim();
      const value = String(r[1]).trim();
      if (key) cfg[key] = value || cfg[key] || ''; // 칸을 비우면 기본값 (상담_표시가 비면 상담 제목의 이름이 그대로 나간다)
    });
  }
  return cfg;
}

function readEvents_(cal, from, to) {
  const start = kstDate_(from);
  const end = new Date(kstDate_(to).getTime() + 86400000);
  return cal.getEvents(start, end)
    .filter((e) => String(e.getMyStatus()) !== 'NO') // 거절한 일정은 뺀다
    .map((e) => ({
      key: e.getId() + '|' + fmtDate_(e.getStartTime()),
      title: e.getTitle() || '(제목 없음)',
      allDay: e.isAllDayEvent(),
      date: fmtDate_(e.getStartTime()),
      start: e.isAllDayEvent() ? '' : Utilities.formatDate(e.getStartTime(), TZ, 'HH:mm'),
      end: e.isAllDayEvent() ? '' : Utilities.formatDate(e.getEndTime(), TZ, 'HH:mm'),
    }));
}

/** 이번 주 상담 일정(코드 있는 것)을 일지현황에 추가한다. 이미 있는 줄은 그대로 둔다. */
function syncNotes_(sh, events, cfg) {
  const last = sh.getLastRow();
  const keys = last > 1 ? sh.getRange(2, 5, last - 1, 1).getValues().map((r) => String(r[0])) : [];
  const rows = events
    .filter((e) => isCounsel_(e.title, cfg['상담_표시']))
    .map((e) => ({ e: e, code: findCode_(e.title, cfg['구분코드_형식']) }))
    .filter((x) => x.code && keys.indexOf(x.e.key) < 0)
    .map((x) => [x.e.date, x.e.start, x.code, false, x.e.key]);
  if (!rows.length) return;
  // 체크박스 열(4열)은 글자 형식으로 두지 않는다
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, 3).setNumberFormat('@');
  sh.getRange(start, 5, rows.length, 1).setNumberFormat('@');
  sh.getRange(start, 1, rows.length, 5).setValues(rows);
  sh.getRange(start, 4, rows.length, 1).insertCheckboxes();
}

function readNotes_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 4).getValues().map((r) => ({
    date: r[0] instanceof Date ? fmtDate_(r[0]) : String(r[0]),
    time: r[1] instanceof Date ? Utilities.formatDate(r[1], TZ, 'HH:mm') : String(r[1]),
    code: String(r[2]),
    done: r[3] === true,
  }));
}

function findDocRow_(sh, week) {
  const last = sh.getLastRow();
  if (last < 2) return null;
  const values = sh.getRange(2, 1, last - 1, HEADERS.docs.length).getValues();
  for (let i = values.length - 1; i >= 0; i--) {
    const w = values[i][0] instanceof Date ? fmtDate_(values[i][0]) : String(values[i][0]);
    if (w === week) {
      return { row: i + 2, docId: String(values[i][1]), url: String(values[i][2]), status: String(values[i][3]),
        draftAt: values[i][4] instanceof Date ? fmtDateTime_(values[i][4]) : String(values[i][4]), draftText: String(values[i][5]), planJson: String(values[i][6]) };
    }
  }
  return null;
}

/** 지난주 문서의 "다음 주 계획" 표를 읽는다. 문서를 못 열면 만들 때 저장한 원본을 쓴다. */
function readLastPlan_(sh, lastWeekFrom) {
  const row = findDocRow_(sh, lastWeekFrom);
  if (!row) return [];
  try {
    const tables = DocumentApp.openById(row.docId).getBody().getTables();
    if (tables.length >= 2) return planFromTable_(tableValues_(tables[1]));
  } catch (err) {
    // 문서가 지워졌거나 권한이 없으면 아래 원본으로
  }
  try {
    return JSON.parse(row.planJson || '[]');
  } catch (err) {
    return [];
  }
}

function tableValues_(table) {
  const out = [];
  for (let r = 0; r < table.getNumRows(); r++) {
    const row = table.getRow(r);
    const cells = [];
    for (let c = 0; c < row.getNumCells(); c++) cells.push(row.getCell(c).getText().trim());
    out.push(cells);
  }
  return out;
}

// ════════════════════════════════════════════════════════════════
// 순수 함수 (tests/apps-script.test.cjs 로 검사)
// ════════════════════════════════════════════════════════════════

function fmtDate_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function fmtDateTime_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd HH:mm'); }
function kstDate_(s) { return new Date(s + 'T00:00:00+09:00'); }

function addDays_(s, n) {
  const d = new Date(s + 'T00:00:00Z');
  return new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10);
}

/** 주는 월요일에 시작해 일요일에 끝난다. today는 'yyyy-MM-dd' */
function weeks_(today) {
  const day = new Date(today + 'T00:00:00Z').getUTCDay();
  const monday = addDays_(today, -((day + 6) % 7));
  const span = (from) => ({ from: from, to: addDays_(from, 6) });
  return { today: today, lastWeek: span(addDays_(monday, -7)), thisWeek: span(monday), nextWeek: span(addDays_(monday, 7)) };
}

/** '2026-12-08' → '12/8(화)' */
function dayLabel_(s) {
  const d = new Date(s + 'T00:00:00Z');
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'일월화수목금토'[d.getUTCDay()]})`;
}

const PII_RULES = [
  { type: '주민등록번호', re: /(?<!\d)\d{6}\s?-?\s?[1-8]\d{6}(?!\d)/g },
  { type: '휴대전화', re: /(?:(?<!\d)0|\+82[-–.()\s]{0,3}0?)1[016789][-–.)\s]{0,3}\d{3,4}[-–.\s]{0,3}\d{4}(?!\d)/g },
  { type: '전화번호', re: /(?:(?<!\d)0|\+82[-–.()\s]{0,3}0?)(?:2|[3-6][1-5]|70)[-–.)\s]{0,3}\d{3,4}[-–.\s]{0,3}\d{4}(?!\d)/g },
  { type: '이메일', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: '주소', re: /[가-힣]+(?:시|군|구)\s+[가-힣\d]+(?:로|길)\s?\d+/g },
  { type: '도로명주소', re: /[가-힣\d]{2,}(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?=$|[\s,.)]|번길)/g },
  { type: '지번주소', re: /[가-힣\d]+(?:동|리|가)\s?\d{1,5}-\d{1,5}|(?<!\d)\d{1,5}(?:-\d{1,5})?\s?번지/g },
  { type: '아파트 동·호수', re: /(?<!\d)\d{1,4}\s?동\s?\d{1,4}\s?호/g },
];

/** 개인정보 모양을 [가림]으로 바꾼다 */
function maskPii_(text) {
  let out = String(text);
  PII_RULES.forEach((rule) => { out = out.replace(rule.re, '[가림]'); });
  return out;
}

function isCounsel_(title, marker) {
  return !!marker && String(title).indexOf(marker) >= 0;
}

/** 제목에서 구분 코드를 찾는다. 형식은 설정의 정규식(^…$)을 제목 안에서 찾도록 바꿔 쓴다 */
function findCode_(title, pattern) {
  const body = String(pattern || '^[A-Z]{1,3}-\\d{2,5}$').replace(/^\^/, '').replace(/\$$/, '');
  const m = String(title).match(new RegExp('(?<![A-Za-z0-9])(?:' + body + ')(?![0-9])'));
  return m ? m[0] : '';
}

const CATEGORY_WORDS = [
  ['휴가', ['휴가', '연차', '반차', '병가', '공가']],
  ['사례관리', ['사례회의', '사례관리', '통합사례', '슈퍼비전']],
  ['회의', ['회의', '미팅', '협의', '간담회', '위원회']],
  ['교육', ['교육', '연수', '강의', '세미나', '워크숍', '워크샵']],
  ['외부', ['출장', '외근', '방문', '동행', '행사']],
  ['행정', ['결재', '보고', '서류', '정산', '기안', '예산', '마감', '제출']],
];

function classify_(title, marker) {
  if (isCounsel_(title, marker)) return '상담';
  const t = String(title);
  for (let i = 0; i < CATEGORY_WORDS.length; i++) {
    if (CATEGORY_WORDS[i][1].some((w) => t.indexOf(w) >= 0)) return CATEGORY_WORDS[i][0];
  }
  return '기타';
}

/** 일정 한 건 → 표 한 줄. 상담 일정은 제목을 옮기지 않고 코드만 쓴다 */
function eventRow_(e, cfg) {
  const category = classify_(e.title, cfg['상담_표시']);
  let text;
  if (category === '상담') {
    const code = findCode_(e.title, cfg['구분코드_형식']);
    text = code ? `${code} 상담` : '상담(구분 코드 없음)';
  } else {
    text = maskPii_(e.title);
  }
  return {
    date: e.date,
    day: dayLabel_(e.date),
    time: e.allDay ? '종일' : `${e.start}~${e.end}`,
    category: category,
    text: text,
    note: '',
  };
}

const norm_ = (s) => String(s).replace(/\[가림\]|\s|[()[\]·,.\-]/g, '');

/** 지난주 계획 중 이번 주 일정에 없는 것 = 미룬 일 후보 */
function deferred_(lastPlan, doneRows) {
  const done = doneRows.map((r) => norm_(r.text)).filter(Boolean);
  return lastPlan
    .filter((p) => norm_(p.text))
    .filter((p) => !done.some((d) => d.indexOf(norm_(p.text)) >= 0 || norm_(p.text).indexOf(d) >= 0))
    .map((p) => ({ plan: maskPii_(`${p.day ? p.day + ' ' : ''}${p.text}`), note: '이번 주 일정에 없음(확인 필요)' }));
}

/** 표 값([머리글, ...줄]) → 계획 목록. 머리글: 날짜 | 시간 | 구분 | 내용 | 비고 */
function planFromTable_(values) {
  return values.slice(1)
    .map((r) => ({ day: r[0] || '', text: r[3] || '' }))
    .filter((p) => p.text && p.text !== '-');
}

/** 일지 완료 체크가 없고, 상담 시각이 지금보다 앞선 상담 = 밀린 일지 */
function missing_(notes, nowStr) {
  return notes
    .filter((n) => !n.done && n.date && `${n.date} ${n.time || '00:00'}` < nowStr)
    .map((n) => ({ day: dayLabel_(n.date), code: n.code, status: '일지 완료 체크 없음' }));
}

/** 주간업무 문서에 들어갈 내용을 만든다 */
function buildWeekly_(input) {
  const cfg = input.cfg;
  const wk = input.weeks;
  const marker = cfg['상담_표시'];
  const done = input.thisEvents.map((e) => eventRow_(e, cfg));
  const plan = input.nextEvents.map((e) => eventRow_(e, cfg));
  const checks = [];

  const counselThis = input.thisEvents.filter((e) => isCounsel_(e.title, marker));
  const noCode = counselThis.filter((e) => !findCode_(e.title, cfg['구분코드_형식']));
  noCode.forEach((e) => checks.push(`구분 코드 없는 상담 일정: ${dayLabel_(e.date)} ${e.start || '종일'} (캘린더 제목에 코드를 넣어 주세요)`));
  if (!counselThis.length) checks.push(`이번 주 캘린더에 "${marker}" 표시가 붙은 상담 일정이 없습니다`);

  const thisWeekNotes = input.notes.filter((n) => n.date >= wk.thisWeek.from && n.date <= wk.thisWeek.to);
  const missing = missing_(input.notes, input.nowStr);
  const deferred = deferred_(input.lastPlan || [], done);
  if (!input.lastPlan || !input.lastPlan.length) checks.push('지난주 주간업무 문서가 없어 미룬 일은 비교하지 않았습니다');

  return {
    title: `주간업무_${wk.thisWeek.from} (초안)`,
    heading: `주간업무 보고 (${dayLabel_(wk.thisWeek.from)} ~ ${dayLabel_(wk.thisWeek.to)})`,
    author: cfg['사례관리자'] || '(설정 탭에 이름을 넣어 주세요)',
    createdAt: input.nowStr,
    summary: [],
    lastPlanText: (input.lastPlan || []).map((p) => maskPii_(`${p.day} ${p.text}`.trim())),
    done: done,
    plan: plan,
    counsel: {
      total: counselThis.length,
      done: thisWeekNotes.filter((n) => n.done).length,
    },
    missing: missing,
    deferred: deferred,
    checks: checks,
  };
}

/** 수정 비율: 단어 단위 최장 공통 부분열 (0 = 그대로, 1 = 전부 고침) */
function editRatio_(before, after) {
  const words = (t) => String(t).replace(/[|#*`>_~:-]+/g, ' ').split(/\s+/).filter(Boolean);
  const a = words(before);
  const b = words(after);
  if (!a.length && !b.length) return 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return Math.round((1 - (2 * prev[b.length]) / (a.length + b.length)) * 1000) / 1000;
}

/** AI 응답을 믿지 않고 모양을 검사한다: 글자 목록만, 길이 제한, 개인정보 모양 가림 */
function cleanList_(value, max) {
  if (!Array.isArray(value)) return [];
  return value
    .map((v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? [v.plan, v.note].filter(Boolean).join(' — ') : ''))
    .map((v) => maskPii_(String(v).trim()).slice(0, 200))
    .filter(Boolean)
    .slice(0, max);
}

// ════════════════════════════════════════════════════════════════
// Claude AI 요약 (설정 AI_요약 = Y 일 때만)
// ════════════════════════════════════════════════════════════════

function applyAi_(model, cfg) {
  const key = PropertiesService.getUserProperties().getProperty(API_KEY_PROP);
  if (!key) {
    model.checks.push('AI_요약이 Y지만 Claude API 키가 없어 규칙으로만 정리했습니다');
    return;
  }
  const line = (r) => `${r.day} ${r.time} [${r.category}] ${r.text}`;
  const prompt = [
    '이번 주 일정:', model.done.map(line).join('\n') || '(없음)',
    '', '지난주에 세운 다음 주 계획:', (model.lastPlanText || []).join('\n') || '(없음)',
    '', '규칙으로 찾은 미룬 일 후보:', model.deferred.map((d) => d.plan).join('\n') || '(없음)',
  ].join('\n');
  try {
    const out = callClaude_(key, cfg['AI_모델'], prompt);
    model.summary = cleanList_(out.summary, 6);
    const deferred = cleanList_(out.deferred, 10);
    if (deferred.length) model.deferred = deferred.map((d) => ({ plan: d, note: 'AI 판단(확인 필요)' }));
    cleanList_(out.checks, 5).forEach((c) => model.checks.push(c));
  } catch (err) {
    model.checks.push('AI 요약 실패로 규칙으로만 정리했습니다');
    logRun_({ action: 'AI 요약', result: '실패', week: '', reason: err.message });
  }
}

function callClaude_(apiKey, model, prompt) {
  const tool = {
    name: 'weekly_summary',
    description: '주간업무 초안에 넣을 요약',
    input_schema: {
      type: 'object',
      properties: {
        summary: { type: 'array', items: { type: 'string' }, description: '이번 주 한 일 요약 3~6줄. 일정에 있는 사실만' },
        deferred: { type: 'array', items: { type: 'string' }, description: '지난주 계획 중 이번 주에 하지 않은 것으로 보이는 일' },
        checks: { type: 'array', items: { type: 'string' }, description: '일정만으로 알 수 없어 사례관리자가 확인할 것' },
      },
      required: ['summary', 'deferred', 'checks'],
    },
  };
  const res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({
      model: model || 'claude-sonnet-5-5',
      max_tokens: 1500,
      system: '사회복지관 사례관리자의 주간업무 초안을 돕는다. 주어진 일정에 있는 사실만 쓰고, 성과를 부풀리거나 없는 일을 지어내지 않는다. ' +
        '이름·연락처·주소는 쓰지 않는다. 짧은 한국어 명사형 문장으로 쓴다.',
      messages: [{ role: 'user', content: prompt }],
      tools: [tool],
      tool_choice: { type: 'tool', name: tool.name },
    }),
  });
  const code = res.getResponseCode();
  if (code !== 200) throw new Error(`Claude API 응답 ${code}`);
  const body = JSON.parse(res.getContentText());
  const block = (body.content || []).filter((b) => b.type === 'tool_use')[0];
  if (!block) throw new Error('Claude API 응답에 요약이 없음');
  return block.input || {};
}

// ════════════════════════════════════════════════════════════════
// 구글 문서 쓰기
// ════════════════════════════════════════════════════════════════

function writeDoc_(model, cfg) {
  const doc = DocumentApp.create(model.title);
  const body = doc.getBody();
  const H = DocumentApp.ParagraphHeading;
  body.getParagraphs()[0].setText(model.heading).setHeading(H.HEADING1);
  body.appendParagraph(`작성: ${model.author} · 상태: 초안 · 비서 작성 ${model.createdAt}`);

  const heading = (t) => body.appendParagraph(t).setHeading(H.HEADING2);
  const bullets = (items) => items.forEach((t) => body.appendListItem(t).setGlyphType(DocumentApp.GlyphType.BULLET));
  const table = (header, rows) => {
    const values = [header].concat(rows.length ? rows : [header.map((_, i) => (i === 0 ? '-' : ''))]);
    const t = body.appendTable(values);
    for (let c = 0; c < header.length; c++) t.getRow(0).getCell(c).editAsText().setBold(true);
    return t;
  };
  const eventCells = (r) => [r.day, r.time, r.category, r.text, r.note];

  heading('1. 이번 주 한 일');
  if (model.summary.length) {
    body.appendParagraph('요약 (AI 초안, 확인 필요)').editAsText().setBold(true);
    bullets(model.summary);
  }
  table(['날짜', '시간', '구분', '내용', '비고'], model.done.map(eventCells));

  heading('2. 다음 주 계획');
  table(['날짜', '시간', '구분', '내용', '비고'], model.plan.map(eventCells));

  heading('3. 상담 현황');
  body.appendParagraph(`이번 주 상담 ${model.counsel.total}건 · 일지 완료 ${model.counsel.done}건 · 밀린 일지(지난 주 포함) ${model.missing.length}건`);
  table(['상담일', '구분 코드', '상태'], model.missing.map((m) => [m.day, m.code, m.status]));

  heading('4. 지난주 계획 대비 미룬 일');
  table(['지난주 계획', '이번 주 상황'], model.deferred.map((d) => [d.plan, d.note]));

  heading('5. 확인 필요');
  if (model.checks.length) bullets(model.checks);
  else body.appendParagraph('없음');

  doc.saveAndClose();
  const folderId = String(cfg['저장_폴더ID'] || '').trim();
  if (folderId) DriveApp.getFileById(doc.getId()).moveTo(DriveApp.getFolderById(folderId));
  return doc;
}

// ════════════════════════════════════════════════════════════════
// 확정
// ════════════════════════════════════════════════════════════════

/** 가장 최근 초안을 확정한다: 수정 비율 계산, 제목·상태에서 "초안"을 뗀다 */
function confirmWeekly() {
  const ui = SpreadsheetApp.getUi();
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS.docs);
  const last = sh ? sh.getLastRow() : 0;
  if (last < 2) {
    ui.alert('확정할 주간업무 초안이 없습니다.');
    return;
  }
  const values = sh.getRange(2, 1, last - 1, 4).getValues();
  let idx = -1;
  for (let i = values.length - 1; i >= 0; i--) if (String(values[i][3]) === '초안') { idx = i; break; }
  if (idx < 0) {
    ui.alert('확정할 주간업무 초안이 없습니다.');
    return;
  }
  const week = values[idx][0] instanceof Date ? fmtDate_(values[idx][0]) : String(values[idx][0]);
  const row = findDocRow_(sh, week);
  if (ui.alert(`주간업무_${week}를 확정할까요? 문서를 다 고친 뒤 눌러 주세요.`, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  try {
    const doc = DocumentApp.openById(row.docId);
    const ratio = editRatio_(row.draftText, doc.getBody().getText());
    doc.getBody().replaceText('상태: 초안', '상태: 확정');
    doc.setName(doc.getName().replace(/\s*\(초안\)$/, ''));
    doc.saveAndClose();
    sh.getRange(row.row, 4).setValue('확정');
    const minutes = Math.round((Date.now() - kstDateTime_(row.draftAt).getTime()) / 60000);
    logRun_({ action: '확정', result: '성공', week: week, ratio: ratio, minutes: minutes, url: row.url });
    ui.alert(`확정했습니다. 수정 비율 ${Math.round(ratio * 100)}%`);
  } catch (err) {
    logRun_({ action: '확정', result: '실패', week: week, reason: err.message });
    ui.alert('확정하지 못했습니다: ' + err.message);
  }
}

function kstDateTime_(s) { return new Date(String(s).replace(' ', 'T') + ':00+09:00'); }

// ════════════════════════════════════════════════════════════════
// 실행 기록 (요구사항 A1: 시각·결과·실패 사유만, 일정 내용 없음)
// ════════════════════════════════════════════════════════════════

function logRun_(e) {
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEETS.log);
    if (!sh) return;
    const reason = e.reason ? maskPii_(String(e.reason)).slice(0, 80) : '';
    sh.appendRow([fmtDateTime_(new Date()), e.action, e.result, e.week || '',
      e.missing === undefined ? '' : e.missing, e.ratio === undefined ? '' : e.ratio,
      e.minutes === undefined ? '' : e.minutes, reason, e.url || '']);
  } catch (err) {
    console.error('실행 기록 실패: ' + err.message);
  }
}
