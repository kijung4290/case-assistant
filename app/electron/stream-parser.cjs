// claude -p --output-format stream-json 의 한 줄을 화면용 사건으로 바꾼다.
// 모르는 줄(ui_status, rate_limit_event 등)은 버린다.
'use strict';

const TOOL_LABELS = [
  [/^mcp__office__perf_open$/, '실적 웹앱 여는 중'],
  [/^mcp__office__perf_options$/, '실적 선택 목록 읽는 중'],
  [/^mcp__office__perf_fill$/, '실적 칸 채우는 중'],
  [/^mcp__office__perf_save$/, '실적 저장 중'],
  [/^mcp__office__vehicle_open$/, '차량일지 웹앱 여는 중'],
  [/^mcp__office__vehicle_options$/, '차량 목록 읽는 중'],
  [/^mcp__office__vehicle_fill$/, '차량일지 칸 채우는 중'],
  [/^mcp__office__vehicle_save$/, '차량일지 제출 중'],
  [/^mcp__office__hope_status$/, '희망이음 연결 확인 중'],
  [/^mcp__office__hope_wait_login$/, '희망이음 로그인 기다리는 중'],
  [/^mcp__office__hope_fill_vacation$/, '희망이음 휴가신청 채우는 중'],
  [/^mcp__office__hope_fill_trip$/, '희망이음 출장신청 채우는 중'],
  [/^mcp__office__hope_save$/, '희망이음 신청 저장 중'],
  [/^mcp__office__gallery_status$/, '홈페이지 연결 확인 중'],
  [/^mcp__office__gallery_wait_login$/, '홈페이지 로그인 기다리는 중'],
  [/^mcp__office__gallery_fill$/, '갤러리 글 채우는 중'],
  [/^mcp__office__gallery_post$/, '갤러리 글 등록 중'],
  [/google[-_]?calendar.*__list_events$|Google_Calendar__list_events$/i, '캘린더 읽는 중'],
  [/google[-_]?calendar.*__create_event$|Google_Calendar__create_event$/i, '일정 등록 중'],
  [/google[-_]?calendar.*__update_event$|Google_Calendar__update_event$/i, '일정 고치는 중'],
  [/google[-_]?calendar.*__delete_event$|Google_Calendar__delete_event$/i, '일정 삭제 중'],
  [/__create_file$/, '구글 문서 만드는 중'],
  [/__(search_files|read_file_content)$/, '구글 드라이브 읽는 중'],
  [/^Skill$/, '업무 절차(스킬) 여는 중'],
  [/^ToolSearch$/, '필요한 도구 준비 중'],
  [/^(Read|Glob|Grep)$/, '파일 살펴보는 중'],
  [/^(Edit|Write)$/, '초안 저장 중'],
];

function shellLabel(command) {
  const c = String(command || '');
  if (/scripts\/log\.mjs\s+(week)/.test(c)) return '날짜 확인 중';
  if (/scripts\/log\.mjs/.test(c)) return '실행 기록 남기는 중';
  if (/scripts\/pii-check\.mjs/.test(c)) return '개인정보 검사 중';
  if (/scripts\/cleanup\.mjs/.test(c)) return '메모·초안 정리 중';
  return '명령 실행 중';
}

function toolLabel(name, input) {
  if (name === 'Bash' || name === 'PowerShell') return shellLabel(input && input.command);
  const hit = TOOL_LABELS.find(([re]) => re.test(name));
  return hit ? hit[1] : `도구 사용: ${name}`;
}

function parseStreamLine(line) {
  let j;
  try {
    j = JSON.parse(line);
  } catch {
    return [];
  }
  if (!j || typeof j !== 'object') return [];
  switch (j.type) {
    case 'system':
      return j.subtype === 'init' && j.session_id ? [{ kind: 'session', sessionId: j.session_id }] : [];
    case 'assistant': {
      const content = (j.message && j.message.content) || [];
      return content.flatMap((c) => {
        if (c.type === 'text' && c.text && c.text.trim()) return [{ kind: 'text', text: c.text }];
        if (c.type === 'tool_use') return [{ kind: 'tool', id: c.id, name: c.name, label: toolLabel(c.name, c.input) }];
        return [];
      });
    }
    case 'user': {
      const content = (j.message && Array.isArray(j.message.content) && j.message.content) || [];
      return content.filter((c) => c.type === 'tool_result').map((c) => ({ kind: 'tool_result', id: c.tool_use_id, isError: !!c.is_error }));
    }
    case 'result':
      return [{
        kind: 'done',
        ok: j.subtype === 'success' && !j.is_error,
        // 오류 까닭은 result 대신 errors에 담겨 오기도 한다
        text: typeof j.result === 'string' && j.result ? j.result : (Array.isArray(j.errors) ? j.errors.filter((e) => typeof e === 'string').join(' / ') : ''),
        sessionId: j.session_id || null,
        subtype: j.subtype || '',
      }];
    default:
      return [];
  }
}

module.exports = { parseStreamLine, toolLabel };
