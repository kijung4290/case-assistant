#!/usr/bin/env node
// 메모·초안·기록 사유에 개인정보 모양(전화번호·주민번호 등)이 있는지 검사한다.
// 이름은 규칙으로 잡을 수 없으므로 비서가 따로 확인한다(CLAUDE.md 개인정보 규칙).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const digitCount = (s) => (s.match(/\d/g) || []).length;

// 모양이 계좌번호와 겹치는 전화번호와 사업자등록번호 (각자 제 이름으로 따로 찾는다)
const NOT_ACCOUNT = /^(?:0(?:1[016789]|2|[3-6][1-5]|70)-\d{3,4}-\d{4}|\d{3}-\d{2}-\d{5})$/;

export const PII_RULES = [
  { type: '주민등록번호', re: /(?<!\d)\d{6}\s?-?\s?[1-8]\d{6}(?!\d)/g },
  { type: '휴대전화', re: /(?:(?<!\d)0|\+82[-–.()\s]{0,3}0?)1[016789][-–.)\s]{0,3}\d{3,4}[-–.\s]{0,3}\d{4}(?!\d)/g },
  { type: '전화번호', re: /(?:(?<!\d)0|\+82[-–.()\s]{0,3}0?)(?:2|[3-6][1-5]|70)[-–.)\s]{0,3}\d{3,4}[-–.\s]{0,3}\d{4}(?!\d)/g },
  { type: '이메일', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: '주소', re: /[가-힣]+(?:시|군|구)\s+[가-힣\d]+(?:로|길)\s?\d+/g },
  // 시·군·구 없이 쓴 도로명(단계로 12). "앞으로 2주"처럼 숫자 뒤에 글자가 붙으면 주소로 보지 않는다
  { type: '도로명주소', re: /[가-힣\d]{2,}(?:로|길)\s?\d{1,4}(?:-\d{1,4})?(?=$|[\s,.)]|번길)/g },
  { type: '지번주소', re: /[가-힣\d]+(?:동|리|가)\s?\d{1,5}-\d{1,5}|(?<!\d)\d{1,5}(?:-\d{1,5})?\s?번지/g },
  { type: '아파트 동·호수', re: /(?<!\d)\d{1,4}\s?동\s?\d{1,4}\s?호/g },
  { type: '사업자등록번호', re: /(?<![\d-])\d{3}-\d{2}-\d{5}(?![\d-])/g },
  // 2026-12-08 같은 날짜와 겹치지 않도록 숫자가 10개 이상일 때만 계좌번호로 본다
  { type: '계좌번호', re: /(?<!\d)\d{3,6}-\d{2,6}-\d{2,7}(?:-\d{1,4})?(?!\d)/g, keep: (m) => digitCount(m) >= 10 && !NOT_ACCOUNT.test(m) },
];

// 찾은 값은 앞 두 글자만 보여 준다(검사 결과가 또 하나의 유출이 되지 않도록)
export const mask = (value) => `${value.slice(0, 2)}***`;

export function findPii(text) {
  const findings = [];
  const lines = String(text).split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const rule of PII_RULES) {
      for (const m of line.matchAll(rule.re)) {
        if (rule.keep && !rule.keep(m[0])) continue;
        findings.push({ line: i + 1, type: rule.type, masked: mask(m[0]) });
      }
    }
  });
  return findings;
}

/** 메모장이 UTF-16으로 저장한 파일도 읽는다. 그대로 읽으면 글자 사이에 빈 값이 끼어 아무것도 못 찾는다 */
export function decodeText(buf) {
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  if (buf.includes(0)) throw new Error('글 파일이 아님');
  return buf.toString('utf8');
}

function main(argv) {
  const files = argv.slice(2);
  if (!files.length) {
    console.error('사용법: node scripts/pii-check.mjs <파일> [파일...]');
    return 2;
  }
  let found = 0;
  for (const file of files) {
    let text;
    try {
      text = decodeText(fs.readFileSync(file));
    } catch (err) {
      console.error(`${file}: 읽을 수 없음 (${err.code || err.message})`);
      return 2;
    }
    const findings = findPii(text);
    found += findings.length;
    for (const f of findings) console.log(`${path.basename(file)} ${f.line}줄: ${f.type} 의심 (${f.masked})`);
  }
  if (!found) console.log('개인정보 모양 없음 (이름은 따로 확인하세요)');
  return found ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv);
}
