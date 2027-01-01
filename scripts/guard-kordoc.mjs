#!/usr/bin/env node
// PreToolUse 훅: 문서 도구(kordoc)가 읽고 쓰는 파일 위치를 제한한다.
// - 읽기: templates/ · output/ · drafts/ · samples/ 안의 파일만 (잠긴 inbox/ 를 우회해 읽지 못하게)
// - 저장(output_path·output_dir): output/ 안에만 (양식 원본·다른 폴더를 덮어쓰지 못하게)
// 종료 코드 2 = 막음(stderr가 Claude에게 전달됨), 0 = 통과.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const READ_DIRS = ['templates', 'output', 'drafts', 'samples'];
const WRITE_DIRS = ['output'];
// file_path, file_path_a, output_dir, files … 파일 위치를 받는 칸 이름
const PATH_KEY = /(path|file|dir)s?$|(^|_)(path|file|dir|folder)s?(_|$)/i;
const WRITE_KEY = /^(output|save|dest|target)_?(path|file|dir|folder)s?$/i;

const inside = (root, dirs, p, allowRoot = false) => {
  const abs = path.resolve(root, p);
  return dirs.some((d) => {
    const rel = path.relative(path.join(root, d), abs);
    return rel ? !rel.startsWith('..') && !path.isAbsolute(rel) : allowRoot;
  });
};

/** 막을 이유를 돌려준다. 문제가 없으면 null */
export function checkKordoc(toolInput, root) {
  const problems = [];
  const walk = (value, key) => {
    if (typeof value === 'string') {
      if (!PATH_KEY.test(key) || !value.trim()) return;
      if (WRITE_KEY.test(key)) {
        if (!inside(root, WRITE_DIRS, value, /(dir|folder)s?$/i.test(key))) problems.push(`저장은 output 폴더에만 할 수 있습니다 (받은 경로: ${path.basename(value)})`);
      } else if (!inside(root, READ_DIRS, value)) {
        problems.push(`문서 도구는 templates·output·drafts·samples 폴더의 파일만 열 수 있습니다 (받은 경로: ${path.basename(value)}). 양식은 앱 설정 → 양식 연결에 등록해 주세요`);
      }
    } else if (Array.isArray(value)) {
      value.forEach((v) => walk(v, key));
    } else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  walk(toolInput || {}, '');
  return problems.length ? problems.join('\n') : null;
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
  const problem = checkKordoc(event.tool_input, root);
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
