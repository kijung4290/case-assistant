// 화면 검사: 휴대폰. 실제 변환(webIndex)과 화면 파일을 쓰고, 통신만 가짜로
const fs = require('fs'), path = require('path'), http = require('http'); const { BrowserWindow } = require('electron');
const check = require('./check.cjs');
exports.onRun = (run) => { run.say({ kind: 'session', sessionId: '44444444-4444-4444-8444-444444444444' }); run.say({ kind: 'tool', id: 'a', label: '날짜 확인 중' }); run.say({ kind: 'tool_result', id: 'a' }); run.say({ kind: 'text', text: '넣었습니다.\n\n| 차량 | 용무 | 시간 | 거리 | 특이사항 |\n|---|---|---|---|---|\n| 레이(0000) | 물품 수령과 전달 | 09:30~10:20 | 12km | 주유함 |' }); run.end(true); };
exports.test = async ({ js, sleep, shot, until }) => {
  const R = path.join(__dirname, '..', '..', 'renderer'); const { webIndex } = require(path.join(__dirname, '..', '..', 'electron', 'web-remote.cjs'));
  await js(`document.querySelector('.skill[data-name="vehicle-log"]').click()`); await sleep(200); await js(`$('input').value='차량 넣어줘'; $('composer').requestSubmit()`); await until(`!state.busy && $('messages').childElementCount>2`);
  const [skills, settings, chats] = await js(`return [await office.listSkills(), await office.getSettings(), await office.listChats()]`);
  const ev = [{ kind: 'user_message', text: '차량 넣어줘' }, { kind: 'tool', id: 'a', label: '날짜 확인 중' }, { kind: 'tool_result', id: 'a' }, { kind: 'text', text: '넣었습니다.\n\n| 차량 | 용무 | 시간 | 거리 | 특이사항 |\n|---|---|---|---|---|\n| 레이(0000) | 물품 수령과 전달 | 09:30~10:20 | 12km | 주유함 |' }];
  let empty = true; const T = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
  const srv = http.createServer((q, s) => { const p = q.url.split('?')[0];
    if (p === '/') { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return s.end(webIndex(fs.readFileSync(path.join(R, 'index.html'), 'utf8'))); }
    if (p === '/api/events') { s.writeHead(200, { 'content-type': 'text/event-stream' }); return s.write(': hi\n\n'); }
    if (p === '/api/history') return s.end(JSON.stringify({ events: empty ? [] : ev, approvals: [], busy: false, agent: empty ? null : 'vehicle-log' }));
    if (p === '/api/call') { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { const { method } = JSON.parse(b); const r = { status: { ok: true, claude: true, version: '0.16.0' }, listSkills: skills, getSettings: { ...settings, sheetLinks: {} }, listChats: empty ? { ...chats, agent: null } : chats, voiceStatus: { enabled: false } }[method]; s.end(JSON.stringify({ ok: true, result: r ?? true })); }); return; }
    const f = path.join(R, p); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[p.split('.').pop()] }); s.end(fs.readFileSync(f)); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${srv.address().port}/`;
  const w = new BrowserWindow({ show: false, width: 390, height: 780, useContentSize: true }); const snap = async (n) => { if (!process.env.QA_OUT) return; for (let i = 0; i < 2; i++) { w.webContents.invalidate(); await sleep(130); await w.webContents.capturePage(undefined, { stayHidden: true }); } fs.writeFileSync(path.join(process.env.QA_OUT, n + '.png'), (await w.webContents.capturePage(undefined, { stayHidden: true })).toPNG()); };
  const E = (c) => w.webContents.executeJavaScript(`(async()=>{${c}})()`); const errs = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errs.push(e.message); });
  await w.loadURL(url); await sleep(900); await snap('40-phone-home');
  const fits = `const o=[]; for(const b of document.querySelectorAll('button,select,textarea')){const r=b.getBoundingClientRect(); if(r.width&&!b.closest('.sidebar')&&!b.closest('dialog')&&getComputedStyle(b).visibility!=='hidden'&&(r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<-1)) o.push(b.id||b.className)} return {o, scroll: document.documentElement.scrollWidth>innerWidth}`;
  let r = await E(fits); check('휴대폰 첫 화면: 잘린 버튼 없음', !r.o.length && !r.scroll, JSON.stringify(r));
  check('휴대폰은 저절로 자판이 올라오지 않음', (await E(`return document.activeElement.id`)) !== 'input');
  await E(`document.getElementById('toggleSidebar').click()`); await sleep(350); await snap('41-phone-menu');
  check('메뉴에 새 대화·문서 보임, PC 전용 버튼 숨김', await E(`const v=(id)=>document.getElementById(id).getBoundingClientRect().width>0; return v('newChat')&&v('openDocs')&&!v('openSettings')&&!v('openFolder')`));
  await E(`document.getElementById('newChat').click()`); await sleep(300); check('새 대화를 누르면 메뉴가 닫힘', await E(`return document.body.classList.contains('nav-collapsed')`));
  empty = false; await w.loadURL(url); await sleep(900); await snap('42-phone-chat'); r = await E(fits); check('휴대폰 대화: 잘린 버튼 없음', !r.o.length && !r.scroll, JSON.stringify(r));
  check('화면 오류 없음', !errs.length, errs.join(' | ')); srv.close(); w.destroy();
};
