#!/usr/bin/env node
// PreToolUse 훅: 구글 드라이브 create_file은 주간업무 초안만 통과시킨다.
// 상담일지 같은 다른 문서가 드라이브로 올라가지 않도록 권한 단계에서 막는다(CLAUDE.md 개인정보 규칙 8).
// 종료 코드 2 = 막음(stderr가 Claude에게 전달됨), 0 = 통과.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPii } from './pii-check.mjs';

export const WEEKLY_TITLE = /^주간업무_\d{4}-\d{2}-\d{2} \(초안\)$/;

export function checkUpload(input = {}) {
  const { textContent, base64Content, content } = input || {};
  const title = String((input && input.title) ?? '');
  if (!WEEKLY_TITLE.test(title)) return `드라이브에는 '주간업무_YYYY-MM-DD (초안)' 문서만 올릴 수 있습니다 (받은 제목: ${title.slice(0, 40)})`;
  if (base64Content || content) return '주간업무 초안은 textContent로만 올립니다';
  const pii = findPii(textContent || '');
  if (pii.length) return `초안에 개인정보 모양이 있어 올리지 않았습니다: ${pii.map((f) => `${f.line}줄 ${f.type}`).join(', ')}`;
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
  if (!/create_file$/.test(event.tool_name || '')) return 0;
  const problem = checkUpload(event.tool_input);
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
