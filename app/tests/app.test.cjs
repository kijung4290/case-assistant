// 실행: npm test (app 폴더에서)
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { parseStreamLine, toolLabel } = require('../electron/stream-parser.cjs');
const { listSkills, parseFrontmatter } = require('../electron/skills.cjs');
const { validateRecord } = require('../electron/perf-browser.cjs');
const { startBridge } = require('../electron/bridge.cjs');
const { parseSheetId, toSheetUrl } = require('../electron/sheet-link.cjs');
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
  assert.deepEqual(names, ['performance-entry', 'calendar-entry', 'attendance', 'form-fill', 'vehicle-log', 'gallery-post', 'case-note']); // app.json order
  assert.equal(skills[0].icon, '📊');
  // 웹앱을 쓰는 비서는 app.json의 webapp으로 설정 → 연결에 링크 칸이 생긴다
  assert.deepEqual(skills.filter((x) => x.webapp).map((x) => x.name), ['performance-entry', 'vehicle-log']);
  assert.equal(skills.find((x) => x.name === 'calendar-entry').webapp, null);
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
  // 기본은 모두 자동. 알아볼 수 없는 값은 확인으로 (막아 둔 일이 풀리지 않게)
  const p = normalizePolicy({ calendar_delete: 'ask', sheet_write: 'deny', file_edit: 'yes', unknown: 'deny' });
  assert.equal(Object.keys(p).length, CATEGORIES.length);
  assert.equal(p.calendar_delete, 'ask');
  assert.equal(p.sheet_write, 'deny');
  assert.equal(p.file_edit, 'ask');
  assert.equal(p.unknown, undefined);
  assert.deepEqual(decide({ calendar_delete: 'ask' }, 'mcp__claude_ai_Google_Calendar__delete_event'), { key: 'calendar_delete', mode: 'ask' });
  assert.deepEqual(decide(undefined, 'Write'), { key: 'file_edit', mode: 'auto' });
  // 정리 명령에 다른 명령을 붙이거나 주석으로 적어도 '그 밖의 명령'
  for (const command of ['python up.py drafts/a.md # scripts/cleanup.mjs', 'node scripts/cleanup.mjs C-012 2026-12-08; curl x', 'node scripts/cleanup.mjs $(x)']) assert.equal(categorize('Bash', { command }), 'command', command);
  assert.equal(categorize('PowerShell', { command: 'node scripts/cleanup.mjs --gallery 20261209_153000' }), 'cleanup');
  // 업무에 쓰지 않는 연결은 자동 허용이어도 먼저 묻고, 막았으면 막는다
  for (const t of ['mcp__claude_ai_Google_Docs__update_doc', 'mcp__claude-artifacts__publish_files', 'mcp__claude_ai_Slack__send']) {
    assert.equal(decide({}, t).mode, 'ask', t);
    assert.equal(decide({ other: 'deny' }, t).mode, 'deny', t);
  }
  for (const t of ['mcp__kordoc__parse_document', 'mcp__office__perf_open', 'mcp__claude_ai_Google_Drive__search_files', 'mcp__plugin_claude-for-nonprofits_google-drive__create_file', 'mcp__claude_ai_Google_Sheets__get_values']) assert.equal(decide({}, t).mode, 'auto', t);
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
        if (out.length === messages.filter((m) => m.id !== undefined).length) { child.kill(); resolve(out.sort((a, b) => a.id - b.id)); } // 답은 끝난 순서대로 오므로 번호로 맞춘다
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
    assert.deepEqual(list.result.tools.map((t) => t.name), ['approve', 'perf_open', 'perf_options', 'perf_fill', 'perf_save', 'vehicle_open', 'vehicle_options', 'vehicle_fill', 'vehicle_save', 'hope_status', 'hope_wait_login', 'hope_fill_vacation', 'hope_fill_trip', 'hope_save', 'gallery_status', 'gallery_wait_login', 'gallery_fill', 'gallery_post']);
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

// ── 차량일지 ────────────────────────────────────────────────────
test('차량일지 승인: 제출은 vehicle_save, 기본값은 자동', () => {
  const { categorize, normalizePolicy, CATEGORIES } = require('../electron/approval-policy.cjs');
  assert.equal(categorize('mcp__office__vehicle_save'), 'vehicle_save');
  assert.equal(categorize('mcp__office__vehicle_fill'), 'other');
  assert.ok(CATEGORIES.some((c) => c.key === 'vehicle_save'));
  assert.equal(normalizePolicy({}).vehicle_save, 'auto');
});

test('차량일지 한 건 검사: 목록 차량·기본값·시간 순서·정수 거리·개인정보', () => {
  const { validateTrip, toDatetimeLocal, isWebAppUrl } = require('../electron/vehicle-browser.cjs');
  const options = { vehicles: ['아반떼(1111)', '레이(3333)', '아반떼(2222)'] };
  const good = validateTrip({ purpose: ' 가정방문 ', destination: '단구동', startTime: '2026-12-14 9:05', endTime: '2026-12-14T10:30:00', distance: '1,204 km' }, options, { driver: '운전원', vehicle: '레이(3333)' });
  assert.equal(good.ok, true, good.errors.join());
  assert.deepEqual(good.record, { vehicle: '레이(3333)', driver: '운전원', purpose: '가정방문', destination: '단구동', startTime: '2026-12-14T09:05', endTime: '2026-12-14T10:30', distance: '1204', special: '' });
  // 말한 값이 기본값보다 먼저
  assert.equal(validateTrip({ ...good.record, vehicle: '아반떼(2222)', driver: '다른사람' }, options, { driver: '운전원', vehicle: '레이(3333)' }).record.driver, '다른사람');
  const bad = validateTrip({ vehicle: '아반떼', purpose: '', destination: 'x', startTime: '2026-02-30T09:00', endTime: '2026-12-14T08:00', distance: '3.5', special: '010-1234-5678' }, options, {});
  assert.equal(bad.ok, false);
  for (const re of [/목록에 없습니다/, /운전원이 필요/, /용무 칸이 필요/, /출발시간/, /정수/, /휴대전화/]) assert.ok(bad.errors.some((e) => re.test(e)), re.source);
  assert.ok(validateTrip({ ...good.record, startTime: '2026-12-14T11:00', endTime: '2026-12-14T10:00' }, options, {}).errors.some((e) => /빠릅니다/.test(e)));
  for (const place of ['단구동 123-4', '무실동 12번지', '○○아파트 101동 202호', '단계로 12']) {
    assert.ok(validateTrip({ ...good.record, destination: place }, options, {}).errors.some((e) => /상세 주소/.test(e)), place);
  }
  for (const place of ['단구동', '원주시청', '행구동 경로당', '2층 회의실']) assert.equal(validateTrip({ ...good.record, destination: place }, options, {}).ok, true, place);
  assert.equal(toDatetimeLocal('2026-12-14 7:30'), '2026-12-14T07:30');
  assert.equal(isWebAppUrl('https://script.google.com/macros/s/AKfy_cb-1/exec'), true);
  assert.equal(isWebAppUrl('https://script.google.com/a/macros/example.or.kr/s/AKfy/exec?usp=sharing'), true);
  assert.equal(isWebAppUrl('https://script.google.com.evil.kr/macros/s/x/exec'), false);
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

// ── AI 연결 ───────────────────────────────────────────────────────
test('AI 연결: 저장값 정리·검사, 구독이면 API 키를 모두 뺀다', () => {
  const ai = require('../electron/ai-provider.cjs');
  assert.deepEqual(ai.normalizeAi({}), { provider: 'subscription', model: '', fastModel: '', baseUrl: '' });
  assert.equal(ai.normalizeAi({ provider: 'evil' }).provider, 'subscription');
  assert.equal(ai.normalizeAi({ provider: 'openrouter', model: 'openai/gpt-5' }).model, 'openai/gpt-5');
  assert.equal(ai.normalizeAi({ provider: 'openrouter', model: 'a b; rm -rf' }).model, ''); // 이상한 모델 이름은 버림
  assert.equal(ai.normalizeAi({ provider: 'custom', baseUrl: 'http://evil.example' }).baseUrl, ''); // http는 내 PC만
  assert.equal(ai.normalizeAi({ provider: 'custom', baseUrl: 'http://127.0.0.1:4000/' }).baseUrl, 'http://127.0.0.1:4000');
  assert.equal(ai.normalizeAi({ provider: 'custom', baseUrl: 'https://user:pw@x.example' }).baseUrl, '');
  assert.deepEqual(ai.checkAi(ai.normalizeAi({})), []);
  assert.match(ai.checkAi(ai.normalizeAi({ provider: 'openrouter' })).join(), /모델 이름/);
  assert.match(ai.checkAi(ai.normalizeAi({ provider: 'custom', model: 'm' })).join(), /주소/);

  const base = { ANTHROPIC_API_KEY: 'old', ANTHROPIC_BASE_URL: 'x', ANTHROPIC_AUTH_TOKEN: 'y', ELECTRON_RUN_AS_NODE: '1', PATH: 'p' };
  const sub = ai.buildEnv(base, ai.normalizeAi({}), '');
  assert.equal(sub.ANTHROPIC_API_KEY, undefined); // 구독: 키가 있으면 요금이 나가므로 뺀다
  assert.equal(sub.ANTHROPIC_BASE_URL, undefined);
  assert.equal(sub.ELECTRON_RUN_AS_NODE, undefined);
  assert.equal(sub.PATH, 'p');

  const anth = ai.buildEnv(base, ai.normalizeAi({ provider: 'anthropic', model: 'claude-sonnet-5-5' }), 'sk-ant-1');
  assert.equal(anth.ANTHROPIC_API_KEY, 'sk-ant-1');
  assert.equal(anth.ANTHROPIC_BASE_URL, undefined);
  assert.equal(anth.ANTHROPIC_MODEL, 'claude-sonnet-5-5');

  const or = ai.buildEnv(base, ai.normalizeAi({ provider: 'openrouter', model: 'openai/gpt-5', fastModel: 'openai/gpt-5-mini' }), 'sk-or-1');
  assert.equal(or.ANTHROPIC_BASE_URL, 'https://openrouter.ai/api');
  assert.equal(or.ANTHROPIC_AUTH_TOKEN, 'sk-or-1');
  assert.equal(or.ANTHROPIC_API_KEY, ''); // 비워 둬야 Anthropic 인증으로 돌아가지 않는다
  assert.equal(or.ANTHROPIC_DEFAULT_SONNET_MODEL, 'openai/gpt-5');
  assert.equal(or.ANTHROPIC_SMALL_FAST_MODEL, 'openai/gpt-5-mini');
  assert.throws(() => ai.buildEnv(base, ai.normalizeAi({ provider: 'deepseek', model: 'deepseek-chat' }), ''), /API 키가 없습니다/);

  assert.equal(ai.modelArg(ai.normalizeAi({}), 'haiku'), 'haiku');
  assert.equal(ai.modelArg(ai.normalizeAi({}), 'openai/gpt-5'), ''); // 구독에는 다른 회사 모델 이름을 넘기지 않음
  assert.equal(ai.modelArg(ai.normalizeAi({ provider: 'zai', model: 'glm-4.6' }), 'opus'), 'glm-4.6');

  const t = ai.testRequest(ai.normalizeAi({ provider: 'zai', model: 'glm-4.6' }), 'k');
  assert.equal(t.url, 'https://api.z.ai/api/anthropic/v1/messages');
  assert.equal(t.init.headers.authorization, 'Bearer k');
  assert.equal(ai.testRequest(ai.normalizeAi({ provider: 'anthropic', model: 'm' }), 'k').init.headers['x-api-key'], 'k');
  assert.ok(ai.publicProviders().every((p) => !('key' in p)));
});

test('AI 연결: Upstage Solar는 Claude Code 엔진 그대로, 주소·키·모델·한도만 바뀐다', () => {
  const ai = require('../electron/ai-provider.cjs');
  const base = { ANTHROPIC_API_KEY: 'old', ANTHROPIC_BASE_URL: 'x', CLAUDE_CODE_MAX_OUTPUT_TOKENS: '1', PATH: 'p' };
  const conf = ai.normalizeAi({ provider: 'upstage', model: 'solar-pro4' });
  assert.deepEqual(ai.checkAi(conf), []);
  assert.match(ai.checkAi(ai.normalizeAi({ provider: 'upstage' })).join(), /solar-pro4/); // 모델을 비우면 예시로 안내
  const env = ai.buildEnv(base, conf, 'up_1');
  assert.equal(env.ANTHROPIC_BASE_URL, 'https://api.upstage.ai');
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, 'up_1');
  assert.equal(env.ANTHROPIC_API_KEY, '');
  for (const k of ['ANTHROPIC_MODEL', 'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL', 'ANTHROPIC_SMALL_FAST_MODEL']) {
    assert.equal(env[k], 'solar-pro4', k); // Claude 모델 이름이 Upstage로 가지 않게
  }
  assert.equal(env.CLAUDE_CODE_MAX_OUTPUT_TOKENS, '131072');
  assert.equal(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW, '262144');
  assert.equal(env.ENABLE_TOOL_SEARCH, 'false'); // 앱 도구를 숨기지 않고 처음부터 보낸다
  assert.throws(() => ai.buildEnv(base, conf, ''), /API 키가 없습니다/);
  // 다른 연결에는 Solar용 한도가 섞이지 않는다
  assert.equal(ai.buildEnv({}, ai.normalizeAi({ provider: 'zai', model: 'glm-4.6' }), 'k').CLAUDE_CODE_AUTO_COMPACT_WINDOW, undefined);
  assert.equal(ai.buildEnv({}, ai.normalizeAi({}), '').CLAUDE_CODE_AUTO_COMPACT_WINDOW, undefined);

  const t = ai.testRequest(conf, 'up_1');
  assert.equal(t.url, 'https://api.upstage.ai/v1/messages');
  assert.equal(t.init.headers.authorization, 'Bearer up_1');
  const pub = ai.publicProviders();
  assert.equal(pub.find((p) => p.id === 'upstage').needsKey, true);
  assert.ok(!pub.find((p) => p.id === 'upstage').models.some((m) => /contributor/.test(m))); // 학습에 쓰이는 모델은 권하지 않음
  assert.equal(pub[0].id, 'subscription'); // 화면 순서에서 빠진 항목은 맨 위로 올라가 버린다
});

test('claude 실행 인자: API 연결은 회사별 모델 이름을 넘긴다', () => {
  const withApi = buildArgs({ mcpConfigPath: 'm.json', model: 'openai/gpt-5', anyModel: true });
  assert.equal(withApi[withApi.indexOf('--model') + 1], 'openai/gpt-5');
  assert.ok(!buildArgs({ mcpConfigPath: 'm.json', model: 'a b', anyModel: true }).includes('--model'));
});

// ── 휴대폰 웹 화면 ─────────────────────────────────────────────────
test('휴대폰 웹: Tailscale 주소·Host 검사, index.html 웹용 변환', () => {
  const { isTailscaleAddress, tailscaleIp, allowedHost, webIndex } = require('../electron/web-remote.cjs');
  assert.equal(isTailscaleAddress('100.101.102.103'), true);
  assert.equal(isTailscaleAddress('::ffff:100.100.1.2'), true);
  assert.equal(isTailscaleAddress('100.63.0.1'), false); // 100.64/10 밖
  assert.equal(isTailscaleAddress('100.128.0.1'), false);
  assert.equal(isTailscaleAddress('192.168.0.10'), false);
  assert.equal(isTailscaleAddress('127.0.0.1'), false);
  assert.equal(isTailscaleAddress('fd7a:115c:a1e0::1'), true);
  assert.equal(tailscaleIp({ eth: [{ family: 'IPv4', internal: false, address: '192.168.0.2' }], ts: [{ family: 'IPv4', internal: false, address: '100.70.1.2' }] }), '100.70.1.2');
  assert.equal(tailscaleIp({ eth: [{ family: 'IPv4', internal: false, address: '192.168.0.2' }] }), null);
  assert.equal(allowedHost('100.70.1.2:8795', '100.70.1.2', 'node.tail1.ts.net'), true);
  assert.equal(allowedHost('node.tail1.ts.net:8795', '100.70.1.2', 'node.tail1.ts.net'), true);
  assert.equal(allowedHost('node:8795', '100.70.1.2', 'node.tail1.ts.net'), true);
  assert.equal(allowedHost('evil.example:8795', '100.70.1.2', 'node.tail1.ts.net'), false); // 주소 흉내(DNS rebinding) 막기
  const html = webIndex(require('node:fs').readFileSync(path.join(__dirname, '..', 'renderer', 'index.html'), 'utf8'));
  assert.ok(html.includes('name="viewport"') && html.includes('href="web.css"'));
  assert.ok(html.indexOf('web-office.js') < html.indexOf('sprites.js') && html.indexOf('sprites.js') < html.indexOf('app.js'));
});

test('휴대폰 웹: 코드로 연결, 열쇠 없으면 거절, 웹에서 못 하는 일은 거절', async (t) => {
  const { WebRemote, tailscaleIp } = require('../electron/web-remote.cjs');
  const ip = tailscaleIp();
  if (!ip) return t.skip('이 PC에 Tailscale 주소가 없어 건너뜀');
  let devices = [];
  const calls = [];
  const web = new WebRemote({
    rendererDir: path.join(__dirname, '..', 'renderer'),
    getDevices: () => devices,
    saveDevices: (d) => { devices = d; },
    history: () => ({ events: [{ kind: 'text', text: '안녕' }], approvals: [], busy: false }),
    call: async (method, args) => {
      calls.push(method);
      if (method === 'status') return { ok: true };
      throw new Error('웹 화면에서는 할 수 없는 일입니다');
    },
    talkFile: require('../electron/talk-tab.cjs').talkWebFile,
  });
  const port = 18000 + Math.floor(Math.random() * 1000);
  const started = await web.start(port);
  assert.equal(started.ok, true, started.text);
  // 인증서를 받을 수 있는 PC면 https(*.ts.net 이름)로, 아니면 http(IP)로 열린다
  const base = started.secure ? started.urls[0] : `http://${ip}:${port}`;
  if (started.secure) assert.match(base, /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net:\d+$/);
  try {
    const home = await fetch(`${base}/`);
    assert.match(await home.text(), /연결 코드/); // 열쇠가 없으면 코드 화면
    assert.equal((await fetch(`${base}/api/history`)).status, 401);
    const post = (p, body, headers = {}) => fetch(`${base}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-office': '1', ...headers }, body: JSON.stringify(body) });
    assert.equal((await post('/api/pair', { code: '123456' })).status, 401); // 코드를 만들기 전
    // 비서톡: 승인 전에는 화면도 파일도 주지 않는다
    assert.equal((await fetch(`${base}/talk/dist/`, { redirect: 'manual' })).status, 302);
    assert.equal((await fetch(`${base}/talk/dist/talk.js`)).status, 401);
    const { code } = web.newCode();
    const wrong = code === '000000' ? '111111' : '000000';
    assert.equal((await post('/api/pair', { code: wrong })).status, 401);
    assert.equal((await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) })).status, 403); // 머리글 없는 요청(다른 사이트)
    const ok = await post('/api/pair', { code, name: '시험 폰' });
    assert.equal(ok.status, 200);
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
    if (started.secure) assert.match(ok.headers.get('set-cookie'), /; Secure/); // https에서는 암호화된 연결로만 보내는 쿠키
    assert.equal(devices.length, 1);
    assert.equal(devices[0].name, '시험 폰');
    assert.ok(!JSON.stringify(devices).includes(cookie.split('=')[1])); // 열쇠 자체는 저장하지 않음(해시만)
    assert.equal((await post('/api/pair', { code })).status, 401); // 코드는 한 번만
    const app = await (await fetch(`${base}/`, { headers: { cookie } })).text();
    assert.ok(app.includes('web-office.js'));
    const talk = await fetch(`${base}/talk/`, { headers: { cookie } });
    assert.match(await talk.text(), /<title>비서톡<\/title>/);
    assert.equal((await fetch(`${base}/talk/ui/kit/clay.css`, { headers: { cookie } })).status, 200);
    for (const p of ['host.mjs', 'preload.cjs', 'GENERATED.txt', 'migrations/0001_initial.sql', 'dist/index.html', 'ui/kit/..%2f..%2fhost.mjs', 'constructor']) {
      assert.equal((await fetch(`${base}/talk/${p}`, { headers: { cookie } })).status, 404, p);
    }
    const hist = await (await fetch(`${base}/api/history`, { headers: { cookie } })).json();
    assert.equal(hist.events[0].text, '안녕');
    const st = await (await post('/api/call', { method: 'status' }, { cookie })).json();
    assert.deepEqual(st, { ok: true, result: { ok: true } });
    const bad = await (await post('/api/call', { method: 'saveSettings' }, { cookie })).json();
    assert.equal(bad.ok, false);
    assert.equal((await fetch(`${base}/../electron/main.cjs`, { headers: { cookie } })).status, 404);
    // 작성한 문서 내려받기: 앱 본체가 주지 않는 이름은 404, 쿠키가 없으면 401
    assert.equal((await fetch(`${base}/api/file?name=${encodeURIComponent('../config/office.json')}`, { headers: { cookie } })).status, 404);
    assert.equal((await fetch(`${base}/api/file?name=a.hwp`)).status, 401);
    // fetch는 Host 머리글을 못 바꾸므로 http(s)로 직접 (다른 이름으로 들어온 요청은 거절)
    const spoofed = await new Promise((resolve, reject) => {
      const opts = { host: ip, port, path: '/index.html', headers: { cookie, host: 'evil.example' } };
      if (started.secure) opts.servername = new URL(base).hostname; // 인증서는 *.ts.net 이름으로 확인
      (started.secure ? require('node:https') : http).get(opts, (res) => { res.resume(); resolve(res.statusCode); }).on('error', reject);
    });
    assert.equal(spoofed, 403);
    const out = await post('/api/logout', {}, { cookie });
    assert.equal(out.status, 200);
    assert.equal(devices.length, 0);
  } finally {
    await web.stop();
  }
});

test('휴대폰 웹: 잘못된 쿠키는 무시, 끊은 기기에는 보내지 않음, 멈추면 연결 코드도 없어짐', async () => {
  const { WebRemote, parseCookies } = require('../electron/web-remote.cjs');
  assert.deepEqual(parseCookies('a=%E0%A4%A; office_remote=abc'), { office_remote: 'abc' }); // 잘못된 % 인코딩은 건너뜀
  let devices = [{ id: 'd1' }, { id: 'd2' }];
  const web = new WebRemote({ rendererDir: '.', getDevices: () => devices, saveDevices: (d) => { devices = d; }, history: () => ({}), call: async () => null });
  const sent = { d1: [], d2: [] };
  const ended = [];
  const client = (id) => ({ deviceId: id, res: { write: (t) => sent[id].push(t), end: () => ended.push(id) } });
  web.clients.add(client('d1'));
  web.clients.add(client('d2'));
  web.broadcast('agent:event', { kind: 'text', text: '1' });
  assert.equal(sent.d1.length + sent.d2.length, 2);
  devices = [{ id: 'd1' }]; // PC에서 d2를 끊음
  web.broadcast('agent:event', { kind: 'text', text: '2' });
  assert.equal(sent.d2.length, 1); // 끊은 뒤로는 받지 않음
  assert.deepEqual(ended, ['d2']);
  web.dropDevice('d1');
  assert.equal(web.clients.size, 0);
  web.newCode();
  await web.stop();
  assert.equal(web.code, null); // 다시 열어도 예전 코드는 못 씀
});

test('휴대폰 웹: 승인한 휴대폰은 쿠키를 잃어도 코드를 다시 묻지 않는다', async () => {
  const { WebRemote, sha256 } = require('../electron/web-remote.cjs');
  const PHONE = '100.70.1.9';
  const OTHER = '100.70.1.8';
  const who = { [PHONE]: 'nPhone1', [OTHER]: 'nPhone2' };
  let asked = 0;
  let down = false;
  const token = 'a'.repeat(64);
  const entry = (id, hash, extra) => ({ id, name: '아이폰', hash, created: '2027-01-01T00:00:00.000Z', lastSeen: '2027-01-01T00:00:00.000Z', ...extra });
  let devices = [entry('old', sha256('옛 열쇠')), entry('now', sha256(token))];
  const web = new WebRemote({
    rendererDir: path.join(__dirname, '..', 'renderer'), getDevices: () => devices, saveDevices: (d) => { devices = d; }, history: () => ({ events: [] }), call: async () => 'ok',
    whois: async (a) => { asked += 1; if (down) throw new Error('응답 없음'); return who[a] || null; },
  });
  web.ip = '100.70.1.2';
  const ask = async (url, { from = PHONE, headers = {}, method = 'GET' } = {}) => {
    const out = {};
    const res = { writeHead: (status, h) => { out.status = status; out.headers = h; }, end: (b) => { out.body = String(b || ''); } };
    await web.handle({ url, method, headers: { host: '100.70.1.2:8795', ...headers }, socket: { remoteAddress: `::ffff:${from}` } }, res);
    return out;
  };
  const cookie = { cookie: `office_remote=${token}` };
  const again = () => web.nodes.clear(); // 기억한 시간이 지난 것처럼

  // 예전에 승인한 기기: 기기 번호를 배우기 전에는 쿠키가 있어야 한다
  assert.equal((await ask('/api/paired')).status, 401);
  assert.equal(asked, 0); // 배운 기기가 없으면 물어보지도 않는다
  const home = await ask('/', { headers: cookie });
  assert.match(home.body, /web-office\.js/);
  assert.match(home.headers['set-cookie'], /SameSite=Lax; Path=\/; Max-Age=31536000/); // 열 때마다 기한을 늘린다
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(devices.map((d) => d.node), [undefined, 'nPhone1']);

  // 쿠키가 없어져도 같은 휴대폰이면 그대로 열린다
  assert.equal((await ask('/api/paired')).status, 200);
  const bare = await ask('/');
  assert.match(bare.body, /web-office\.js/);
  assert.equal(bare.headers['set-cookie'], undefined);
  assert.equal((await ask('/api/history', { headers: { cookie: 'office_remote=' + 'b'.repeat(64) } })).status, 200); // 옛 쿠키가 남아 있어도
  assert.equal(asked, 1); // 1분 동안은 다시 묻지 않는다

  // 다른 휴대폰, 다른 사이트가 시킨 요청은 안 된다
  assert.equal((await ask('/api/paired', { from: OTHER })).status, 401);
  assert.match((await ask('/', { from: OTHER })).body, /연결 코드/);
  for (const site of ['cross-site', 'same-site']) assert.equal((await ask('/api/history', { headers: { 'sec-fetch-site': site } })).status, 403, site);
  assert.equal((await ask('/api/call', { method: 'POST' })).status, 403);

  // Tailscale이 잠깐 답하지 못하면 '끊김(401)'이 아니라 '잠시 뒤 다시(503)'
  again();
  down = true;
  assert.equal((await ask('/api/history')).status, 503);
  assert.match((await ask('/')).body, /pair\.js/);
  assert.equal((await ask('/api/history', { headers: cookie })).status, 200); // 쿠키가 있으면 상관없다
  down = false;
  again();
  assert.equal((await ask('/api/history')).status, 200);

  // 같은 휴대폰의 다른 브라우저로 등록한 줄은 하나로 합친다
  devices.push(entry('twin', sha256('b'.repeat(64))));
  await ask('/', { headers: { cookie: 'office_remote=' + 'b'.repeat(64) } });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(devices.map((d) => [d.id, d.node]), [['old', undefined], ['twin', 'nPhone1']]);

  // PC에서 끊으면 기기 번호로도 못 들어온다
  devices = devices.filter((d) => d.id !== 'twin');
  assert.equal((await ask('/api/paired')).status, 401);
});

test('휴대폰 웹: 기기 번호는 휴대폰·태블릿만, 기기가 많으면 오래 안 쓴 것부터 뺀다', () => {
  const { phoneNode, keepRecent } = require('../electron/web-remote.cjs');
  const node = (extra) => ({ Node: { StableID: 'nAb12CNTRL', Addresses: ['100.70.1.9/32'], AllowedIPs: ['100.70.1.9/32'], Hostinfo: { OS: 'iOS' }, ...extra } });
  assert.equal(phoneNode(node()), 'nAb12CNTRL');
  assert.equal(phoneNode(node({ Hostinfo: { OS: 'android' } })), 'nAb12CNTRL');
  assert.equal(phoneNode(node({ Hostinfo: { OS: 'windows' } })), null); // 컴퓨터는 쿠키로만
  assert.equal(phoneNode(node({ AllowedIPs: ['100.70.1.9/32', '0.0.0.0/0'] })), null); // 다른 기기의 통로
  assert.equal(phoneNode(node({ StableID: '' })), null);
  assert.equal(phoneNode({}), null);
  const list = [{ id: 'a', lastSeen: '2027-01-02' }, { id: 'b', lastSeen: '2026-12-01' }, { id: 'c', lastSeen: '2027-01-01' }];
  assert.deepEqual(keepRecent(list, 2).map((d) => d.id), ['a', 'c']);
});

// ── ChatGPT(Codex)·Gemini 엔진 ─────────────────────────────────────
test('Codex 사건 바꾸기: 세션·명령·MCP 도구·말·끝', () => {
  const { parseCodexLine } = require('../electron/engines.cjs');
  const st = {};
  assert.deepEqual(parseCodexLine('{"type":"thread.started","thread_id":"01a25d5c-172c-7f01-9c12-913bcb783ea9"}', st), [{ kind: 'session', sessionId: '01a25d5c-172c-7f01-9c12-913bcb783ea9' }]);
  const cmd = parseCodexLine(JSON.stringify({ type: 'item.started', item: { id: 'item_1', type: 'command_execution', command: "powershell -Command 'node scripts/log.mjs week'" } }), st)[0];
  assert.equal(cmd.kind, 'tool');
  assert.equal(cmd.label, '날짜 확인 중');
  const mcp = parseCodexLine(JSON.stringify({ type: 'item.started', item: { id: 'item_2', type: 'mcp_tool_call', server: 'office', tool: 'perf_fill', arguments: {} } }), st)[0];
  assert.equal(mcp.name, 'mcp__office__perf_fill');
  assert.equal(mcp.label, '실적 칸 채우는 중');
  assert.deepEqual(parseCodexLine(JSON.stringify({ type: 'item.completed', item: { id: 'item_2', type: 'mcp_tool_call', status: 'failed', error: { message: 'x' } } }), st), [{ kind: 'tool_result', id: 'item_2', isError: true }]);
  assert.deepEqual(parseCodexLine(JSON.stringify({ type: 'item.completed', item: { id: 'item_3', type: 'agent_message', text: '목요일' } }), st), [{ kind: 'text', text: '목요일' }]);
  assert.equal(parseCodexLine('{"type":"turn.completed","usage":{}}', st)[0].ok, true);
  assert.equal(parseCodexLine('{"type":"turn.failed","error":{"message":"한도 초과"}}', st)[0].text, '한도 초과');
  assert.deepEqual(parseCodexLine('2026-12-10 ERROR something', st), []); // JSON이 아닌 줄은 버림
});

test('Gemini 사건 바꾸기: 조각 말 모으기·도구 이름 맞추기·끝', () => {
  const { parseGeminiLine } = require('../electron/engines.cjs');
  const st = {};
  assert.deepEqual(parseGeminiLine('{"type":"init","session_id":"s-1","model":"gemini-2.5-pro"}', st), [{ kind: 'session', sessionId: 's-1' }]);
  assert.deepEqual(parseGeminiLine('{"type":"message","role":"user","content":"질문"}', st), []);
  assert.deepEqual(parseGeminiLine('{"type":"message","role":"assistant","content":"실적을 ","delta":true}', st), []);
  assert.deepEqual(parseGeminiLine('{"type":"message","role":"assistant","content":"넣겠습니다.","delta":true}', st), []);
  const tool = parseGeminiLine('{"type":"tool_use","tool_name":"perf_fill","tool_id":"t1","parameters":{}}', st);
  assert.deepEqual(tool[0], { kind: 'text', text: '실적을 넣겠습니다.' }); // 도구 전에 모은 말을 먼저
  assert.equal(tool[1].name, 'mcp__office__perf_fill');
  assert.equal(parseGeminiLine('{"type":"tool_use","tool_name":"run_shell_command","tool_id":"t2","parameters":{"command":"node scripts/log.mjs week"}}', st)[0].label, '날짜 확인 중');
  assert.deepEqual(parseGeminiLine('{"type":"tool_result","tool_id":"t1","status":"error"}', st), [{ kind: 'tool_result', id: 't1', isError: true }]);
  parseGeminiLine('{"type":"message","role":"assistant","content":"끝났습니다.","delta":true}', st);
  const end = parseGeminiLine('{"type":"result","status":"success","stats":{}}', st);
  assert.deepEqual(end.map((e) => e.kind), ['text', 'done']);
  assert.equal(end[1].ok, true);
  assert.equal(parseGeminiLine('{"type":"result","status":"error","error":{"message":"인증 실패"}}', {})[0].text, '인증 실패');
});

test('엔진 실행 인자: 다리 열쇠는 명령줄에 없고, 첫 요청에 비서실 지침', () => {
  const { codexArgs, geminiArgs, geminiSettings, preamble, summarizeError } = require('../electron/engines.cjs');
  const office = { command: 'C:\\app\\사례관리 비서실.exe', args: ['C:\\app\\mcp\\office-mcp.cjs'] };
  const a = codexArgs({ office, model: 'gpt-5.5' });
  assert.ok(a.includes('--json') && a.includes('approval_policy="never"') && a[a.length - 1] === '-');
  assert.ok(a.includes('mcp_servers.office.default_tools_approval_mode="approve"'));
  assert.ok(a.some((x) => x.startsWith('mcp_servers.office.env_vars=') && x.includes('OFFICE_BRIDGE_TOKEN')));
  assert.ok(!/[a-f0-9]{32}/i.test(a.join(' '))); // 열쇠 값 자체는 없음
  assert.equal(a[a.indexOf('-m') + 1], 'gpt-5.5');
  const r = codexArgs({ office, resumeId: 'abc' });
  assert.deepEqual(r.slice(0, 3), ['exec', 'resume', 'abc']);
  assert.ok(r.includes('sandbox_mode="workspace-write"')); // 이어 쓰기에도 같은 샌드박스
  assert.ok(a.some((x) => x.startsWith('shell_environment_policy.exclude=') && x.includes('OFFICE_BRIDGE_*'))); // 셸 명령에는 열쇠를 넘기지 않음
  assert.ok(codexArgs({ noMcp: true, readOnly: true }).includes('sandbox_mode="read-only"'));
  assert.ok(!codexArgs({ noMcp: true }).some((x) => x.startsWith('mcp_servers.')));
  const g = geminiArgs({ resumeId: 'u-1', model: 'gemini-2.5-pro' });
  assert.ok(g.includes('stream-json') && g[g.indexOf('--resume') + 1] === 'u-1');
  const gs = geminiSettings({ office: { ...office, env: { OFFICE_BRIDGE_TOKEN: 't' } }, auth: 'key' });
  assert.equal(gs.security.auth.selectedType, 'gemini-api-key');
  assert.equal(gs.mcpServers.office.trust, true);
  assert.equal(geminiSettings({ office, auth: 'login' }).security.auth.selectedType, 'oauth-personal');
  const pre = preamble([{ name: 'performance-entry', label: '실적 입력' }]);
  assert.match(pre, /CLAUDE\.md/);
  assert.match(pre, /\.claude\/skills\/performance-entry\/SKILL\.md/);
  assert.match(summarizeError('Error authenticating: IneligibleTierError: This client is no longer supported\n    at x'), /no longer supported/);
});

test('AI 연결: ChatGPT·OpenAI·Gemini 연결 방식', () => {
  const ai = require('../electron/ai-provider.cjs');
  const base = { OPENAI_API_KEY: 'old', GEMINI_API_KEY: 'old', ANTHROPIC_API_KEY: 'old' };
  const chat = ai.buildEnv(base, ai.normalizeAi({ provider: 'chatgpt' }), '');
  assert.equal(chat.OPENAI_API_KEY, undefined); // 구독 로그인: 키 변수를 모두 뺀다
  assert.equal(chat.ANTHROPIC_API_KEY, undefined);
  assert.deepEqual(ai.checkAi(ai.normalizeAi({ provider: 'chatgpt' })), []); // 모델은 비워도 됨
  const oa = ai.buildEnv(base, ai.normalizeAi({ provider: 'openai', model: 'gpt-5.5' }), 'sk-proj-1');
  assert.equal(oa.CODEX_API_KEY, 'sk-proj-1');
  assert.equal(oa.ANTHROPIC_BASE_URL, undefined);
  const gm = ai.buildEnv(base, ai.normalizeAi({ provider: 'gemini' }), 'AIza-1');
  assert.equal(gm.GEMINI_API_KEY, 'AIza-1');
  assert.throws(() => ai.buildEnv(base, ai.normalizeAi({ provider: 'gemini' }), ''), /API 키가 없습니다/);
  assert.equal(ai.buildEnv(base, ai.normalizeAi({ provider: 'gemini-login' }), '').GEMINI_API_KEY, undefined);
  assert.equal(ai.modelArg(ai.normalizeAi({ provider: 'chatgpt' }), 'opus'), ''); // 구독 모델 이름을 넘기지 않음
  assert.equal(ai.testRequest(ai.normalizeAi({ provider: 'openai' }), 'k').url, 'https://api.openai.com/v1/models');
  assert.equal(ai.testRequest(ai.normalizeAi({ provider: 'gemini' }), 'k').init.headers['x-goog-api-key'], 'k');
  assert.equal(ai.testRequest(ai.normalizeAi({ provider: 'chatgpt' }), ''), null); // 로그인 방식은 앱이 CLI로 시험
  const pub = ai.publicProviders();
  assert.equal(pub.find((p) => p.id === 'chatgpt').needsKey, false);
  assert.equal(pub.find((p) => p.id === 'openai').needsKey, true);
});

test('엔진 대화 기록 지우기: Codex·Gemini 파일을 세션 ID로 찾아 지운다', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { deleteEngineSessions } = require('../electron/engines.cjs');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'eng-home-'));
  try {
    const cdir = path.join(home, '.codex', 'sessions', '2026', '12', '10');
    fs.mkdirSync(cdir, { recursive: true });
    const id = '01a25d5c-172c-7f01-9c12-913bcb783ea9';
    fs.writeFileSync(path.join(cdir, `rollout-2026-12-10T00-00-00-${id}.jsonl`), '{}');
    fs.writeFileSync(path.join(cdir, 'rollout-2026-12-10T00-00-00-other.jsonl'), '{}');
    const gdir = path.join(home, '.gemini', 'tmp', 'abc', 'chats');
    fs.mkdirSync(gdir, { recursive: true });
    fs.writeFileSync(path.join(gdir, 'session-1.json'), JSON.stringify({ sessionId: 'g-session-1234', messages: [] }));
    fs.writeFileSync(path.join(gdir, 'session-2.json'), JSON.stringify({ sessionId: 'g-other-5678' }));
    fs.writeFileSync(path.join(home, '.gemini', 'tmp', 'abc', 'logs.json'), '[]');
    deleteEngineSessions(home, [id, 'g-session-1234', '../../evil']);
    assert.deepEqual(fs.readdirSync(cdir), ['rollout-2026-12-10T00-00-00-other.jsonl']);
    assert.deepEqual(fs.readdirSync(gdir), ['session-2.json']);
    assert.equal(fs.existsSync(path.join(home, '.gemini', 'tmp', 'abc', 'logs.json')), false);
    assert.equal(deleteEngineSessions(home, []), 0);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test('전체 대화창 → 비서 대화창 연결: 낱말·사진으로 고르기', () => {
  const { routeSkill } = require('../electron/skills.cjs');
  const skills = listSkills(OFFICE);
  assert.ok(skills.find((s) => s.name === 'performance-entry').keywords.includes('실적'));
  assert.equal(routeSkill('오늘 실적 넣어줘', false, skills), 'performance-entry');
  assert.equal(routeSkill('다음 주 화요일 연차 신청해줘', false, skills), 'attendance');
  assert.equal(routeSkill('내일 오후 2시 가정방문 일정 잡아줘', false, skills), 'calendar-entry');
  assert.equal(routeSkill('이번 주 주간업무일지 써줘', false, skills), 'form-fill');
  assert.equal(routeSkill('김장나눔 행사 올려줘', true, skills), 'gallery-post'); // 사진을 붙이면 홈페이지 포토
  assert.equal(routeSkill('어제 상담일지 넣어줘', false, skills), 'case-note');
  assert.equal(routeSkill('안녕하세요', false, skills), null); // 안 맞으면 전체에 그대로
});

test('대화 기록: 암호화 저장·목록·불러오기·지우기(세션 ID 돌려줌)', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { ChatStore, titleFrom } = require('../electron/chat-store.cjs');
  assert.equal(titleFrom('오늘 실적 넣어줘:\n- 홍길동 전화상담'), '오늘 실적 넣어줘:');
  assert.equal(titleFrom('\n📎 사진 3장'), '새 대화');
  assert.ok(titleFrom('가'.repeat(60)).endsWith('…'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chats-'));
  // 시험용 '암호화': 글자를 뒤집어 저장 (실제로는 Windows 보호)
  const enc = (s) => Buffer.from([...s].reverse().join(''), 'utf8');
  const dec = (b) => [...b.toString('utf8')].reverse().join('');
  try {
    const st = new ChatStore({ dir, encrypt: enc, decrypt: dec });
    const a = st.create('실적 넣어줘', { agent: 'performance-entry' });
    a.events = [{ kind: 'user_message', text: '홍길동 실적' }];
    a.sessionIds = ['s-1'];
    st.save(a);
    const b = st.create('안녕', { agent: null });
    st.save(b);
    assert.ok(!fs.readFileSync(path.join(dir, `chat-${a.id}.bin`), 'utf8').includes('홍길동 실적')); // 평문으로 남지 않음
    const st2 = new ChatStore({ dir, encrypt: enc, decrypt: dec }); // 앱을 다시 켜도
    assert.deepEqual(st2.list().map((c) => c.id).sort(), [a.id, b.id].sort());
    assert.equal(st2.load(a.id).events[0].text, '홍길동 실적');
    assert.equal(st2.load(a.id).agent, 'performance-entry');
    assert.equal(st2.list().find((c) => c.id === a.id).agent, 'performance-entry'); // 목록에도 비서가 있어야 대화창별로 나눔
    assert.deepEqual(st2.remove(a.id), ['s-1']); // AI 쪽 기록도 지우도록 세션 ID를 돌려줌
    assert.equal(st2.load(a.id), null);
    assert.equal(st2.list().length, 1);
    assert.throws(() => st2.load('../../evil'), /잘못된 대화/);
    st2.removeAll();
    assert.equal(st2.list().length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('대화 기록: 색인을 못 읽어도 다시 만들고, 모두 지우기는 못 읽는 파일까지 지운다', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { ChatStore } = require('../electron/chat-store.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chats2-'));
  const enc = (s) => Buffer.from(s, 'utf8');
  const dec = (b) => {
    const t = b.toString('utf8');
    if (t.startsWith('BROKEN')) throw new Error('못 읽음');
    return t;
  };
  try {
    const st = new ChatStore({ dir, encrypt: enc, decrypt: dec });
    const a = st.create('하나', { agent: 'attendance' });
    a.sessionIds = ['s-a'];
    st.save(a);
    fs.writeFileSync(path.join(dir, 'index.bin'), 'BROKEN'); // 색인이 깨짐
    fs.writeFileSync(path.join(dir, 'chat-00000000-0000-0000-0000-000000000000.bin'), 'BROKEN'); // 못 읽는 대화 파일
    const st2 = new ChatStore({ dir, encrypt: enc, decrypt: dec });
    assert.deepEqual(st2.list().map((c) => [c.id, c.agent]), [[a.id, 'attendance']]); // 파일에서 다시 만듦
    assert.deepEqual(st2.removeAll(), ['s-a']);
    assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith('chat-')), []); // 못 읽는 파일까지 지움
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('잠금: 비밀번호 해시·확인, 비밀번호 없으면 못 켬, 5번 틀리면 30초', () => {
  const { hashPassword, verifyPassword, normalizeLock, checkNewPassword, Attempts } = require('../electron/app-lock.cjs');
  const l = { enabled: true, ...hashPassword('비서1234') };
  assert.ok(!JSON.stringify(l).includes('비서1234')); // 비밀번호 자체는 저장하지 않음
  assert.equal(verifyPassword('비서1234', l), true);
  assert.equal(verifyPassword('비서1235', l), false);
  assert.equal(verifyPassword('x', { salt: 'bad', hash: 'bad' }), false);
  assert.equal(normalizeLock({ enabled: true }).enabled, false); // 비밀번호 없이는 꺼짐
  assert.equal(normalizeLock(l).enabled, true);
  assert.match(checkNewPassword('12'), /4자 이상/);
  assert.equal(checkNewPassword('1234'), '');
  let t = 0;
  const at = new Attempts(() => t);
  for (let i = 0; i < 4; i++) at.fail();
  assert.equal(at.waitMs(), 0);
  at.fail();
  assert.equal(at.waitMs(), 30000);
  t = 30001;
  assert.equal(at.waitMs(), 0);
});

// ── 음성 모드 ────────────────────────────────────────────────────
test('음성 모드: 기본 꺼짐, 실적·상담일지는 막고 설정으로만 연다', () => {
  const { normalizeVoice, voiceAllowed, DEFAULT_VOICE, DEFAULT_HOTKEY } = require('../electron/voice.cjs');
  const v = normalizeVoice({});
  assert.equal(v.enabled, false);
  assert.equal(v.speak, true);
  assert.equal(v.autoListen, true);
  assert.equal(v.allowPrivate, false);
  assert.equal(v.voiceId, DEFAULT_VOICE);
  assert.equal(v.hotkey, DEFAULT_HOTKEY);
  assert.equal(normalizeVoice({ voiceId: '<script>', hotkey: 'Ctrl+<x>' }).voiceId, DEFAULT_VOICE);
  assert.equal(normalizeVoice({ hotkey: 'Ctrl+한글' }).hotkey, DEFAULT_HOTKEY);
  assert.equal(voiceAllowed(v, 'vehicle-log').ok, false); // 꺼져 있으면 아무 데서도
  const on = normalizeVoice({ enabled: true });
  assert.equal(voiceAllowed(on, 'vehicle-log').ok, true);
  assert.equal(voiceAllowed(on, null).ok, true);
  assert.equal(voiceAllowed(on, 'performance-entry').ok, false);
  assert.equal(voiceAllowed(on, 'case-note').private, true);
  assert.equal(voiceAllowed(normalizeVoice({ enabled: true, allowPrivate: true }), 'case-note').ok, true);
});

test('음성 모드: 읽을 글은 표·코드·기호를 빼고 길면 자른다', () => {
  const { speakableText } = require('../electron/voice.cjs');
  const said = speakableText('## 결과\n\n차량일지를 **제출**했습니다. 🚗\n\n| # | 차량 |\n|---|---|\n| 1 | 레이 |\n\n- 확인은 [시트](https://docs.google.com/x)에서');
  assert.equal(said, '결과 차량일지를 제출했습니다. 확인은 시트에서 자세한 내용은 화면의 표를 봐 주세요.');
  const long = speakableText('가나다라마바사. '.repeat(120));
  assert.ok(long.length < 700 && long.endsWith('나머지는 화면에서 확인해 주세요.'), long.slice(-40));
  assert.equal(speakableText('```\ncode\n```'), '');
});

test('휴대폰 https: tailscale cert 출력에서 인증서 묶음과 키를 나눈다', () => {
  const { splitPem } = require('../electron/web-remote.cjs');
  const c1 = '-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----';
  const c2 = '-----BEGIN CERTIFICATE-----\nBBB\n-----END CERTIFICATE-----';
  const k = '-----BEGIN EC PRIVATE KEY-----\nKKK\n-----END EC PRIVATE KEY-----';
  const r = splitPem(`${c1}\n${c2}\n${k}\n`);
  assert.equal(r.cert, `${c1}\n${c2}\n`);
  assert.equal(r.key, `${k}\n`);
  assert.equal(splitPem(c1), null); // 키가 없으면 https로 열지 않는다
  assert.equal(splitPem('error: cert access denied'), null);
});

// ── 바탕화면 캐릭터 말 걸기 ─────────────────────────────────────────
test('캐릭터 말 걸기: 밤에는 조용히, 시간대·비서에 맞는 말, 최근 말은 되풀이하지 않음', () => {
  const { pickLine, timeLines, normalizePetTalk, nextDelayMs } = require('../electron/pet-talk.cjs');
  const at = (y, m, d, h, min = 0) => new Date(y, m - 1, d, h, min);
  assert.equal(pickLine({ now: at(2026, 12, 15, 22) }), null); // 밤 10시
  assert.equal(pickLine({ now: at(2026, 12, 15, 6) }), null); // 아침 6시
  assert.ok(pickLine({ now: at(2026, 12, 15, 22), force: true })); // "한마디 해 줘"는 밤에도
  assert.ok(timeLines(at(2026, 12, 15, 12)).some((l) => /점심/.test(l))); // 화요일 점심
  assert.ok(timeLines(at(2026, 12, 18, 15)).some((l) => /주간업무일지/.test(l))); // 금요일 오후
  assert.ok(!timeLines(at(2026, 12, 19, 17, 30)).some((l) => /실적/.test(l))); // 토요일엔 실적 알림 없음
  // 차량일지 대화창이면 그 비서 말이 나올 수 있다
  const lines = new Set();
  for (let i = 0; i < 300; i += 1) lines.add(pickLine({ now: at(2026, 12, 15, 10, 30), agent: 'vehicle-log', voice: { enabled: true, hotkey: 'Ctrl+Alt+Space' } }));
  assert.ok([...lines].some((l) => /km|차량일지/.test(l)));
  assert.ok([...lines].some((l) => /Ctrl\+Alt\+Space/.test(l)));
  // 최근에 한 말은 빼고 고른다
  const all = [...lines];
  const recent = all.slice(0, all.length - 1);
  const left = all[all.length - 1];
  const r = () => 0; // 항상 첫 후보
  const picked = pickLine({ now: at(2026, 12, 15, 10, 30), agent: 'vehicle-log', voice: { enabled: true, hotkey: 'Ctrl+Alt+Space' }, recent, random: r });
  assert.ok(!recent.includes(picked) || picked === left);
  assert.deepEqual(normalizePetTalk({}), { enabled: true, freq: 'normal' });
  assert.deepEqual(normalizePetTalk({ enabled: false, freq: 'x' }), { enabled: false, freq: 'normal' });
  assert.equal(nextDelayMs('often', () => 0), 3 * 60000);
  assert.equal(nextDelayMs('rare', () => 1), 60 * 60000);
});

test('시트 칸: 전체 주소와 ID를 똑같이 받는다', () => {
  const id = 'A1b2C3d4E5f6G7h8I9j0_-xyz';
  const url = `https://docs.google.com/spreadsheets/d/${id}/edit`;
  for (const typed of [id, ` ${id} `, url, `${url}#gid=12`, `https://docs.google.com/spreadsheets/u/0/d/${id}/edit`]) {
    assert.equal(parseSheetId(typed), id);
  }
  assert.equal(toSheetUrl(id), url);
  assert.equal(toSheetUrl(`${url}#gid=12`), `${url}#gid=12`); // 탭 위치는 남긴다
  for (const bad of ['', undefined, '상담일지', 'https://example.com/']) {
    assert.equal(parseSheetId(bad), '');
    assert.equal(toSheetUrl(bad), '');
  }
});

test('설정 파일: 깨지면 백업으로 되살리고, 없으면 처음 실행으로 본다', () => {
  const fs = require('node:fs');
  const { readSettings, writeSettings, repairSettings } = require('../electron/settings-store.cjs');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'case-settings-'));
  const file = path.join(dir, 'settings.json');
  const backup = path.join(dir, 'settings.backup.json');
  assert.deepEqual(readSettings(file), { data: {}, status: 'new' });
  assert.equal(repairSettings(file), 'new');
  fs.writeFileSync(file, '{"theme":"night"}'); // 예전 버전이 남긴 파일: 백업이 없으면 만들어 둔다
  assert.equal(repairSettings(file), 'ok');
  assert.deepEqual(JSON.parse(fs.readFileSync(backup, 'utf8')), { theme: 'night' });
  writeSettings(file, { theme: 'light', sheets: [1] });
  assert.equal(fs.existsSync(`${file}.tmp`), false);
  for (const bad of ['{"theme":"li', '', '\u0000\u0000', 'null', '[]']) {
    fs.writeFileSync(file, bad);
    assert.deepEqual(readSettings(file), { data: { theme: 'light', sheets: [1] }, status: 'recovered' });
  }
  assert.equal(repairSettings(file), 'recovered');
  assert.equal(readSettings(file).status, 'ok');
  assert.equal(fs.readFileSync(path.join(dir, 'settings.broken.json'), 'utf8'), '[]');
  fs.writeFileSync(file, 'x');
  fs.writeFileSync(backup, 'x');
  assert.equal(repairSettings(file), 'broken');
  assert.deepEqual(readSettings(file).data, {});
  fs.rmSync(dir, { recursive: true, force: true });
});

test('캐릭터 안경: 비서별 안경 설정과 허용 목록 검사', () => {
  const { GLASSES_OPTIONS, setCharacterGlasses, glassesFor, characterFor } = require('../renderer/sprites.js');
  assert.ok(GLASSES_OPTIONS.some((g) => g.id === '') && GLASSES_OPTIONS.some((g) => g.id === 'black') && GLASSES_OPTIONS.some((g) => g.id === 'sun'));
  setCharacterGlasses({ default: 'black', 'performance-entry': 'round', 'vehicle-log': 'sun', 'calendar-entry': 'invalid-style' });
  assert.equal(glassesFor(null), 'black');
  assert.equal(glassesFor('default'), 'black');
  assert.equal(glassesFor('performance-entry'), 'round');
  assert.equal(glassesFor('vehicle-log'), 'sun');
  assert.equal(glassesFor('calendar-entry'), ''); // 모르는 스타일은 버림
  assert.equal(glassesFor('case-note'), ''); // 지정하지 않은 비서는 안 씀
  assert.equal(characterFor('performance-entry').glasses, 'round');
  assert.equal(characterFor(null).glasses, 'black');
  setCharacterGlasses(null);
  assert.equal(glassesFor(null), '');
  assert.equal(glassesFor('performance-entry'), '');
});

test('승인 방식 안내: 모두 자동 허용이면 확인 없이 진행, 권한 설정 시 해당 항목만 확인 안내', () => {
  const { CATEGORIES, isAllAuto, approvalGuidance, categorize } = require('../electron/approval-policy.cjs');
  const allAuto = Object.fromEntries(CATEGORIES.map((c) => [c.key, 'auto']));
  assert.equal(isAllAuto(allAuto), true);
  assert.equal(isAllAuto({}), false); // 기본은 web_post가 ask
  assert.equal(isAllAuto({ ...allAuto, calendar_delete: 'ask' }), false);
  const autoGuide = approvalGuidance(allAuto);
  assert.match(autoGuide, /모든 권한 자동 허용/);
  assert.match(autoGuide, /되묻거나 확인/);
  const partialGuide = approvalGuidance({ ...allAuto, web_post: 'ask', calendar_delete: 'deny' });
  assert.match(partialGuide, /항목별 확인·제한 적용 중/);
  assert.match(partialGuide, /확인 후 허용: 홈페이지 갤러리 등록/);
  assert.match(partialGuide, /막기: 일정 삭제/);
  assert.match(partialGuide, /나머지 작업은 모두 자동 허용/);
  // google-sheets 하이픈 이름도 인식
  assert.equal(categorize('mcp__plugin_google-sheets__append_values'), 'sheet_write');
  assert.equal(categorize('mcp__plugin_google-sheets__read_range'), 'sheet_read');
});

test('차량일지 캐릭터: 전용 이름 차량이와 자동차 소품', () => {
  const { characterFor, ACCESSORIES } = require('../renderer/sprites.js');
  const ch = characterFor('vehicle-log');
  assert.equal(ch.name, '차량이');
  assert.equal(ch.acc, 'car');
  assert.ok(Array.isArray(ACCESSORIES.car) && ACCESSORIES.car.length === 3);
});

test('비서 답변 마크다운 해석: 표·목록·코드·굵게·안전한 https 링크만 허용', () => {
  const { parseMarkdown, parseInline } = require('../renderer/md-render.js');
  const md = [
    '## 실적 저장 결과',
    '',
    '| # | 대상자 | 결과 |',
    '|---|---|---|',
    '| 1 | 홍** | 저장됨 |',
    '',
    '- **확인**: `보기·고치기` 또는 [시트 열기](https://docs.google.com/spreadsheets/d/abc)',
    '- 위험 링크 [클릭](javascript:alert(1)) 및 <script>alert(1)</script>',
    '- 자동 링크: https://wonjubokji.or.kr/board/board.php?num=1.',
  ].join('\n');
  const blocks = parseMarkdown(md);
  assert.deepEqual(blocks.map((b) => b.type), ['heading', 'table', 'ul']);
  assert.equal(blocks[0].text, '실적 저장 결과');
  assert.deepEqual(blocks[1].headers, ['#', '대상자', '결과']);
  assert.deepEqual(blocks[1].rows, [['1', '홍**', '저장됨']]);
  assert.equal(blocks[2].items.length, 3);
  const inline1 = parseInline(blocks[2].items[0]);
  assert.ok(inline1.some((t) => t.type === 'strong' && t.text === '확인'));
  assert.ok(inline1.some((t) => t.type === 'code' && t.text === '보기·고치기'));
  assert.ok(inline1.some((t) => t.type === 'link' && t.href === 'https://docs.google.com/spreadsheets/d/abc'));
  // javascript: 스킴이나 HTML 태그는 링크로 해석하지 않고 일반 글자로 둔다
  const inline2 = parseInline(blocks[2].items[1]);
  assert.ok(!inline2.some((t) => t.type === 'link'));
  assert.ok(inline2.some((t) => t.type === 'text' && t.text.includes('<script>')));
  // 문장 끝 마침표는 링크 주소에서 떼어 낸다
  const inline3 = parseInline(blocks[2].items[2]);
  assert.ok(inline3.some((t) => t.type === 'link' && t.href === 'https://wonjubokji.or.kr/board/board.php?num=1'));
  assert.ok(inline3.some((t) => t.type === 'text' && t.text === '.'));
});

test('비서톡: 개인정보 모양이 있으면 외부 AI로 보내지 않는다', async () => {
  const { screenWith } = require('../electron/talk-tab.cjs');
  assert.deepEqual(screenWith((s) => (s.includes('1') ? [{ type: '휴대전화' }, { type: '휴대전화' }] : [])).types('1'), ['휴대전화']); // 파일은 종류를 보고 막거나 묻는다
  const { findPii } = await import('../../scripts/pii-check.mjs');
  const screen = screenWith(findPii);
  assert.equal(screen('다음 주 회의 순서를 제안해 줘'), '');
  assert.match(screen('010-0000-0000으로 연락 바람'), /휴대전화/);
  assert.match(screen('900101-1000000'), /주민등록번호/);
  assert.ok(!screen('010-0000-0000').includes('0000')); // 찾은 값은 보여 주지 않는다
});

test('비서톡: 개인용 에이전트톡과 이름·저장 위치·포트를 나눈다', () => {
  const fs = require('node:fs');
  const dir = path.join(__dirname, '..', 'talk');
  for (const f of ['host.mjs', 'dist/talk.js', 'dist/phone.js', 'dist/index.html', 'dist/phone.html']) {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/에이전트톡|AgentTalkPC|19428/.test(text), f);
  }
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'electron', 'main.cjs'), 'utf8'), /getPath\('userData'\), '비서톡'\)/);
  assert.ok(!/office|비서실 대화/.test(fs.readFileSync(path.join(dir, 'preload.cjs'), 'utf8').replace(/^\/\/.*$/gm, '')));
});

test('비서톡: Tailscale 고정 주소만 사용하고 전용 기기 설정은 유지한다', async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { savedRelay } = require('../electron/talk-tab.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'talk-relay-'));
  const write = (endpoint, options={}) => fs.writeFileSync(path.join(dir, 'relay.json'), JSON.stringify({ endpoint, ...options }));
  try {
    assert.equal(await savedRelay(dir), null)
    for (const bad of ['https://office-talk-bridge.example.workers.dev', 'https://pc.example.ts.net', 'https://pc.example.ts.net:8443', 'https://pc.example.ts.net.evil.com:10000']) {
      write(bad);
      assert.equal(await savedRelay(dir), null, bad);
    }
    const endpoint = 'https://pc.example.ts.net:10000';
    write(endpoint);
    assert.deepEqual(await savedRelay(dir), { endpoint });
    write(endpoint, {pickleDevice:'dev1'});
    assert.deepEqual(await savedRelay(dir), { endpoint, pickleDevice:'dev1' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('희망이음 저장 결과: 성공 문구를 봤을 때만 저장됨', () => {
  const { saveVerdict } = require('../electron/hope-browser.cjs');
  for (const m of [['저장하시겠습니까?', '저장되었습니다.'], ['정상적으로 저장하였습니다.'], ['신청이 완료되었습니다. 결재함에서 확인해 주세요.']]) assert.equal(saveVerdict(m), 'saved', m.join());
  for (const m of [['저장하시겠습니까?', '오류가 발생했습니다.'], ['잔여 연차일수를 초과하였습니다.'], ['이미 신청된 기간입니다.'], ['이미 등록되었습니다.'], ['휴가구분을 선택하십시오.'], ['저장되지 않았습니다.']]) assert.equal(saveVerdict(m), 'failed', m.join());
  for (const m of [[], ['저장하시겠습니까?'], ['처리 중입니다']]) assert.equal(saveVerdict(m), 'unknown', m.join());
});

test('희망이음 저장: 채우기에 실패했거나 화면 값이 바뀌었으면 저장하지 않는다', async () => {
  const { HopeBrowser } = require('../electron/hope-browser.cjs');
  const asked = [];
  const calls = [];
  const hope = new HopeBrowser({ getDefaults: () => ({ phone: '010-0000-0000', proxy: '' }), saveMode: () => 'ask', requestSaveApproval: async (i) => { asked.push(i); return true; }, onSaved: () => calls.push('saved') });
  const page = { filled: { 기간: '20270104 0900 ~ 20270104 1800', 사유: '개인 사정' }, messages: ['저장되었습니다.'], fillOk: true, async evaluate(fn) {
    calls.push(fn.name);
    if (fn.name === 'pageFillVacation') return this.fillOk ? { ok: true, summary: { 휴가구분: '년차', ...this.filled, 직무대행자: '(없음)' } } : { ok: false, text: '화면 오류' };
    if (fn.name === 'pageReadBack') return this.filled;
    if (fn.name === 'pageSave') { if (this.broken) throw new Error('연결 끊김'); return { ok: true, messages: this.messages }; }
    throw new Error(fn.name);
  } };
  hope.readyPage = async () => ({ page });
  const vacation = { type: '년차', startDate: '2027-01-04', endDate: '2027-01-04', reason: '개인 사정' };
  assert.equal((await hope.fillVacation(vacation)).ok, true);
  page.fillOk = false;
  assert.equal((await hope.fillVacation(vacation)).ok, false);
  assert.match((await hope.save()).text, /먼저/); // 앞에 채운 신청이 남아 저장되지 않는다
  assert.equal(asked.length, 0);
  page.fillOk = true;
  await hope.fillVacation(vacation);
  page.filled = { ...page.filled, 기간: '20270201 0900 ~ 20270201 1800' };
  const changed = await hope.save();
  assert.ok(changed.saved === false && /기간/.test(changed.text) && !calls.includes('pageSave'));
  await hope.fillVacation(vacation);
  assert.deepEqual([(await hope.save()).saved, calls.at(-1)], [true, 'saved']);
  for (const [messages, broken] of [[[], false], [['저장되었습니다.'], true]]) {
    Object.assign(page, { messages, broken });
    await hope.fillVacation(vacation);
    const r = await hope.save();
    assert.ok(r.ok === false && r.saved === null && /다시 넣지 마세요/.test(r.text));
  }
});

test('로그인 기다리기: 멈추면 바로 끝나고 다음 요청이 막히지 않는다', async () => {
  const { HopeBrowser } = require('../electron/hope-browser.cjs');
  const { GalleryBrowser } = require('../electron/gallery-browser.cjs');
  for (const B of [HopeBrowser, GalleryBrowser]) {
    const b = new B({});
    b.status = async () => ({ ok: false });
    b.connect = async () => ({});
    const t0 = Date.now();
    const waiting = b.exclusive(() => b.waitLogin(300));
    setTimeout(() => b.cancelWait(), 100);
    assert.match((await waiting).text, /멈춰서/);
    assert.equal(await b.exclusive(async () => 'next'), 'next');
    assert.ok(Date.now() - t0 < 2500);
  }
});

test('포토갤러리 등록: 지난 같은 제목 글을 새 글로 보지 않고, 누르다 실패하면 다시 올리지 않게 알린다', async () => {
  const { GalleryBrowser } = require('../electron/gallery-browser.cjs');
  const posted = [];
  const view = (n) => `/jAdmin/board/index.php?cmd=view&b_id=down3&num=${n}`;
  const make = (hrefs, click) => {
    const g = new GalleryBrowser({ saveMode: () => 'auto', onPosted: (i) => posted.push(i) });
    const form = { title: '같은 제목', html: '<div>x</div>', files: ['01.jpg'], notice: false };
    const pg = { url: () => 'https://x/index.php?cmd=write', evaluate: async () => hrefs, waitForNavigation: async () => {}, locator: () => ({ count: async () => 1, click: async (o) => { assert.equal(o.noWaitAfter, true); if (click) throw new Error('Timeout'); } }) };
    g.page = async () => pg;
    g.goto = async () => {};
    g.readForm = async () => form;
    g.lastFill = { value: { title: '같은 제목', body: 'x', photos: ['a/01.jpg'] }, form, before: 120 };
    return g;
  };
  const old = await make([view(98)]).post();
  assert.ok(old.ok === false && old.posted === null && /다시 올리지 마세요/.test(old.text) && !posted.length);
  const fresh = await make([view(121), view(98)]).post();
  assert.ok(fresh.posted === true && String(fresh.num) === '121' && posted.length === 1);
  const g = make([view(121)], true);
  const failed = await g.post();
  assert.ok(failed.posted === null && /다시 올리지 마세요/.test(failed.text) && g.lastFill === null);
});

test('차량일지: 제출하는 순간 크롬이 꺼져도 확인 불가로 알린다', async () => {
  const { VehicleBrowser, SEL } = require('../electron/vehicle-browser.cjs');
  const saved = [];
  const v = new VehicleBrowser({ onSaved: (_x, s) => saved.push(s) });
  v.page = { once() {}, off() {} };
  const values = { vehicle: '레이', driver: '가', purpose: '나', destination: '다', startTime: '2027-01-04T09:00', endTime: '2027-01-04T10:00', distance: '3', special: '' };
  v.filled = values;
  v.ensureFrame = async () => ({ $eval: async () => true, click: async (s) => { assert.equal(s, SEL.submit); v.page = null; throw new Error('closed'); } });
  v.readForm = async () => values;
  const r = await v.save();
  assert.ok(r.saved === null && /다시 넣지 마세요/.test(r.text));
  assert.deepEqual(saved, ['unknown']);
});

test('휴대폰 웹: 여는 중에 끄면 열리지 않고, 놀고 있는 연결이 있어도 바로 꺼진다', async (t) => {
  const { WebRemote, tailscaleIp } = require('../electron/web-remote.cjs');
  const ip = tailscaleIp();
  if (!ip) return t.skip('이 PC에 Tailscale 주소가 없어 건너뜀');
  const web = new WebRemote({ rendererDir: '.', getDevices: () => [], saveDevices() {}, history: () => ({}), call: async () => null });
  t.after(() => web.stop()); // 도중에 실패해도 서버가 남아 검사가 멈추지 않게
  const opening = web.start(18797);
  await web.stop();
  assert.equal((await opening).cancelled, true);
  assert.equal(web.running(), false);
  assert.equal((await web.start(18797)).ok, true);
  const idle = require('node:net').connect(18797, ip);
  idle.on('error', () => {});
  await new Promise((r) => idle.once('connect', r));
  const t0 = Date.now();
  await web.stop();
  assert.ok(Date.now() - t0 < 2000 && !web.running());
});

test('예약: 상주하는 앱에 맞는 실행 조건을 넣는다', () => {
  const { settingsScript } = require('../electron/scheduler.cjs');
  const s = settingsScript(['CaseOffice_abcd1234', 'CaseOffice_00000000']);
  for (const part of ["'CaseOffice_abcd1234','CaseOffice_00000000'", "ExecutionTimeLimit='PT0S'", "MultipleInstances='Parallel'", 'StopIfGoingOnBatteries=$false']) assert.ok(s.includes(part), part);
  assert.throws(() => settingsScript(["x'; rm"]), /작업 이름/);
});

test('사진 첨부: 도중에 실패하면 먼저 저장한 사진도 지운다', () => {
  const { savePhotos } = require('../electron/photo-inbox.cjs');
  const office = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-fail-'));
  const img = { name: 'a.jpg', type: 'image/jpeg', data: new Uint8Array([1]) };
  let n = 0;
  assert.throws(() => savePhotos(office, [img, img], { encode: (i) => { n += 1; if (n === 2) throw new Error('읽을 수 없음'); return i; } }), /읽을 수 없음/);
  assert.deepEqual(fs.readdirSync(path.join(office, 'inbox', '갤러리')), []);
});

test('대화 보관: 한꺼번에 못 읽는 동안에는 목록을 덮어쓰지 않는다', () => {
  const { ChatStore } = require('../electron/chat-store.cjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-lost-'));
  let broken = false;
  const open = () => new ChatStore({ dir, encrypt: (s) => Buffer.from(s), decrypt: (b) => { if (broken) throw new Error('DPAPI'); return b.toString(); } });
  const a = open();
  a.save(a.create('첫 대화'));
  broken = true;
  const b = open();
  assert.equal(b.list().length, 0);
  b.save(b.create('새 대화'));
  broken = false;
  assert.deepEqual(open().list().map((c) => c.title).sort(), ['새 대화', '첫 대화']);
});

test('답변 표시: 하위 목록, 이어지는 번호, 작은 제목', () => {
  const { parseMarkdown } = require('../renderer/md-render.js');
  const [list, next, head] = parseMarkdown('1. 가\n   - 나\n   - 다\n2. 라\n\n3. 마\n\n#### 참고');
  assert.deepEqual(list, { type: 'ol', items: ['가', '라'], subs: { 0: [{ type: 'ul', items: ['나', '다'] }] } });
  assert.deepEqual(next, { type: 'ol', items: ['마'], start: 3 });
  assert.deepEqual([head.type, head.text], ['heading', '참고']);
});

test('비서 연결: 낱말 수가 같으면 더 구체적인 낱말이 맞은 비서로', () => {
  const { routeSkill, listSkills } = require('../electron/skills.cjs');
  const skills = listSkills(path.join(__dirname, '..', '..'));
  assert.equal(routeSkill('상담일지 써줘: 오늘 일정 조율로 전화 상담함', false, skills), 'case-note');
  for (const s of skills) assert.equal(JSON.stringify(s).includes('설정 → 포토갤러리'), false);
});

test('AI 오류 까닭: errors 배열로 와도 보여 준다', () => {
  const { parseStreamLine } = require('../electron/stream-parser.cjs');
  const [ev] = parseStreamLine(JSON.stringify({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['No conversation found with session ID: x'] }));
  assert.ok(ev.ok === false && /No conversation found/.test(ev.text));
});
