// 실행: npm test (app 폴더에서)
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { parseStreamLine, toolLabel } = require('../electron/stream-parser.cjs');
const { listSkills, parseFrontmatter } = require('../electron/skills.cjs');
const { validateRecord } = require('../electron/perf-browser.cjs');
const { startBridge } = require('../electron/bridge.cjs');
const { buildArgs } = require('../electron/agent.cjs');

const OFFICE = path.resolve(__dirname, '..', '..');

test('stream-json 해석: 세션·글·도구·결과', () => {
  assert.deepEqual(parseStreamLine('{"type":"system","subtype":"init","session_id":"s1"}'), [{ kind: 'session', sessionId: 's1' }]);
  assert.deepEqual(parseStreamLine('{"type":"system","subtype":"ui_status"}'), []);
  const a = parseStreamLine(JSON.stringify({ type: 'assistant', message: { content: [
    { type: 'thinking', thinking: '...' },
    { type: 'text', text: '정리할게요' },
    { type: 'tool_use', id: 't1', name: 'PowerShell', input: { command: 'node scripts/log.mjs week' } },
  ] } }));
  assert.deepEqual(a.map((e) => e.kind), ['text', 'tool']);
  assert.equal(a[1].label, '날짜 확인 중');
  assert.deepEqual(parseStreamLine('{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t1","is_error":true}]}}'), [{ kind: 'tool_result', id: 't1', isError: true }]);
  const done = parseStreamLine('{"type":"result","subtype":"success","is_error":false,"result":"끝","session_id":"s2"}')[0];
  assert.equal(done.ok, true);
  assert.equal(done.sessionId, 's2');
  assert.deepEqual(parseStreamLine('깨진 줄'), []);
  assert.equal(toolLabel('mcp__office__perf_fill', {}), '실적 칸 채우는 중');
  assert.equal(toolLabel('mcp__claude_ai_Google_Calendar__list_events', {}), '캘린더 읽는 중');
});

test('claude 실행 인자: 구독·승인 도구·이어 쓰기', () => {
  const args = buildArgs({ mcpConfigPath: 'm.json', sessionId: 'abc' });
  assert.ok(args.includes('--permission-prompt-tool') && args.includes('mcp__office__approve'));
  assert.deepEqual(args.slice(-2), ['--resume', 'abc']);
  assert.ok(!buildArgs({ mcpConfigPath: 'm.json' }).includes('--resume'));
  assert.ok(args.includes('--permission-mode') && args[args.indexOf('--permission-mode') + 1] === 'default');
  const withModel = buildArgs({ mcpConfigPath: 'm.json', model: 'haiku' });
  assert.equal(withModel[withModel.indexOf('--model') + 1], 'haiku');
  assert.ok(!buildArgs({ mcpConfigPath: 'm.json', model: '' }).includes('--model'));
  assert.ok(!buildArgs({ mcpConfigPath: 'm.json', model: 'gpt-4' }).includes('--model'));
});

test('스킬 목록: 비서실 폴더의 스킬이 버튼이 된다', () => {
  const skills = listSkills(OFFICE);
  const names = skills.map((s) => s.name);
  assert.deepEqual(names, ['performance-entry', 'calendar-entry', 'attendance', 'form-fill', 'gallery-post', 'case-note']); // app.json order
  assert.equal(skills[0].icon, '📊');
  // 버튼을 누르면 보여 줄 사용 방법은 HELP.md 고정 글 (모든 업무에 있어야 함)
  for (const s of skills) assert.match(s.help, /^# /, `${s.name} HELP.md`);
  assert.ok(skills[0].help.includes('```'), '실적 입력 도움말에 예시가 있어야 함');
  assert.deepEqual(listSkills(path.join(OFFICE, '없는 폴더')), []);
  assert.equal(parseFrontmatter('---\nname: x\ndescription: "설명"\n---\n본문').description, '설명');
});

test('도움말 글 해석: 제목·목록·예시 블록', () => {
  const { parseHelp } = require('../renderer/help-render.js');
  const blocks = parseHelp('# 제목\n\n설명 **굵게** `코드`\n둘째 줄\n\n## 소제목\n- 하나\n- 둘\n\n```\n오늘 실적 넣어줘\n- 홍길동\n```\n<b>태그</b>');
  assert.deepEqual(blocks.map((b) => b.type), ['h1', 'p', 'h2', 'ul', 'example', 'p']);
  assert.equal(blocks[1].text, '설명 굵게 코드 둘째 줄');
  assert.deepEqual(blocks[3].items, ['하나', '둘']);
  assert.equal(blocks[4].text, '오늘 실적 넣어줘\n- 홍길동'); // 예시 안의 '-'는 목록으로 바꾸지 않음
  assert.equal(blocks[5].text, '<b>태그</b>'); // HTML은 글자 그대로 (textContent로 넣음)
});

test('승인 방식: 도구를 일의 종류로 나누고, 종류별 설정을 따른다', () => {
  const { categorize, normalizePolicy, decide, CATEGORIES } = require('../electron/approval-policy.cjs');
  assert.equal(categorize('mcp__claude_ai_Google_Calendar__create_event'), 'calendar_write');
  assert.equal(categorize('mcp__plugin_claude-for-nonprofits_google-calendar__update_event'), 'calendar_write');
  assert.equal(categorize('mcp__claude_ai_Google_Calendar__delete_event'), 'calendar_delete');
  assert.equal(categorize('mcp__kordoc__patch_document'), 'doc_write');
  assert.equal(categorize('mcp__kordoc__parse_document'), 'other');
  assert.equal(categorize('mcp__claude_ai_Google_Sheets__append_values'), 'sheet_write');
  assert.equal(categorize('mcp__claude_ai_Google_Sheets__read_range'), 'sheet_read');
  assert.equal(categorize('Write'), 'file_edit');
  assert.equal(categorize('PowerShell', { command: 'node scripts/cleanup.mjs C-012 2026-12-08' }), 'cleanup');
  assert.equal(categorize('Bash', { command: 'dir' }), 'command');
  assert.equal(categorize('WebFetch'), 'other');
  // 기본은 모두 자동, 모르는 값은 자동으로 되돌림
  const p = normalizePolicy({ calendar_delete: 'ask', sheet_write: 'deny', file_edit: 'yes', unknown: 'deny' });
  assert.equal(Object.keys(p).length, CATEGORIES.length);
  assert.equal(p.calendar_delete, 'ask');
  assert.equal(p.sheet_write, 'deny');
  assert.equal(p.file_edit, 'auto');
  assert.equal(p.unknown, undefined);
  assert.deepEqual(decide({ calendar_delete: 'ask' }, 'mcp__claude_ai_Google_Calendar__delete_event'), { key: 'calendar_delete', mode: 'ask' });
  assert.deepEqual(decide(undefined, 'Write'), { key: 'file_edit', mode: 'auto' });
});

test('희망이음 휴가: 구분·기본 시간·반가·연락처는 설정값', () => {
  const { normalizeVacation } = require('../electron/hope-browser.cjs');
  const d = { phone: '010-1234-5678', proxy: '김대행' };
  const a = normalizeVacation({ type: '연차', startDate: '2026-12-16', reason: '개인 사유' }, d);
  assert.equal(a.ok, true);
  assert.deepEqual([a.value.type, a.value.startTime, a.value.endTime, a.value.endDate, a.value.phone, a.value.proxy], ['년차', '09:00', '18:00', '2026-12-16', '01012345678', '김대행']);
  const b = normalizeVacation({ type: '오후반차', startDate: '2026-12-18', endDate: '2026-12-19', reason: '병원' }, d);
  assert.deepEqual([b.value.type, b.value.startTime, b.value.endTime, b.value.endDate], ['오후', '14:00', '18:00', '2026-12-18']); // 반가는 하루
  assert.equal(normalizeVacation({ type: '년차', startDate: '2026-12-16', reason: 'x' }, {}).errors.some((e) => e.includes('비상연락처')), true);
  assert.equal(normalizeVacation({ type: '휴무', startDate: '2026-02-30' }, d).errors.length >= 3, true);
  assert.match(normalizeVacation({ type: '년차', startDate: '2026-12-16', startTime: '18:00', endTime: '09:00', reason: 'x' }, d).errors.join(), /늦어야/);
});

test('희망이음 출장: 구분 코드·필수 칸·첨부 검사', () => {
  const { normalizeTrip } = require('../electron/hope-browser.cjs');
  const ok = normalizeTrip({ type: '시내', startDate: '2026-12-17', place: '원주시청', purpose: '통합사례회의', members: ['김영희', ' ', '이철수'], edu: 'Y' });
  assert.equal(ok.ok, true);
  assert.deepEqual([ok.value.code, ok.value.typeLabel, ok.value.startTime, ok.value.endTime, ok.value.edu], ['03', '시내출장', '09:00', '18:00', 'Y']);
  assert.deepEqual(ok.value.members, ['김영희', '이철수']);
  const bad = normalizeTrip({ type: '우주', startDate: '2026-12-17', attachPath: 'C:/없는/공문.pdf' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes('출장구분')) && bad.errors.some((e) => e.includes('장소')) && bad.errors.some((e) => e.includes('첨부 파일을 찾을 수')));
  assert.ok(normalizeTrip({ type: '국내', startDate: '2026-12-17', place: 'a', purpose: 'b', attachPath: __filename }).errors.some((e) => e.includes('첨부는')));
});

test('예약 실행: 검사와 작업 스케줄러 인자', () => {
  const { normalizeSchedules, createArgs, describeSchedule } = require('../electron/scheduler.cjs');
  const models = ['', 'opus', 'sonnet', 'haiku'];
  const [s] = normalizeSchedules([{ name: '주간업무일지', days: ['FRI', 'XXX'], time: '16:00', prompt: '써줘', model: 'gpt' }], models);
  assert.deepEqual(s.days, ['FRI']);
  assert.equal(s.model, '');
  assert.match(s.id, /^[a-z0-9]{8}$/);
  assert.equal(describeSchedule(s), '매주 금 16:00');
  const keep = normalizeSchedules([{ ...s }], models)[0];
  assert.equal(keep.id, s.id); // 다시 저장해도 같은 작업을 갱신
  assert.throws(() => normalizeSchedules([{ name: 'a', days: [], time: '16:00', prompt: 'x' }], models), /요일/);
  assert.throws(() => normalizeSchedules([{ name: 'a', days: ['MON'], time: '25:00', prompt: 'x' }], models), /시각/);
  assert.throws(() => normalizeSchedules([{ name: 'a', days: ['MON'], time: '09:00', prompt: ' ' }], models), /요청 문장/);
  const args = createArgs(s, { exe: 'C:\\Program Files\\App\\app.exe', args: [] });
  assert.deepEqual(args.slice(0, 10), ['/Create', '/F', '/TN', `CaseOffice_${s.id}`, '/SC', 'WEEKLY', '/D', 'FRI', '/ST', '16:00']);
  assert.equal(args[11], `"C:\\Program Files\\App\\app.exe" --scheduled=${s.id}`);
});

test('실적 한 건 검사: 목록에 있는 값만, 날짜는 실제 날짜', () => {
  const options = { gender: ['남성', '여성'], care: ['일반'], work: ['상담', '정보제공'], manager: ['박주임'], counselingType: ['대면', '비대면'] };
  const good = validateRecord({ participant: ' 홍길동 ', date: '2026-12-09', gender: '여성', work: '상담', counselingType: '비대면', notes: '안부 확인' }, options);
  assert.equal(good.ok, true);
  assert.equal(good.record.participant, '홍길동');
  const bad = validateRecord({ participant: '', date: '2026-02-30', gender: '', work: '방문상담' }, options);
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 4);
  assert.ok(bad.errors.some((e) => e.includes('방문상담') && e.includes('상담, 정보제공')));
});

test('로컬 다리: 토큰이 틀리면 거절, 맞으면 처리', async () => {
  const bridge = await startBridge({ '/echo': async (b) => ({ ok: true, got: b.x }) });
  const post = (token, route = '/echo') => new Promise((resolve, reject) => {
    const req = http.request(bridge.url + route, { method: 'POST', headers: { 'x-office-token': token, 'content-type': 'application/json' } }, (res) => {
      let s = '';
      res.on('data', (c) => { s += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(s) }));
    });
    req.on('error', reject);
    req.end(JSON.stringify({ x: 1 }));
  });
  try {
    assert.equal((await post('wrong')).status, 403);
    assert.deepEqual((await post(bridge.token)).body, { ok: true, got: 1 });
    assert.equal((await post(bridge.token, '/nope')).status, 404);
    assert.match(bridge.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  } finally {
    bridge.close();
  }
});

test('MCP 서버: 도구 목록, 승인 전달, 앱 연결이 끊기면 거절(fail-closed)', async () => {
  let approveBody = null;
  const bridge = await startBridge({
    '/approve': async (b) => { approveBody = b; return { behavior: 'allow', updatedInput: b.input }; },
    '/perf/fill': async () => ({ ok: false, text: '잠겨 있습니다' }),
  });
  const rpc = (env, messages) => new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'mcp', 'office-mcp.cjs')], { env: { ...process.env, ...env } });
    const out = [];
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        out.push(JSON.parse(buf.slice(0, i)));
        buf = buf.slice(i + 1);
        if (out.length === messages.filter((m) => m.id !== undefined).length) { child.kill(); resolve(out); }
      }
    });
    for (const m of messages) child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
  });
  try {
    const env = { OFFICE_BRIDGE_URL: bridge.url, OFFICE_BRIDGE_TOKEN: bridge.token };
    const [init, list, approve, fill] = await rpc(env, [
      { id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { method: 'notifications/initialized' },
      { id: 2, method: 'tools/list' },
      { id: 3, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: 'Bash', input: { command: 'x' } } } },
      { id: 4, method: 'tools/call', params: { name: 'perf_fill', arguments: { participant: 'a', date: '2026-12-09', gender: '여성' } } },
    ]);
    assert.equal(init.result.serverInfo.name, 'office');
    assert.deepEqual(list.result.tools.map((t) => t.name), ['approve', 'perf_open', 'perf_options', 'perf_fill', 'perf_save', 'hope_status', 'hope_wait_login', 'hope_fill_vacation', 'hope_fill_trip', 'hope_save', 'gallery_status', 'gallery_wait_login', 'gallery_fill', 'gallery_post']);
    assert.deepEqual(JSON.parse(approve.result.content[0].text), { behavior: 'allow', updatedInput: { command: 'x' } });
    assert.equal(approveBody.tool_name, 'Bash');
    assert.equal(fill.result.isError, true);

    const [denied] = await rpc({ OFFICE_BRIDGE_URL: bridge.url, OFFICE_BRIDGE_TOKEN: 'wrong' }, [
      { id: 1, method: 'tools/call', params: { name: 'approve', arguments: { tool_name: 'Bash', input: {} } } },
    ]);
    assert.equal(JSON.parse(denied.result.content[0].text).behavior, 'deny');
  } finally {
    bridge.close();
  }
});

// ── 포토갤러리 ────────────────────────────────────────────────────
test('포토갤러리 승인: 홈페이지 등록은 web_post, 기본값은 확인(ask)', () => {
  const { categorize, normalizePolicy, CATEGORIES } = require('../electron/approval-policy.cjs');
  assert.equal(categorize('mcp__office__gallery_post'), 'web_post');
  assert.equal(categorize('mcp__office__gallery_fill'), 'other');
  assert.ok(CATEGORIES.some((c) => c.key === 'web_post'));
  assert.equal(normalizePolicy({}).web_post, 'ask'); // 저장값이 없으면 확인
  assert.equal(normalizePolicy({ web_post: 'yes' }).web_post, 'ask'); // 이상한 값도 확인으로
  assert.equal(normalizePolicy({ web_post: 'auto' }).web_post, 'auto'); // 사용자가 직접 고른 값은 따른다
  assert.equal(normalizePolicy({}).perf_save, 'auto'); // 다른 종류의 기본값은 그대로 자동
});

test('포토갤러리 글 정리: 팀명·사진 장수·확장자·위치·개인정보', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { normalizePost } = require('../electron/gallery-browser.cjs');
  const office = fs.mkdtempSync(path.join(os.tmpdir(), 'gallery-'));
  const dir = path.join(office, 'inbox', '갤러리', '20261209_150000');
  fs.mkdirSync(dir, { recursive: true });
  const photo = (n, ext = '.jpg') => { const f = path.join(dir, `${n}${ext}`); fs.writeFileSync(f, 'x'); return f; };
  const opts = { team: '행복2팀', galleryDir: path.join(office, 'inbox', '갤러리') };
  try {
    const ok = normalizePost({ title: '김장나눔 진행', body: '1. 프로그램명 : 김장나눔', photos: [photo('01'), photo('02')] }, opts);
    assert.equal(ok.ok, true, ok.errors.join());
    assert.equal(ok.value.title, '[행복2팀] 김장나눔 진행');
    assert.equal(ok.value.photos.length, 2);
    assert.equal(normalizePost({ title: '[이음팀] 후원', body: 'x', photos: [photo('03')] }, opts).value.title, '[이음팀] 후원'); // 이미 팀명이 있으면 그대로
    assert.equal(normalizePost({ title: '행사', body: 'x', photos: [photo('04')] }, { ...opts, team: '[행복1팀]' }).value.title, '[행복1팀] 행사');
    // 사진: 없음 / 10장 / 확장자 / inbox/갤러리 밖 / 없는 파일
    assert.match(normalizePost({ title: 't', body: 'b', photos: [] }, opts).errors.join(), /사진이 없습니다/);
    const ten = Array.from({ length: 10 }, (_, i) => photo(`1${i}`));
    assert.match(normalizePost({ title: 't', body: 'b', photos: ten }, opts).errors.join(), /9장까지/);
    assert.match(normalizePost({ title: 't', body: 'b', photos: [photo('05', '.bmp')] }, opts).errors.join(), /jpg/);
    const outside = path.join(office, 'secret.jpg');
    fs.writeFileSync(outside, 'x');
    assert.match(normalizePost({ title: 't', body: 'b', photos: [outside] }, opts).errors.join(), /inbox\/갤러리/);
    assert.match(normalizePost({ title: 't', body: 'b', photos: [path.join(dir, 'nope.jpg')] }, opts).errors.join(), /찾을 수 없습니다/);
    // 제목·본문 필수, 길이, 공개 게시판에 연락처·주민번호 금지
    assert.match(normalizePost({ title: '', body: '', photos: [photo('06')] }, opts).errors.join(), /제목.*본문|본문/);
    assert.match(normalizePost({ title: 'x'.repeat(120), body: 'b', photos: [photo('07')] }, opts).errors.join(), /100자/);
    assert.match(normalizePost({ title: 't', body: '문의 010-1234-5678', photos: [photo('08')] }, opts).errors.join(), /휴대전화/);
    assert.match(normalizePost({ title: 't', body: '900101-1234567', photos: [photo('09')] }, opts).errors.join(), /주민등록번호/);
    assert.equal(normalizePost({ title: 't', body: '2. 일시 : 2026. 12. 9. (수) 10:00~12:00', photos: [photo('20')] }, opts).ok, true); // 날짜·시간은 개인정보로 보지 않음
  } finally {
    fs.rmSync(office, { recursive: true, force: true });
  }
});

test('포토갤러리 본문: 줄마다 <div>, 빈 줄은 &nbsp;, HTML 이스케이프', () => {
  const { bodyToHtml } = require('../electron/gallery-browser.cjs');
  assert.equal(bodyToHtml('1. 프로그램명 : 김장\n5. 내용 :\n\n<b>감사</b> & 나눔\n'), '<div>1. 프로그램명 : 김장</div>\n<div>5. 내용 :</div>\n<div>&nbsp;</div>\n<div>&lt;b&gt;감사&lt;/b&gt; &amp; 나눔</div>');
  assert.equal(bodyToHtml('\n\n한 줄\r\n'), '<div>한 줄</div>'); // 앞뒤 빈 줄은 없앰, CRLF도 처리
  assert.equal(bodyToHtml(''), '');
});

test('포토갤러리 주소: 포토갤러리 글쓰기·보기·로그인만 허용, 새 글 번호 읽기', () => {
  const { isAllowedUrl, numFromUrl } = require('../electron/gallery-browser.cjs');
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3&cmd=write&page=0'), true);
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3'), true);
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/my_login.php'), true);
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3&cmd=delete&num=1'), false);
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3&cmd=edit&num=1'), false);
  assert.equal(isAllowedUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=sps'), false);
  assert.equal(isAllowedUrl('http://wonjubokji.or.kr/jAdmin/my_login.php'), false);
  assert.equal(isAllowedUrl('https://evil.example/jAdmin/my_login.php'), false);
  assert.equal(numFromUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3&cmd=view&num=2311&page=0'), 2311);
  assert.equal(numFromUrl('https://wonjubokji.or.kr/jAdmin/board_list.php?b_id=down3'), null);
});

test('사진 첨부 저장: 9장·확장자·용량 검사, 앱이 이름을 새로 붙임', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { checkImages, savePhotos, attachmentLine } = require('../electron/photo-inbox.cjs');
  const img = (name, type = 'image/jpeg', size = 10) => ({ name, type, data: new Uint8Array(size) });
  assert.equal(checkImages([img('a.jpg'), img('b.png', 'image/png')]).ok, true);
  assert.match(checkImages(Array.from({ length: 10 }, (_, i) => img(`${i}.jpg`))).errors.join(), /9장까지/);
  assert.match(checkImages([img('a.bmp', 'image/bmp')]).errors.join(), /jpg·png·gif/);
  assert.match(checkImages([img('x.exe', '')]).errors.join(), /jpg·png·gif/);
  assert.match(checkImages([img('a.jpg', 'image/jpeg', 0)]).errors.join(), /빈 파일/);
  assert.match(checkImages([{ name: 'big.jpg', type: 'image/jpeg', data: { byteLength: 21 * 1024 * 1024 } }]).errors.join(), /20MB/);
  const office = fs.mkdtempSync(path.join(os.tmpdir(), 'photos-'));
  try {
    const now = new Date(2026, 11, 9, 15, 30, 0);
    const { dir, files } = savePhotos(office, [img('홍길동_얼굴.jpg'), img('b.png', 'image/png')], { now });
    assert.equal(path.relative(office, dir), path.join('inbox', '갤러리', '20261209_153000'));
    assert.deepEqual(files.map((f) => path.basename(f)), ['01.jpg', '02.png']); // 원래 이름(이용자 이름일 수 있음)은 쓰지 않는다
    assert.equal(savePhotos(office, [img('c.jpg')], { now }).dir.endsWith('20261209_153000_2'), true); // 같은 시각이면 새 폴더
    assert.throws(() => savePhotos(office, [img('a.bmp', 'image/bmp')], { now }), /jpg·png·gif/);
    assert.equal(attachmentLine(files), `[첨부 사진 2장] ${files[0]} | ${files[1]}`);
    assert.equal(attachmentLine([]), '');
  } finally {
    fs.rmSync(office, { recursive: true, force: true });
  }
});

test('비서 이름 바꾸기: 설정 이름이 먼저, 비우면 기본 이름', () => {
  const { characterFor, setCharacterNames, defaultCharacterName } = require('../renderer/sprites.js');
  setCharacterNames({ 'performance-entry': '숫자왕', default: '도우미' });
  assert.equal(characterFor('performance-entry').name, '숫자왕');
  assert.equal(characterFor('performance-entry').body, '#4fbf8a'); // 색·소품은 그대로
  assert.equal(characterFor('calendar-entry').name, '일정이');
  assert.equal(characterFor(null).name, '도우미');
  assert.equal(characterFor('없는-비서').name, '도우미');
  assert.equal(defaultCharacterName('performance-entry'), '실적이');
  setCharacterNames(null);
  assert.equal(characterFor('performance-entry').name, '실적이');
  assert.equal(characterFor(null).name, '사례관리 비서');
});
