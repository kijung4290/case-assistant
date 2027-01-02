// 화면 검사: 휴대폰 연결. 실제 서버(WebRemote)에 휴대폰처럼 붙어, 쿠키가 지워져도 코드를 다시 묻지 않는지 본다
// 이 PC는 휴대폰이 아니므로 Tailscale에 묻는 답(whois)만 가짜로 준다. Tailscale이 없으면 건너뛴다
const path = require('path'); const { BrowserWindow, session } = require('electron');
const check = require('./check.cjs');
const { WebRemote, tailscaleIp } = require('../../electron/web-remote.cjs');
exports.test = async ({ js, sleep }) => {
  if (!tailscaleIp()) return check('Tailscale이 없어 건너뜀', true);
  const [skills, settings, chats] = await js(`return [await office.listSkills(), await office.getSettings(), await office.listChats()]`);
  let devices = [], phone = 'nPhone1', asked = 0;
  const reply = { status: { ok: true, claude: true, version: '0' }, listSkills: skills, getSettings: { ...settings, sheetLinks: {} }, listChats: { ...chats, agent: null }, voiceStatus: { enabled: false } };
  const web = new WebRemote({
    rendererDir: path.join(__dirname, '..', '..', 'renderer'), getDevices: () => devices, saveDevices: (d) => { devices = d; }, history: () => ({ events: [], approvals: [], busy: false, agent: null }),
    call: async (m) => reply[m] ?? true, whois: async () => { asked += 1; if (phone === '응답 없음') throw new Error(phone); return phone; },
  });
  const started = await web.start(18890); if (!started.ok) return check('휴대폰 웹 열기', false, started.text);
  const ses = session.fromPartition('phone-test'); const w = new BrowserWindow({ show: false, width: 390, height: 780, webPreferences: { session: ses } });
  const errs = []; w.webContents.on('console-message', (e) => { if (e.level === 'error' && !/Failed to load resource/.test(e.message)) errs.push(e.message); });
  const E = (c) => w.webContents.executeJavaScript(`(async()=>{${c}})()`).catch(() => null);
  const at = async (id, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await E(`return !!document.getElementById('${id}') && document.readyState==='complete'`)) return true; return false; };
  const lose = async () => { await ses.clearStorageData(); web.nodes.clear(); };
  const url = started.urls[0] + '/';
  try {
    await w.loadURL(url); check('처음 쓰는 휴대폰은 코드 화면', await at('pairCode'));
    await sleep(700); check('승인 전에는 저절로 들어가지 않음', await at('pairCode'));
    await E(`document.getElementById('pairCode').value='${web.newCode().code}'; document.getElementById('pairForm').requestSubmit()`);
    check('코드를 넣으면 비서실', await at('composer')); check('기기 번호를 기억', devices.length === 1 && devices[0].node === 'nPhone1');
    await lose(); await w.loadURL(url); check('쿠키가 모두 지워져도 코드 없이 열림', await at('composer') && devices.length === 1);
    for (let i = 0; i < 40 && !web.clients.size; i += 1) await sleep(100); check('실시간 연결도 이어짐', web.clients.size > 0);
    phone = '응답 없음'; await lose(); await w.loadURL(url); check('잠깐 확인이 안 되면 코드 화면에서 기다림', await at('pairCode'));
    phone = 'nPhone1'; check('확인되면 저절로 들어감', await at('composer', 12000));
    phone = 'nPhone2'; await lose(); await w.loadURL(url); check('다른 휴대폰은 코드를 물음', await at('pairCode'));
    phone = 'nPhone1'; web.nodes.clear(); check('코드 화면을 열어 둔 채 알아보면 들어감', await at('composer', 12000));
    const { id } = devices[0]; devices = []; web.dropDevice(id); check('PC에서 끊으면 코드 화면', await at('pairCode', 12000));
    await sleep(700); check('끊은 뒤에는 들어가지 못함', await at('pairCode') && !(await E(`return (await fetch('/api/paired')).ok`)));
    check('화면 오류 없음', !errs.length, errs.join(' | '));
  } finally { w.destroy(); await web.stop(); }
};
