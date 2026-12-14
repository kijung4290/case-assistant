// 승인 정책: 에이전트가 쓰려는 도구를 '일의 종류'로 나누고, 종류마다 사용자가 정한 방식
// (auto = 자동 허용, ask = 확인 후 허용, deny = 막기)을 돌려준다.
// settings.json의 deny 규칙과 훅은 이보다 먼저 적용되므로, 여기서 auto여도 그쪽 차단은 그대로다.
'use strict';

const MODES = ['auto', 'ask', 'deny'];

// 화면에 보여 줄 순서 그대로
const CATEGORIES = [
  { key: 'perf_save', label: '실적 저장', hint: '실적 웹앱에 한 건 저장할 때' },
  { key: 'vehicle_save', label: '차량일지 제출', hint: '차량일지 웹앱에 운행 한 건을 제출할 때' },
  { key: 'hope_save', label: '희망이음 신청 저장', hint: '희망이음에 휴가·출장 신청을 저장할 때' },
  { key: 'web_post', label: '홈페이지 갤러리 등록', hint: '복지관 홈페이지 포토갤러리에 글을 올릴 때 (공개)' },
  { key: 'calendar_write', label: '일정 등록·수정', hint: '구글 캘린더에 일정을 넣거나 고칠 때' },
  { key: 'calendar_delete', label: '일정 삭제', hint: '구글 캘린더 일정을 지울 때' },
  { key: 'doc_write', label: '양식 작성 (문서 저장)', hint: '한글 양식을 채워 output 폴더에 저장할 때' },
  { key: 'sheet_read', label: '구글 시트 읽기', hint: '등록한 시트의 값을 읽을 때' },
  { key: 'sheet_write', label: '구글 시트 쓰기', hint: "'읽기·쓰기'로 등록한 시트에 값을 쓸 때" },
  { key: 'file_edit', label: '파일 만들기·수정', hint: '초안 폴더 밖의 파일을 만들거나 고칠 때' },
  { key: 'cleanup', label: '메모·초안 삭제', hint: '상담 메모·초안을 정리(삭제)할 때' },
  { key: 'command', label: '그 밖의 명령 실행', hint: '정해진 스크립트 말고 다른 명령을 실행할 때' },
  { key: 'other', label: '그 밖의 도구', hint: '위에 없는 도구를 쓸 때' },
];
const KEYS = CATEGORIES.map((c) => c.key);
// 종류별 기본값. 없으면 auto(사용자 결정 2026-12-09). 공개 게시는 확인이 기본이고, auto는 사용자가 설정에서 직접 고를 때만
const DEFAULTS = { web_post: 'ask' };

const SHEET_WRITE = /(update|append|write|clear|batch|create|delete|insert|copy|move|format|set|add|remove|rename|duplicate|sort|merge|edit|modify|put|replace)/i;

/** 도구 이름(과 입력) → 일의 종류 */
function categorize(toolName, input) {
  const name = String(toolName || '');
  const action = name.split('__').pop();
  if (name === 'mcp__office__perf_save') return 'perf_save';
  if (name === 'mcp__office__vehicle_save') return 'vehicle_save';
  if (name === 'mcp__office__hope_save') return 'hope_save';
  if (name === 'mcp__office__gallery_post') return 'web_post';
  if (/calendar/i.test(name)) {
    if (/delete_event$/.test(name)) return 'calendar_delete';
    if (/(create|update)_event$/.test(name)) return 'calendar_write';
    return 'other';
  }
  if (/^mcp__kordoc__/.test(name)) return /^(patch_document|fill_form|generate_document|redact_document|place_seal|crop_regions)$/.test(action) ? 'doc_write' : 'other';
  if (/Google_Sheets/i.test(name)) return SHEET_WRITE.test(action) ? 'sheet_write' : 'sheet_read';
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(name)) return 'file_edit';
  if (name === 'Bash' || name === 'PowerShell') {
    return /scripts[\\/]cleanup\.mjs/.test(String((input && input.command) || '')) ? 'cleanup' : 'command';
  }
  return 'other';
}

/** 저장된 값 정리: 모르는 종류·값은 버리고, 없는 종류는 기본값(DEFAULTS, 없으면 auto) */
function normalizePolicy(saved) {
  const out = {};
  for (const key of KEYS) {
    const v = saved && saved[key];
    out[key] = MODES.includes(v) ? v : DEFAULTS[key] || 'auto';
  }
  return out;
}

function decide(policy, toolName, input) {
  const key = categorize(toolName, input);
  return { key, mode: normalizePolicy(policy)[key] };
}

module.exports = { CATEGORIES, MODES, DEFAULTS, categorize, normalizePolicy, decide };
