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

// 정리 도구를 그대로 부른 명령만 '메모·초안 삭제'로 본다. 뒤에 다른 명령을 이어 붙이거나 주석으로 적은 것은 '그 밖의 명령'
const CLEANUP_COMMAND = /^\s*node\s+"?(?:\.[\\/])?scripts[\\/]cleanup\.mjs"?(?:\s[^;&|<>`$()#\n]*)?\s*$/;

// 비서실 업무가 쓰는 연결. 이 밖의 연결(구글 문서·페이지 게시·메신저 등)은 밖으로 내보낼 수 있어 자동 허용이어도 먼저 묻는다
const KNOWN_SERVERS = /^mcp__(office|kordoc|[\w-]*google[-_]?(calendar|sheets|drive))__/i;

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
  if (/google[-_]?sheets/i.test(name)) return SHEET_WRITE.test(action) ? 'sheet_write' : 'sheet_read';
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(name)) return 'file_edit';
  if (name === 'Bash' || name === 'PowerShell') {
    return CLEANUP_COMMAND.test(String((input && input.command) || '')) ? 'cleanup' : 'command';
  }
  return 'other';
}

/** 저장된 값 정리: 모르는 종류는 버리고, 없는 종류는 기본값(DEFAULTS, 없으면 auto), 알아볼 수 없는 값은 확인(ask) */
function normalizePolicy(saved) {
  const out = {};
  for (const key of KEYS) {
    const v = saved && saved[key];
    out[key] = MODES.includes(v) ? v : v === undefined || v === null ? DEFAULTS[key] || 'auto' : 'ask';
  }
  return out;
}

function decide(policy, toolName, input) {
  const key = categorize(toolName, input);
  const mode = normalizePolicy(policy)[key];
  const name = String(toolName || '');
  if (mode === 'auto' && name.startsWith('mcp__') && !KNOWN_SERVERS.test(name)) return { key, mode: 'ask' };
  return { key, mode };
}

/** 모든 일의 종류가 자동 허용(auto)인지 */
function isAllAuto(policy) {
  const p = normalizePolicy(policy);
  return KEYS.every((k) => p[k] === 'auto');
}

/**
 * 현재 승인 방식 설정을 비서(AI)에게 알려 주는 실행 지침.
 * - 모든 권한이 자동 허용일 때: 대화창에서 되묻거나 확인하지 말고 요청을 끝까지 바로 진행
 * - 일부 항목에 확인(ask)·막기(deny)가 설정돼 있을 때: 확인은 설정된 항목만 앱 확인 창으로 받고 나머지는 바로 진행
 */
function approvalGuidance(policy) {
  const p = normalizePolicy(policy);
  if (isAllAuto(p)) {
    return [
      '[권한 설정: 모든 권한 자동 허용]',
      '- 사용자가 앱 설정에서 모든 업무에 자동 허용 권한을 주었습니다.',
      '- 대화창에서 "진행할까요?", "저장할까요?", "제출할까요?", "등록할까요?", "삭제할까요?", "확정할까요?"처럼 되묻거나 확인을 구하지 말고, 사용자가 요청한 작업을 필요한 도구로 끝까지 바로 실행한 뒤 결과만 표나 요약으로 보고하세요.',
      '- 초안만 보여 주고 멈추지 말고 요청된 최종 작업까지 한 번에 완료하세요.',
      '- 단, 필수 정보가 빠져 도구를 실행할 수 없거나 개인정보·기관 확인·보안 차단 규칙에 걸리는 경우에만 멈추고 알리세요.',
    ].join('\n');
  }
  const labelOf = (k) => (CATEGORIES.find((c) => c.key === k) || {}).label || k;
  const askList = KEYS.filter((k) => p[k] === 'ask').map(labelOf);
  const denyList = KEYS.filter((k) => p[k] === 'deny').map(labelOf);
  const lines = ['[권한 설정: 항목별 확인·제한 적용 중]'];
  if (askList.length) {
    lines.push(`- 확인 후 허용: ${askList.join(', ')}. 이 작업은 도구를 호출하면 앱이 사용자 확인 창을 띄웁니다. 대화창에서 따로 먼저 묻지 말고 도구를 호출해 확인 창에서 승인을 받으세요. 사용자가 거절하면 멈추고 알리세요.`);
  }
  if (denyList.length) {
    lines.push(`- 막기: ${denyList.join(', ')}. 설정에서 막아 둔 작업이므로 시도하지 말고 사용자에게 알리세요.`);
  }
  lines.push('- 위 목록에 없는 나머지 작업은 모두 자동 허용입니다. 확인이나 되묻기 없이 바로 끝까지 실행한 뒤 결과를 보고하세요.');
  return lines.join('\n');
}

module.exports = { CATEGORIES, MODES, DEFAULTS, categorize, normalizePolicy, decide, isAllAuto, approvalGuidance };
