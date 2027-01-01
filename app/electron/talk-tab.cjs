// 비서톡 탭. 비서실 창 안에 별도 화면(WebContentsView)으로 띄운다.
// - 대화는 userData/비서톡에만 둔다. 비서실 대화와 섞지 않는다.
// - 비서톡 화면에는 비서실 기능(window.office)이 없다. 비서실이 잠기면 함께 숨고 요청도 거절된다.
// - 본체(talk/host.mjs)는 ../talk-src에서 npm run build로 만든 묶음이다. 탭을 처음 열 때 켠다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { WebContentsView, session } = require('electron');

const BAR_HEIGHT = 34; // 창 제목 줄(탭이 있는 곳)
const talkDir = path.join(__dirname, '..', 'talk');

// 휴대폰 웹 화면으로 내보내는 파일 (이 목록 밖은 보내지 않는다)
const WEB_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' };
const WEB_FILES = { '': 'dist/phone.html', 'dist/': 'dist/phone.html', 'dist/talk.js': 'dist/talk.js', 'dist/phone.js': 'dist/phone.js', 'ui/talk.css': 'ui/talk.css' };
function talkWebFile(name) {
  const key = String(name);
  const file = Object.hasOwn(WEB_FILES, key) ? WEB_FILES[key] : /^ui\/kit\/[\w-]+\.(?:js|css|png|woff2)$/.test(key) ? key : null;
  return file ? { file: path.join(talkDir, file), type: WEB_TYPES[path.extname(file)] } : null;
}

/** 외부 AI로 보내기 전 개인정보 모양 검사. 찾으면 거절 이유를 돌려준다 */
function screenWith(findPii) {
  return (text) => {
    const types = [...new Set(findPii(text).map((f) => f.type))];
    return types.length ? `개인정보로 보이는 내용(${types.join(', ')})이 있어 외부 AI로 보내지 않았어요. 지우고 다시 보내 주세요.` : '';
  };
}

/**
 * 이 PC에 등록된 고정 중계 (없으면 null → 임시 주소를 쓴다).
 * 주소는 비서톡/relay.json에 있다. Tailscale 주소는 키가 필요 없고, Cloudflare 중계의 장치 키는 자격 증명 관리자에 있다.
 */
async function savedRelay(profile, readKey) {
  let endpoint, previous;
  try {
    ({ endpoint, previous } = JSON.parse(fs.readFileSync(path.join(profile, 'relay.json'), 'utf8')));
  } catch (err) {
    if (err.code && err.code !== 'ENOENT') throw new Error('비서톡 고정 연결 설정을 읽지 못했습니다.');
    return null;
  }
  if (/^https:\/\/(?:[a-z0-9-]+\.)+ts\.net:10000$/.test(endpoint)) return { endpoint, ...(typeof previous === 'string' && { previous }) };
  if (!/^https:\/\/office-talk-bridge\.[a-z0-9-]+\.workers\.dev$/.test(endpoint)) return null;
  let key;
  try {
    key = await readKey();
  } catch (err) {
    console.error('비서톡 고정 연결 키:', err.message);
  }
  // 조용히 임시 주소로 바꾸면 승인해 둔 비서가 사라진 것처럼 보이므로 알린다
  if (!/^[\w-]{43}$/.test(key || '')) throw new Error('비서 고정 연결에 쓰는 키를 읽지 못했습니다. 다시 눌러 주세요.');
  return { endpoint, key };
}

class TalkTab {
  /** @param {{ getWindow, profile, version, isLocked, isNight, findPii: () => Promise<Function>, onState: (s) => void, onChanged: () => void, load?: () => Promise<any> }} opts */
  constructor(opts) {
    this.opts = opts;
    this.host = null;
    this.view = null;
    this.starting = null;
    this.autoTimer = null;
    this.active = false;
    this.phase = 'idle';
    this.message = '';
    this.unread = 0;
    this.closed = false;
  }

  state() {
    return { active: this.active ? 'talk' : 'office', phase: this.phase, message: this.message, unread: this.unread };
  }

  set(change) {
    Object.assign(this, change);
    this.opts.onState(this.state());
  }

  /** 본체 켜기 (탭이나 휴대폰에서 처음 쓸 때 한 번) */
  start() {
    if (this.host) return Promise.resolve(this.host);
    if (!this.starting) this.starting = this.boot().finally(() => { this.starting = null; });
    return this.starting;
  }

  async boot() {
    const [{ openHost }, findPii, fixed] = await Promise.all([
      this.opts.load ? this.opts.load() : import(pathToFileURL(path.join(talkDir, 'host.mjs')).href),
      this.opts.findPii(),
      savedRelay(this.opts.profile, this.opts.relayKey),
    ]);
    const host = await openHost({
      profile: this.opts.profile,
      version: this.opts.version,
      parent: this.opts.getWindow,
      screen: screenWith(findPii),
      fixed,
      emit: () => this.changed(),
    });
    if (this.closed) {
      host.close();
      throw new Error('앱을 끝내는 중입니다');
    }
    try {
      host.resume(); // 켜 둔 고정 연결만 잇는다
    } catch (err) {
      host.close();
      throw err;
    }
    clearTimeout(this.autoTimer);
    this.autoTimer = null;
    this.host = host;
    return host;
  }

  /** 로그인 직후 자격 증명 관리자가 늦게 준비돼도 탭을 열 필요 없이 다시 시도한다. */
  scheduleAutoStart(delay = 3000) {
    if (this.closed || this.host || this.autoTimer) return;
    this.autoTimer = setTimeout(async () => {
      this.autoTimer = null;
      if (this.closed || this.host) return;
      try {
        // 등록 전이면 끝내고, 파일이 잠시 잠겨 있으면 다음 시도 때 다시 확인한다.
        for (const file of ['relay.json', path.join('기록', 'talk.sqlite')]) {
          if (!fs.statSync(path.join(this.opts.profile, file), { throwIfNoEntry: false })?.isFile()) return;
        }
        await this.start();
      } catch (err) {
        if (this.closed) return;
        console.error('비서톡 자동 연결:', err.message);
        this.scheduleAutoStart(Math.min(60000, delay * 2));
      }
    }, delay);
  }

  changed() {
    if (this.view) this.view.webContents.send('talk:changed');
    this.opts.onChanged();
    clearTimeout(this.countTimer);
    this.countTimer = setTimeout(async () => {
      if (!this.host || this.closed) return;
      const unread = await this.host.unread().catch(() => 0);
      if (unread !== this.unread) this.set({ unread });
    }, 300);
  }

  async show() {
    if (this.opts.isLocked()) throw new Error('잠겨 있습니다. 비밀번호를 넣어 주세요.');
    this.active = true;
    this.set({ phase: this.view ? 'ready' : 'opening', message: '' });
    try {
      await this.start();
      if (!this.view) await this.createView();
      this.phase = 'ready';
    } catch (err) {
      console.error('비서톡:', err.message);
      this.set({ phase: 'failed', message: /[가-힣]/.test(err.message) ? err.message : '비서톡을 열지 못했습니다. 다시 눌러 주세요.' });
      return this.state();
    }
    // 켜는 동안 잠기거나 다른 탭으로 갔으면 띄우지 않는다
    const visible = this.active && !this.opts.isLocked();
    this.view.setVisible(visible);
    if (visible) {
      this.layout();
      this.view.webContents.focus();
    }
    this.set({});
    return this.state();
  }

  hide() {
    this.active = false;
    if (this.view) this.view.setVisible(false);
    const win = this.opts.getWindow();
    if (win && !win.isDestroyed() && !this.opts.isLocked()) win.webContents.focus();
    this.set({});
    return this.state();
  }

  async createView() {
    const own = session.fromPartition('persist:office-talk'); // 쿠키·저장값도 비서실 화면과 나눈다
    own.setPermissionRequestHandler((_wc, permission, done) => done(permission === 'clipboard-sanitized-write'));
    own.setPermissionCheckHandler((_wc, permission) => permission === 'clipboard-sanitized-write');
    own.removeAllListeners('will-download');
    own.on('will-download', (e) => e.preventDefault());
    const view = new WebContentsView({
      webPreferences: { preload: path.join(talkDir, 'preload.cjs'), session: own, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
    });
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    view.webContents.on('will-navigate', (e) => e.preventDefault());
    if (this.opts.onView) this.opts.onView(view.webContents);
    view.setVisible(false);
    this.opts.getWindow().contentView.addChildView(view);
    this.view = view;
    this.theme();
    await view.webContents.loadFile(path.join(talkDir, 'dist', 'index.html'));
    this.theme();
  }

  theme() {
    if (!this.view) return;
    const night = this.opts.isNight();
    this.view.setBackgroundColor(night ? '#1B1F27' : '#ECEEF2');
    this.view.webContents.send('talk:theme', night);
  }

  layout() {
    const win = this.opts.getWindow();
    if (!this.view || !win || win.isDestroyed()) return;
    const [width, height] = win.getContentSize();
    this.view.setBounds({ x: 0, y: BAR_HEIGHT, width, height: Math.max(0, height - BAR_HEIGHT) });
  }

  /** 비서톡 화면에서 온 요청만 받는다 */
  fromView(event) {
    const wc = this.view && this.view.webContents;
    return !!wc && event.sender === wc && event.senderFrame === wc.mainFrame && event.senderFrame.url === pathToFileURL(path.join(talkDir, 'dist', 'index.html')).href;
  }

  async request(action, params, options) {
    return (await this.start()).request(action, params, options);
  }

  busy() {
    return !!this.host && this.host.busy();
  }

  close() {
    this.closed = true;
    clearTimeout(this.autoTimer);
    clearTimeout(this.countTimer);
    if (this.host) this.host.close();
    this.host = null;
  }
}

module.exports = { TalkTab, savedRelay, talkWebFile, screenWith, BAR_HEIGHT };
