#!/usr/bin/env node
// 시스템 입력이 끝난 상담의 메모·초안을 지운다 (PRD 개인정보 보호: 자료 정리).
// drafts/<코드>_<상담일>_* 파일과, 함께 넘긴 inbox/ 메모 파일만 지운다.
// 포토갤러리: `--gallery <폴더>`로 inbox/갤러리/<폴더> (앱이 저장한 첨부 사진, 등록을 취소한 경우)를 지운다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendEntry, buildEntry, readEntries } from './log.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALLOWED_DIRS = ['inbox', 'drafts'].map((d) => path.join(ROOT, d));

const isInside = (file, dir) => {
  const rel = path.relative(dir, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

export function targets(code, session, extra = []) {
  const draftsDir = path.join(ROOT, 'drafts');
  const prefix = `${code}_${session}_`;
  const drafts = fs.existsSync(draftsDir)
    ? fs.readdirSync(draftsDir).filter((f) => f.startsWith(prefix)).map((f) => path.join(draftsDir, f))
    : [];
  const others = extra.map((f) => path.resolve(ROOT, f));
  const outside = others.filter((f) => !ALLOWED_DIRS.some((dir) => isInside(f, dir)));
  if (outside.length) throw new Error(`inbox/·drafts/ 밖의 파일은 지우지 않습니다: ${outside.map((f) => path.relative(ROOT, f)).join(', ')}`);
  // 다른 이용자의 메모를 잘못 지우지 않도록, 파일 이름에 이 코드가 들어 있어야 한다
  // (C-01로 C-012의 메모가 지워지지 않게 앞뒤에 글자·숫자가 이어지면 다른 코드로 본다)
  const mine = new RegExp(`(?<![A-Za-z0-9])${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`);
  const otherCode = others.filter((f) => !mine.test(path.basename(f)));
  if (otherCode.length) throw new Error(`파일 이름에 ${code}가 없어 지우지 않습니다: ${otherCode.map((f) => path.basename(f)).join(', ')} (직접 지워 주세요)`);
  return [...new Set([...drafts, ...others])];
}

/** inbox/갤러리/<폴더> 경로 (앱이 붙인 이름 YYYYMMDD_HHmmss[_n]만) */
export function galleryTarget(name) {
  const folder = String(name || '').replace(/^inbox[\\/]갤러리[\\/]/, '').replace(/[\\/]+$/, '');
  if (!/^\d{8}_\d{6}(_\d{1,3})?$/.test(folder)) throw new Error(`앱이 만든 사진 폴더 이름(YYYYMMDD_HHmmss)이 아닙니다: ${name}`);
  return path.join(ROOT, 'inbox', '갤러리', folder);
}

function main(argv) {
  if (argv[2] === '--gallery') {
    try {
      const dir = galleryTarget(argv[3]);
      if (!fs.existsSync(dir)) {
        console.log('지울 사진 폴더가 없습니다');
        return 0;
      }
      // 사진 폴더는 한 단계뿐이다. fs.rmSync(recursive)는 Node 23에서 한글 경로에 멈추는 문제가 있어 하나씩 지운다
      for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
      fs.rmdirSync(dir);
      console.log(`지움: ${path.relative(ROOT, dir)}`);
      return 0;
    } catch (err) {
      console.error(`오류: ${err.message}`);
      return 1;
    }
  }
  const [code, session, ...extra] = argv.slice(2);
  if (!code || !session) {
    console.error('사용법: node scripts/cleanup.mjs <구분 코드> <상담일 YYYY-MM-DD> [inbox/메모파일 ...]\n       node scripts/cleanup.mjs --gallery <inbox/갤러리 폴더 이름>');
    return 2;
  }
  try {
    // 기록 형식을 먼저 검사해서, 코드가 틀리면 아무것도 지우지 않는다
    const entry = buildEntry({ skill: 'case-note', event: 'cleaned', code, session });
    // 시스템 입력이 끝났다는 기록이 있어야 지운다 (확정만 하고 입력 전인 일지를 날리지 않도록)
    const entered = readEntries().some((e) => e.runId === entry.runId && e.event === 'entered');
    if (!entered) throw new Error(`${code} ${session}의 '시스템 입력 완료(entered)' 기록이 없어 지우지 않습니다`);
    const files = targets(code, session, extra);
    for (const file of files) {
      const name = path.relative(ROOT, file);
      if (!fs.existsSync(file)) {
        console.log(`이미 없음: ${name}`);
        continue;
      }
      fs.unlinkSync(file); // fs.rmSync는 Node 23에서 한글 경로를 지우지 못하고도 오류를 내지 않는다
      console.log(`지움: ${name}`);
    }
    if (!files.length) console.log('지울 파일이 없습니다');
    appendEntry(entry);
    return 0;
  } catch (err) {
    console.error(`오류: ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv);
}
