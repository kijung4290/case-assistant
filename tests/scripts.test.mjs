// 실행: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'case-office-'));
process.env.CASE_OFFICE_LOG_DIR = tmp;
const { buildEntry, weeks, noteStatus, editRatio, stats, readEntries, appendEntry } = await import('../scripts/log.mjs');
const { findPii } = await import('../scripts/pii-check.mjs');

const config = { 구분코드_형식: '^[A-Z]{1,3}-\\d{2,5}$' };
const at = (s) => new Date(s);

test('주 계산: 월요일 시작, 일요일 끝', () => {
  assert.deepEqual(weeks('2026-12-11').thisWeek, { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(weeks('2026-12-13').thisWeek, { from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(weeks('2026-12-07').lastWeek, { from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(weeks('2026-12-28').nextWeek, { from: '2027-01-04', to: '2027-01-10' });
  assert.equal(weeks('2026-12-08').weekday, '화');
  assert.throws(() => weeks('2026-02-30'));
});

test('기록: 허용한 칸만, 코드 형식만 받는다', () => {
  const e = buildEntry({ skill: 'case-note', event: 'start', code: 'C-012', session: '2026-12-08' }, config);
  assert.equal(e.runId, 'C_C-012_2026-12-08');
  assert.match(e.at, /\+09:00$/);
  assert.throws(() => buildEntry({ skill: 'case-note', event: 'start', code: '홍길동', session: '2026-12-08' }, config), /형식/);
  assert.throws(() => buildEntry({ skill: 'case-note', event: 'draft', code: 'C-012', session: '2026-12-08', content: '상담 내용' }, config), /허용하지 않은 칸/);
  assert.throws(() => buildEntry({ skill: 'weekly-plan', event: 'draft', week: '2026-12-07', code: 'C-012' }, config));
});

test('기록: 실패 사유는 짧게, 개인정보 모양은 거절', () => {
  const ok = buildEntry({ skill: 'weekly-plan', event: 'failed', week: '2026-12-07', reason: '캘린더 연결 실패' }, config);
  assert.equal(ok.reason, '캘린더 연결 실패');
  assert.throws(() => buildEntry({ skill: 'weekly-plan', event: 'failed', week: '2026-12-07', reason: '010-1234-5678 연락 안 됨' }, config), /개인정보/);
  assert.throws(() => buildEntry({ skill: 'weekly-plan', event: 'failed', week: '2026-12-07', reason: '가'.repeat(81) }, config));
  assert.throws(() => buildEntry({ skill: 'weekly-plan', event: 'failed', week: '2026-12-07' }, config), /reason/);
  assert.throws(() => buildEntry({ skill: 'weekly-plan', event: 'draft', week: '2026-12-07', reason: '메모' }, config));
});

test('개인정보 모양 찾기', () => {
  const text = [
    '연락처 010-1234-5678, 집 033 123 4567',
    '주민번호 900101-1234567',
    '원주시 단계로 12 거주, 101동 1203호',
    'abc@example.com',
    '계좌 123-456-789012',
    '다음 상담 2026-12-22 14:00, 앞으로 2주 뒤',
  ].join('\n');
  const types = findPii(text).map((f) => f.type);
  assert.ok(types.includes('휴대전화'));
  assert.ok(types.includes('전화번호'));
  assert.ok(types.includes('주민등록번호'));
  assert.ok(types.includes('주소'));
  assert.ok(types.includes('아파트 동·호수'));
  assert.ok(types.includes('이메일'));
  assert.ok(types.includes('계좌번호'));
  assert.deepEqual(findPii('다음 상담 2026-12-22 14:00, 앞으로 2주 뒤, 30분 소요'), []);
  assert.ok(findPii('010-1234-5678').every((f) => !f.masked.includes('5678')));
});

test('수정 비율', () => {
  assert.equal(editRatio('가 나 다 라', '가 나 다 라'), 0);
  assert.equal(editRatio('가 나', '다 라'), 1);
  assert.equal(editRatio('가 나 다 라', '가 나 다 마'), 0.25);
  assert.equal(editRatio('', ''), 0);
});

test('일지 상태와 성공 지표', () => {
  const add = (fields, when) => appendEntry(buildEntry(fields, config, at(when)));
  const c1 = { skill: 'case-note', code: 'C-012', session: '2026-12-08' };
  add({ ...c1, event: 'start' }, '2026-12-08T06:00:00Z');
  add({ ...c1, event: 'draft' }, '2026-12-08T06:05:00Z');
  add({ ...c1, event: 'confirmed', editRatio: '0.2' }, '2026-12-08T06:20:00Z');
  const c2 = { skill: 'case-note', code: 'C-021', session: '2026-12-09' };
  add({ ...c2, event: 'start' }, '2026-12-10T01:00:00Z');
  add({ ...c2, event: 'draft' }, '2026-12-10T01:10:00Z');
  const w = { skill: 'weekly-plan', week: '2026-12-07' };
  add({ ...w, event: 'draft', missing: '1' }, '2026-12-11T06:00:00Z');
  add({ ...w, event: 'confirmed', editRatio: '0.1' }, '2026-12-11T06:30:00Z');

  const status = noteStatus(readEntries(), '2026-12-07', '2026-12-13');
  assert.deepEqual(status.map((s) => [s.code, s.status]), [['C-012', 'confirmed'], ['C-021', 'draft']]);

  const s = stats(readEntries());
  assert.equal(s.상담일지.확정, 1);
  assert.equal(s.상담일지.당일확정률, 1);
  assert.equal(s.상담일지.평균_작성_분, 20);
  assert.equal(s.주간업무.평균_확정까지_분, 30);
  assert.deepEqual(s.주간업무.주별_밀린일지, [{ week: '2026-12-07', missing: 1 }]);
});

test('정리 스크립트: 코드가 틀리면 아무것도 지우지 않고, 폴더 밖 파일은 거절', () => {
  // 실제 drafts/의 초안이 지워지지 않게, 한글 이름의 임시 폴더에 스크립트를 복사해 시험한다
  const office = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'case-office-clean-')), '사례관리비서실');
  const source = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
  for (const d of ['scripts', 'drafts', 'inbox']) fs.mkdirSync(path.join(office, d), { recursive: true });
  for (const f of ['cleanup.mjs', 'log.mjs', 'pii-check.mjs']) fs.copyFileSync(path.join(source, f), path.join(office, 'scripts', f));
  fs.writeFileSync(path.join(office, 'CLAUDE.md'), 'x');
  const draft = path.join(office, 'drafts', 'C-012_2026-12-08_초안.md');
  const other = path.join(office, 'inbox', 'C-0123_메모.md');
  fs.writeFileSync(draft, 'x');
  fs.writeFileSync(other, 'x');
  const script = path.join(office, 'scripts', 'cleanup.mjs');
  const run = (...args) => {
    try {
      execFileSync(process.execPath, [script, ...args], { env: process.env, stdio: 'pipe' });
      return 0;
    } catch (err) {
      return err.status;
    }
  };
  assert.equal(run('../x', '2026-12-08'), 1);
  // 시스템 입력 기록이 없으면 지우지 않는다
  assert.equal(run('C-021', '2026-12-09'), 1);
  assert.ok(!readEntries().some((e) => e.event === 'cleaned'));
  // 입력 기록이 있어도 폴더 밖 파일·다른 코드 파일은 거절
  appendEntry(buildEntry({ skill: 'case-note', event: 'entered', code: 'C-012', session: '2026-12-08' }, config));
  assert.equal(run('C-012', '2026-12-08', '../CLAUDE.md'), 1);
  assert.equal(run('C-012', '2026-12-08', 'inbox/C-021_메모.md'), 1);
  assert.ok(fs.existsSync(path.join(path.dirname(script), '..', 'CLAUDE.md')));
  assert.equal(run('C-012', '2026-12-08', 'inbox/C-0123_메모.md'), 1); // 앞부분만 같은 다른 코드
  assert.ok(fs.existsSync(draft) && fs.existsSync(other));
  assert.equal(run('C-012', '2026-12-08'), 0);
  assert.ok(!fs.existsSync(draft), '한글 경로의 초안이 실제로 지워진다');
  assert.ok(fs.existsSync(other));
  assert.ok(readEntries().some((e) => e.event === 'cleaned' && e.code === 'C-012'));
});

test('실적 입력 기록: 명령줄로는 정해진 사유의 실패만, 저장 기록은 앱만', () => {
  const e = buildEntry({ skill: 'performance', event: 'failed', session: '2026-12-09', reason: '목록에 없는 값' }, config);
  assert.equal(e.runId, 'P_2026-12-09');
  assert.equal(buildEntry({ skill: 'performance', event: 'failed', reason: '웹앱 열기 실패' }, config).runId.startsWith('P_failed_'), true);
  assert.throws(() => buildEntry({ skill: 'performance', event: 'entered', session: '2026-12-09' }, config), /앱만/);
  assert.throws(() => buildEntry({ skill: 'performance', event: 'failed', session: '2026-12-09', reason: '홍길동 성별 확인 필요' }, config), /다음 중 하나/);
  assert.throws(() => buildEntry({ skill: 'performance', event: 'failed', session: '2026-12-09', reason: '저장 실패', participant: '홍길동' }, config), /허용하지 않은 칸/);
});

test('포토갤러리 기록: 명령줄로는 정해진 사유의 실패만, 등록 기록은 앱만', () => {
  assert.equal(buildEntry({ skill: 'gallery-post', event: 'failed', reason: '로그인 필요' }, config).runId.startsWith('G_failed_'), true);
  assert.throws(() => buildEntry({ skill: 'gallery-post', event: 'entered' }, config), /앱만/);
  assert.throws(() => buildEntry({ skill: 'gallery-post', event: 'failed', reason: '김장나눔 사진 3장' }, config), /다음 중 하나/);
  assert.throws(() => buildEntry({ skill: 'gallery-post', event: 'failed', reason: '등록 실패', session: '2026-12-09' }, config), /reason만/);
  assert.equal(buildEntry({ skill: 'vehicle-log', event: 'failed', reason: '빠진 칸' }, config).runId.startsWith('V_failed_'), true);
  assert.throws(() => buildEntry({ skill: 'vehicle-log', event: 'entered' }, config), /앱만/);
  assert.throws(() => buildEntry({ skill: 'vehicle-log', event: 'failed', reason: '단구동 가정방문' }, config), /다음 중 하나/);
});

test('정리 스크립트: 포토갤러리 사진 폴더는 앱이 붙인 이름만', async () => {
  const { galleryTarget } = await import('../scripts/cleanup.mjs');
  assert.ok(galleryTarget('20261209_153000').endsWith(path.join('inbox', '갤러리', '20261209_153000')));
  assert.ok(galleryTarget('inbox/갤러리/20261209_153000_2/').endsWith('20261209_153000_2'));
  assert.throws(() => galleryTarget('../../config'), /폴더 이름/);
  assert.throws(() => galleryTarget('20261209_153000/../../x'), /폴더 이름/);
  assert.throws(() => galleryTarget(''), /폴더 이름/);
});

test('실패 기록: 코드·주를 몰라도 남는다', () => {
  const w = buildEntry({ skill: 'weekly-plan', event: 'failed', reason: '캘린더 연결 실패' }, config, at('2026-12-11T06:00:00Z'));
  assert.equal(w.week, '2026-12-07');
  const c = buildEntry({ skill: 'case-note', event: 'failed', reason: '코드 형식 오류' }, config, at('2026-12-08T06:00:00Z'));
  assert.equal(c.runId, 'C_failed_2026-12-08');
  assert.throws(() => buildEntry({ skill: 'case-note', event: 'failed', code: '홍길동', reason: '오류' }, config));
});

test('개인정보 모양: 하이픈 없는 주민번호, 지번·도로명 주소', () => {
  const types = (s) => findPii(s).map((f) => f.type);
  assert.ok(types('주민번호 9001011234567').includes('주민등록번호'));
  assert.ok(types('단계동 123-4 거주').includes('지번주소'));
  assert.ok(types('123번지 거주').includes('지번주소'));
  assert.ok(types('단계로 12, 2층').includes('도로명주소'));
  assert.deepEqual(findPii('앞으로 2주 뒤, 12월 22일 14시 방문, 주 1회 정형외과'), []);
});

test('수정 비율: 마크다운 기호 차이는 수정으로 세지 않는다', () => {
  assert.equal(editRatio('| 날짜 | 내용 |\n|---|---|\n| 12/8 | 회의 |', '날짜 내용\n12/8 회의'), 0);
  assert.equal(editRatio('## 1. 이번 주 한 일', '1. 이번 주 한 일'), 0);
});

test('문서 도구 훅: templates·output 등만 열고, 저장은 output에만', async () => {
  const { checkKordoc } = await import('../scripts/guard-kordoc.mjs');
  const root = path.resolve('C:/office');
  assert.equal(checkKordoc({ file_path: 'C:/office/templates/주간업무일지.hwp' }, root), null);
  assert.equal(checkKordoc({ file_path: 'C:/office/templates/a.hwp', edited_markdown: '# x', output_path: 'C:/office/output/a_2026-12-11.hwp' }, root), null);
  assert.match(checkKordoc({ file_path: 'C:/office/inbox/C-012_1208.md' }, root), /templates·output/); // 잠긴 inbox 우회 차단
  assert.match(checkKordoc({ file_path: 'C:/office/../secret.hwp' }, root), /templates·output/);
  assert.match(checkKordoc({ file_path: 'C:/office/templates/a.hwp', output_path: 'C:/office/templates/a.hwp' }, root), /output 폴더에만/); // 양식 덮어쓰기 차단
  assert.match(checkKordoc({ markdown: '# x', output_path: 'D:/다른곳/a.hwpx' }, root), /output 폴더에만/);
  assert.equal(checkKordoc({ template: 'gian', fields: { 제목: '가' }, output_path: 'C:/office/output/b.hwpx' }, root), null);
});

test('시트 훅: 등록한 시트만, 쓰기는 읽기·쓰기 시트에만', async () => {
  const { checkSheets, findIds } = await import('../scripts/guard-sheets.mjs');
  const W = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd';
  const R = '1ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210zyxw';
  const sheets = [{ name: '실적', id: W, access: 'write' }, { name: '상담일지', id: R, access: 'read' }];
  assert.deepEqual(findIds({ url: `https://docs.google.com/spreadsheets/d/${W}/edit#gid=0` }), [W]);
  assert.equal(checkSheets('mcp__claude_ai_Google_Sheets__read_range', { spreadsheetId: R, range: 'A1:B2' }, sheets), null);
  assert.equal(checkSheets('mcp__claude_ai_Google_Sheets__append_values', { spreadsheetId: W, values: [['a']] }, sheets), null);
  assert.match(checkSheets('mcp__claude_ai_Google_Sheets__update_values', { spreadsheetId: R }, sheets), /읽기 전용/);
  assert.match(checkSheets('mcp__claude_ai_Google_Sheets__read_range', { spreadsheetId: 'X'.repeat(30) }, sheets), /등록하지 않은/);
  assert.match(checkSheets('mcp__claude_ai_Google_Sheets__create_spreadsheet', { title: '새 시트' }, sheets), /어느 시트/);
  assert.equal(checkSheets('mcp__claude_ai_Google_Sheets__search_spreadsheets', { query: '실적' }, sheets), null);
  assert.match(checkSheets('mcp__claude_ai_Google_Sheets__read_range', { spreadsheetId: R }, []), /등록하지 않은/); // 목록이 없으면 막음
});

test('시트 훅: 드라이브로 돌아서 읽기·모르는 주소 모양도 막는다', async () => {
  const { checkSheets, findIds } = await import('../scripts/guard-sheets.mjs');
  const R = '1ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210zyxw';
  const X = 'X'.repeat(30);
  const sheets = [{ name: '상담일지', id: R, access: 'read' }];
  assert.deepEqual(findIds({ url: `https://docs.google.com/spreadsheets/u/0/d/${R}/edit` }), [R]);
  for (const tool of ['mcp__claude_ai_Google_Drive__read_file_content', 'mcp__plugin_claude-for-nonprofits_google-drive__download_file_content']) {
    assert.equal(checkSheets(tool, { fileId: R }, sheets), null);
    assert.match(checkSheets(tool, { fileId: X }, sheets), /등록하지 않은/);
    assert.match(checkSheets(tool, { fileId: 'short' }, sheets), /등록하지 않은/);
    assert.match(checkSheets(tool, {}, sheets), /어느 파일/);
  }
  assert.match(checkSheets('mcp__claude_ai_Google_Sheets__get_values', { spreadsheetId: 'https://example.com/x' }, sheets), /등록하지 않은/);
  // settings.json이 실제로 그 도구들에 훅을 거는지
  const hooks = JSON.parse(fs.readFileSync(new URL('../.claude/settings.json', import.meta.url), 'utf8')).hooks.PreToolUse;
  const guard = hooks.find((h) => h.hooks[0].command.includes('guard-sheets'));
  const matches = (name) => new RegExp(`^(?:${guard.matcher})$`).test(name);
  assert.ok(matches('mcp__claude_ai_Google_Sheets__get_values'));
  assert.ok(matches('mcp__claude_ai_Google_Drive__read_file_content'));
  assert.ok(matches('mcp__plugin_claude-for-nonprofits_google-drive__download_file_content'));
  assert.ok(!matches('mcp__claude_ai_Google_Drive__search_files'));
});

test('드라이브 올리기 훅: 주간업무 초안만 통과', async () => {
  const { checkUpload } = await import('../scripts/guard-drive-upload.mjs');
  assert.equal(checkUpload({ title: '주간업무_2026-12-07 (초안)', textContent: '# 주간업무\n- 회의' }), null);
  assert.match(checkUpload({ title: 'C-012_2026-12-08_상담일지', textContent: '내용' }), /주간업무/);
  assert.match(checkUpload({ title: '주간업무_2026-12-07 (초안)', textContent: '연락처 010-1234-5678' }), /개인정보/);
  assert.match(checkUpload({ title: '주간업무_2026-12-07 (초안)', base64Content: 'eA==' }), /textContent/);
});

test('문서 도구 훅: 칸 이름이 조금 달라도 검사하고, 저장 폴더는 output만', async () => {
  const { checkKordoc } = await import('../scripts/guard-kordoc.mjs');
  const root = path.resolve('office');
  const at2 = (rel) => path.join(root, rel);
  assert.match(checkKordoc({ file_path_a: at2('inbox/메모.hwp'), file_path_b: at2('templates/a.hwp') }, root), /폴더의 파일만/);
  assert.match(checkKordoc({ files: [at2('templates/a.hwp'), 'C:/secret.hwp'] }, root), /폴더의 파일만/);
  assert.equal(checkKordoc({ file_path_a: at2('output/a.hwp'), file_path_b: at2('templates/a.hwp') }, root), null);
  assert.match(checkKordoc({ file_path: at2('templates/a.hwp'), output_dir: at2('templates/x') }, root), /output 폴더에만/);
  assert.equal(checkKordoc({ file_path: at2('templates/a.hwp'), output_dir: at2('output') }, root), null);
  assert.match(checkKordoc({ file_path: at2('templates/a.hwp'), output_path: at2('output') }, root), /output 폴더에만/);
});

test('훅: 이상한 입력에도 통과시키지 않는다', () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts');
  const exit = (file, event) => {
    try {
      execFileSync(process.execPath, [path.join(dir, file)], { input: JSON.stringify(event), stdio: 'pipe' });
      return 0;
    } catch (err) {
      return err.status;
    }
  };
  for (const title of [null, 7, {}]) assert.equal(exit('guard-drive-upload.mjs', { tool_name: 'x__create_file', tool_input: { title } }), 2);
  for (const file of ['guard-drive-upload.mjs', 'guard-kordoc.mjs', 'guard-sheets.mjs']) assert.equal(exit(file, null), 2, file);
});

test('시트 훅: 상담일지 시트는 기관 확인 뒤에만 쓴다', async () => {
  const { checkSheets, noteAllowed } = await import('../scripts/guard-sheets.mjs');
  const id = 'A'.repeat(30);
  const sheets = [{ id, name: '상담일지', skill: 'case-note', access: 'write' }];
  const write = (allow) => checkSheets('mcp__claude_ai_Google_Sheets__append_values', { spreadsheetId: id }, sheets, allow);
  assert.match(write(false), /기관 확인/);
  assert.match(write(undefined), /기관 확인/);
  assert.equal(write(true), null);
  assert.equal(checkSheets('mcp__claude_ai_Google_Sheets__get_values', { spreadsheetId: id }, sheets, false), null);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'case-office-note-'));
  assert.equal(noteAllowed(root), false);
  fs.mkdirSync(path.join(root, 'config'));
  fs.writeFileSync(path.join(root, 'config', 'office.json'), JSON.stringify({ 상담일지_기관확인: { 완료: 'true' } }));
  assert.equal(noteAllowed(root), false); // 글자 "true"는 아님
  fs.writeFileSync(path.join(root, 'config', 'office.json'), JSON.stringify({ 상담일지_기관확인: { 완료: true } }));
  assert.equal(noteAllowed(root), true);
});

test('개인정보 모양: 띄어쓰기·긴 줄표·+82·UTF-16', async () => {
  const { findPii, decodeText } = await import('../scripts/pii-check.mjs');
  for (const s of ['010 - 1234 - 5678', '033) 123-4567', '(033) 123-4567', '+82 10-1234-5678', '+82-33-123-4567', '010–1234–5678']) assert.ok(findPii(s).length, s);
  for (const s of ['2026-12-08 10:00~11:30', '12/8 14:00 팀 회의 30명', '예산 1,234,567원', 'C-012 3회기', '주행거리 12345km']) assert.equal(findPii(s).length, 0, s);
  const types = (s) => findPii(s).map((f) => f.type).join();
  assert.deepEqual([types('033-123-4567'), types('010-1234-5678'), types('123-45-67890'), types('110-123-456789')], ['전화번호', '휴대전화', '사업자등록번호', '계좌번호']);
  assert.ok(findPii(decodeText(Buffer.from('\ufeff연락처 010-1234-5678', 'utf16le'))).length);
  assert.throws(() => decodeText(Buffer.from([1, 0, 2, 0])), /글 파일/);
});

test('실패 기록: 모든 비서가 정해진 사유로만 남긴다', () => {
  assert.equal(buildEntry({ skill: 'performance-entry', event: 'failed', reason: '저장 실패' }, config).skill, 'performance');
  assert.ok(buildEntry({ skill: 'form-fill', event: 'failed', reason: '양식 없음' }, config).runId.startsWith('F_failed_'));
  assert.throws(() => buildEntry({ skill: 'calendar-entry', event: 'entered' }, config), /실패만/);
  assert.throws(() => buildEntry({ skill: 'case-note', event: 'failed', reason: '홍길동 상담 중단' }, config), /다음 중 하나/);
});
