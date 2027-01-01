#!/usr/bin/env node
// PreToolUse 훅: 구글 시트 도구와 드라이브 파일 읽기·내려받기는 앱 설정 → 연결에 등록한 시트만 쓰게 한다.
// - 등록하지 않은 시트 ID가 들어 있으면 막는다 (읽기도)
// - 시트 ID 칸의 값을 알아볼 수 없거나, 드라이브에서 어느 파일을 읽는지 모르면 막는다
// - 쓰기 계열 도구는 '읽기·쓰기'로 등록한 시트에만, 어느 시트인지 알 수 없으면 막는다
// - 상담일지 시트에는 기관 확인(config/office.json의 상담일지_기관확인.완료)이 true일 때만 쓴다
// 등록 목록은 앱이 쓰는 config/connections.json (에이전트는 고칠 수 없음). 못 읽으면 빈 목록으로 본다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WRITE_WORDS = /(update|append|write|clear|batch|create|delete|insert|copy|move|format|set|add|remove|rename|duplicate|sort|merge|edit|modify|put|replace)/i;
const ID_KEY = /(spreadsheet_?id|file_?id|^id$|sheet_?id|document_?id)/i;
const ID_RE = /^[A-Za-z0-9_-]{20,}$/;
const URL_RE = /spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,})/g;
const FILE_KEY = /^(spreadsheet_?id|file_?id)$/i; // 반드시 파일 하나를 가리키는 칸
const DRIVE_READ = /^(read|download)_file_content$/;

export function loadSheets(root) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(root, 'config', 'connections.json'), 'utf8'));
    return Array.isArray(c.sheets) ? c.sheets : [];
  } catch {
    return [];
  }
}

/** 상담일지를 시트에 써도 되는지. 못 읽으면 잠금 */
export function noteAllowed(root) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(root, 'config', 'office.json'), 'utf8'));
    return c['상담일지_기관확인']?.['완료'] === true;
  } catch {
    return false;
  }
}

export function findIds(toolInput) {
  const ids = new Set();
  const walk = (value, key) => {
    if (typeof value === 'string') {
      const urls = [...value.matchAll(URL_RE)].map((m) => m[1]);
      urls.forEach((id) => ids.add(id));
      const text = value.trim();
      // 파일 칸인데 모양을 모르면 그대로 넣어 '등록하지 않은 시트'로 막히게 한다
      if (ID_KEY.test(key) && (ID_RE.test(text) || (FILE_KEY.test(key) && text && !urls.length))) ids.add(text);
    } else if (Array.isArray(value)) {
      value.forEach((v) => walk(v, key));
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  walk(toolInput || {}, '');
  return [...ids];
}

/** 막을 이유를 돌려준다. 문제가 없으면 null */
export function checkSheets(toolName, toolInput, sheets, allowNote = false) {
  const action = String(toolName || '').split('__').pop();
  const writing = WRITE_WORDS.test(action);
  const ids = findIds(toolInput);
  const byId = new Map(sheets.map((s) => [s.id, s]));
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length) return '앱 설정 → 연결에 등록하지 않은 시트(파일)라서 막았습니다. 쓰려면 사례관리자가 먼저 등록해야 합니다.';
  if (DRIVE_READ.test(action) && !ids.length) return '드라이브에서 어느 파일을 읽는지 알 수 없어 막았습니다. 등록한 시트만 읽을 수 있습니다.';
  if (writing) {
    if (!ids.length) return '어느 시트에 쓰는지 알 수 없어 막았습니다. 등록한 시트의 ID를 넣어 다시 시도하세요.';
    const readOnly = ids.map((id) => byId.get(id)).filter((s) => s.access !== 'write');
    if (readOnly.length) return `'${readOnly.map((s) => s.name).join(', ')}' 시트는 읽기 전용으로 등록되어 있어 쓰지 않았습니다.`;
    if (!allowNote && ids.some((id) => byId.get(id).skill === 'case-note')) return '상담일지는 기관 확인(config/office.json의 상담일지_기관확인)이 끝난 뒤에만 입력할 수 있어 막았습니다.';
  }
  return null;
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    console.error('훅 입력을 읽지 못해 막았습니다');
    return 2;
  }
  const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();
  const problem = checkSheets(event.tool_name, event.tool_input, loadSheets(root), noteAllowed(root));
  if (problem) {
    console.error(problem);
    return 2;
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // 훅은 2로 끝나야 막힌다. 예상 못 한 오류도 통과시키지 않는다
  process.exitCode = await main().catch((err) => {
    console.error(`검사 중 오류가 나서 막았습니다: ${err.message}`);
    return 2;
  });
}
