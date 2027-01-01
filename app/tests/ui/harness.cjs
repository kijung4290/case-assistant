// 비서실 본체를 실제 설정·자격 증명·예약 작업·비서톡 연결과 나눠 숨긴 창으로 띄운다 (npm run test:ui).
// AI는 가짜로 답한다. QA_OUT 폴더를 주면 화면 캡처도 남긴다.
'use strict';
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { EventEmitter } = require('node:events');
const electron = require('electron');
const { app, BrowserWindow } = electron;

const APP = path.join(__dirname, '..', '..');
const OUT = process.env.QA_OUT || '';
const scenario = require(path.resolve(process.env.QA_SCENARIO));
const profile = process.env.QA_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(), 'qa-office-')); // run.cjs가 만들고 지운다
app.setPath('userData', profile);
process.env.LOCALAPPDATA = path.join(profile, 'local');
fs.mkdirSync(process.env.LOCALAPPDATA, { recursive: true });

// 비서실 폴더 사본 (스킬·스크립트·예시 설정만. 상담 메모·실제 설정은 복사하지 않음)
const office = path.join(profile, 'office');
for (const rel of ['CLAUDE.md', '.claude', 'scripts', 'samples']) fs.cpSync(path.join(APP, '..', rel), path.join(office, rel), { recursive: true });
fs.mkdirSync(path.join(office, 'config'), { recursive: true });
fs.copyFileSync(path.join(APP, '..', 'config', 'office.example.json'), path.join(office, 'config', 'office.json'));
fs.mkdirSync(path.join(office, 'output'), { recursive: true });
fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ officeDir: office, deskPet: false, autoStartHidden: false, ...(scenario.settings || {}) }));

const qa = { runs: [], notifications: [], office, profile, keyDelay: 0 };
class FakeRun extends EventEmitter {
  constructor(opts) { super(); this.opts = opts; this.stopped = false; }
  start() { qa.runs.push(this); setImmediate(() => scenario.onRun && scenario.onRun(this, qa)); return this; }
  say(ev) { this.emit('event', ev); }
  end(ok = true) { if (this.closed) return; this.closed = true; this.emit('event', { kind: 'done', ok, text: ok ? '' : '멈췄습니다.', sessionId: this.sid || null }); this.emit('close'); }
  stop() { this.stopped = true; setTimeout(() => this.end(false), 30); }
}
function stub(rel, exports) {
  const file = require.resolve(path.join(APP, 'electron', rel));
  const m = new Module(file); m.filename = file; m.loaded = true; m.exports = exports; require.cache[file] = m;
}
const realAgent = require(path.join(APP, 'electron', 'agent.cjs'));
stub('agent.cjs', { ...realAgent, AgentRun: FakeRun, findClaude: () => 'C:/fake/claude.exe' });
stub('credential-store.cjs', {
  readUser: async () => null,
  readCredential: async () => { await new Promise((r) => setTimeout(r, qa.keyDelay)); return qa.key ? { user: 'api-key', password: qa.key } : null; },
  saveCredential: async () => {}, removeCredential: async () => {},
});
const realSched = require(path.join(APP, 'electron', 'scheduler.cjs'));
stub('scheduler.cjs', { ...realSched, syncTasks: async () => [] });
const realTalk = require(path.join(APP, 'electron', 'talk-tab.cjs'));
realTalk.TalkTab.prototype.scheduleAutoStart = () => {};
const realDevice = require(path.join(APP, 'electron', 'talk-device.cjs'));
realDevice.TalkDevice.prototype.start = () => {};

const Hidden = new Proxy(BrowserWindow, { construct: (T, [o]) => { const w = new T({ ...o, ...(scenario.size || {}), show: false }); w.show = () => { w.emit('show'); }; w.focus = () => {}; qa.win = qa.win || w; return w; } });
class FakeTray extends EventEmitter { setToolTip() {} setContextMenu() {} destroy() {} }
class FakeNote { constructor(o) { qa.notifications.push(o); } on() {} show() {} static isSupported() { return true; } }
const fake = new Proxy(electron, { get: (t, k) => ({ BrowserWindow: Hidden, Tray: FakeTray, Notification: FakeNote, globalShortcut: { register: () => true, unregister() {}, unregisterAll() {} } }[k] || t[k]) });
const load = Module._load;
Module._load = function (id, ...rest) { return id === 'electron' ? fake : load.call(this, id, ...rest); };

process.on('uncaughtException', (e) => { console.error('UNCAUGHT', e.stack); qa.uncaught = e; });
require(path.join(APP, 'electron', 'main.cjs'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  for (let i = 0; i < 100 && !qa.win; i++) await sleep(50);
  const wc = qa.win.webContents;
  wc.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') console.log('[화면]', e.message); });
  if (wc.isLoading()) await new Promise((r) => wc.once('did-finish-load', r));
  await sleep(900);
  const js = (code) => wc.executeJavaScript(`(async()=>{${code}})()`, true);
  const shot = async (name) => {
    if (!OUT) return;
    for (let k = 0; k < 2; k++) { wc.invalidate(); await js('await new Promise(r=>setTimeout(r,120)); return 1;'); await wc.capturePage(undefined, { stayHidden: true }); } const img = await wc.capturePage(undefined, { stayHidden: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), img.toPNG()); };
  const until = async (code, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await js(`return !!(${code})`)) return true; await sleep(40); } return false; };
  let code = 0;
  try { await scenario.test({ js, shot, until, sleep, qa, win: qa.win, app }); } catch (e) { console.error('실패', e.stack); code = 1; }
  if (globalThis.uiFailed || qa.uncaught) code = 1;
  setTimeout(() => { app.exit(code); }, 100);
});
setTimeout(() => { console.error('시간 초과'); app.exit(2); }, 120000);
