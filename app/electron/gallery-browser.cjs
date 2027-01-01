// 복지관 홈페이지 [자료실 → 포토갤러리] 글쓰기 (게시판 b_id=down3)
// - 크롬은 희망이음과 같은 방식(일반 크롬 + 디버깅 포트 + 전용 프로필)으로 켠다. 프로필을 따로 두어 로그인이 유지된다.
// - 관리자 계정이 최고관리 권한이라, 이 파일은 포토갤러리 글쓰기·목록 읽기만 한다. 삭제·수정·이동·공지글·다른 게시판은 건드리지 않는다.
// - 로그인: Windows 자격 증명 관리자에 저장한 아이디·비밀번호가 있으면 앱이 직접 채운다(에이전트에게 넘기지 않음).
//   없거나 틀리면 사람이 크롬 창에서 직접 로그인한다.
// - 확인 결과(2026-12-09 시험 글): CKEditor 4.4.7 인스턴스 'content', 본문은 줄마다 <div>, 등록하면 새 글 보기 화면으로 이동.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
];
const ORIGIN = 'https://wonjubokji.or.kr';
const BOARD = 'down3';
const LOGIN_URL = `${ORIGIN}/jAdmin/my_login.php`;
const LIST_URL = `${ORIGIN}/jAdmin/board_list.php?b_id=${BOARD}`;
const WRITE_URL = `${ORIGIN}/jAdmin/board_list.php?b_id=${BOARD}&cmd=write&page=0`;
const adminViewUrl = (num) => `${ORIGIN}/jAdmin/board_list.php?b_id=${BOARD}&cmd=view&num=${num}`;
const publicViewUrl = (num) => `${ORIGIN}/board/board.php?b_id=${BOARD}&cmd=view&num=${num}`;

const MAX_PHOTOS = 9; // 글쓰기 화면의 파일 칸 수
const PHOTO_EXTS = ['.jpg', '.jpeg', '.png', '.gif'];
const PHOTO_MAX = 20 * 1024 * 1024;
const TITLE_MAX = 100;
const BODY_MAX = 5000;
const DEFAULT_TEAM = '행복2팀';
const DEFAULT_PORT = 9223; // 희망이음(9222)과 따로

// 공개 게시판이라 연락처·주민번호 모양은 본문·제목에 넣지 않는다
const PII_PATTERNS = [
  [/01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/, '휴대전화 번호'],
  [/\b0\d{1,2}[-.)\s]\d{3,4}[-.\s]\d{4}\b/, '전화번호'],
  [/\b\d{6}[-\s]?[1-8]\d{6}\b/, '주민등록번호'],
];

// ── 입력 정리 (테스트 가능한 순수 함수) ─────────────────────────────
const isInside = (file, dir) => {
  const rel = path.relative(dir, file);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/**
 * 갤러리 글 값 정리.
 * @param {{ title?: string, body?: string, photos?: string[] }} p
 * @param {{ team?: string, galleryDir: string }} opts galleryDir = <비서실>/inbox/갤러리
 */
function normalizePost(p, opts) {
  const errors = [];
  const team = String((opts && opts.team) || DEFAULT_TEAM).trim().replace(/^\[|\]$/g, '') || DEFAULT_TEAM;
  let title = String((p && p.title) || '').replace(/\s+/g, ' ').trim();
  if (!title) errors.push('제목(프로그램명)이 필요합니다');
  else if (!title.startsWith('[')) title = `[${team}] ${title}`;
  if (title.length > TITLE_MAX) errors.push(`제목은 ${TITLE_MAX}자 이내로 줄여 주세요`);

  const body = String((p && p.body) || '').replace(/\r\n?/g, '\n').trim();
  if (!body) errors.push('본문이 필요합니다');
  if (body.length > BODY_MAX) errors.push(`본문은 ${BODY_MAX}자 이내입니다`);
  for (const [re, label] of PII_PATTERNS) {
    if (re.test(title) || re.test(body)) errors.push(`공개 게시판이라 ${label} 모양은 넣을 수 없습니다`);
  }

  const raw = Array.isArray(p && p.photos) ? p.photos.map((x) => String(x || '').trim()).filter(Boolean) : [];
  if (!raw.length) errors.push('사진이 없습니다. 대화창에 사진을 첨부해 주세요 (포토갤러리는 사진이 필요합니다)');
  if (raw.length > MAX_PHOTOS) errors.push(`사진은 ${MAX_PHOTOS}장까지입니다 (지금 ${raw.length}장)`);
  const galleryDir = path.resolve(String((opts && opts.galleryDir) || ''));
  const photos = [];
  for (const item of raw.slice(0, MAX_PHOTOS)) {
    const file = path.resolve(item);
    const name = path.basename(file);
    if (!PHOTO_EXTS.includes(path.extname(file).toLowerCase())) errors.push(`${name}: 사진은 ${PHOTO_EXTS.join('·')}만 됩니다`);
    else if (!isInside(file, galleryDir)) errors.push(`${name}: 앱에 첨부한 사진(inbox/갤러리)만 올릴 수 있습니다`);
    else if (!fs.existsSync(file)) errors.push(`${name}: 파일을 찾을 수 없습니다`);
    else if (fs.statSync(file).size > PHOTO_MAX) errors.push(`${name}: 사진 한 장은 20MB 이하만 됩니다`);
    else photos.push(file);
  }
  if (new Set(photos.map((f) => f.toLowerCase())).size !== photos.length) errors.push('같은 사진이 두 번 들어 있습니다');
  return { ok: !errors.length, errors, value: { title, body, photos } };
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 평문 본문 → 홈페이지 기존 글과 같은 형식(줄마다 <div>, 빈 줄은 <div>&nbsp;</div>) */
function bodyToHtml(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines.map((l) => (l.trim() ? `<div>${escapeHtml(l)}</div>` : '<div>&nbsp;</div>')).join('\n');
}

/** 이 파일이 열어도 되는 주소: 로그인 화면, 포토갤러리 목록·글쓰기·보기 */
function isAllowedUrl(u) {
  let url;
  try {
    url = new URL(u);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || !/^(www\.)?wonjubokji\.or\.kr$/.test(url.hostname)) return false;
  if (url.pathname === '/jAdmin/my_login.php') return true;
  if (url.pathname !== '/jAdmin/board_list.php' || url.searchParams.get('b_id') !== BOARD) return false;
  return ['', 'write', 'view'].includes(url.searchParams.get('cmd') || '');
}

/** 등록 뒤 이동한 주소에서 새 글 번호 */
function numFromUrl(u) {
  try {
    const url = new URL(u);
    const num = url.searchParams.get('num');
    return url.searchParams.get('b_id') === BOARD && url.searchParams.get('cmd') === 'view' && /^\d+$/.test(num || '') ? Number(num) : null;
  } catch {
    return null;
  }
}

// ── 크롬 연결 ────────────────────────────────────────────────────
function portOpen(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/json/version', timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class GalleryBrowser {
  /**
   * @param {{ getTeam: () => string, getGalleryDir: () => string, saveMode: () => string,
   *           requestPostApproval: (info) => Promise<boolean>, getCredential: () => Promise<{user: string, password: string}|null>,
   *           onLoginNeeded: () => void, onPosted: (info) => void, getPort?: () => number }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.browser = null;
    this.work = null; // 이 앱이 쓰는 탭 하나 (사용자의 다른 탭은 건드리지 않음)
    this.lastFill = null;
    this.autoLoginFailedFor = null; // 틀린 비밀번호로 계속 시도해 계정이 잠기지 않게
    this.queue = Promise.resolve();
    this.waitTurn = 0;
  }

  /** [멈춤]을 누르면 로그인 기다리기를 바로 끝낸다 */
  cancelWait() {
    this.waitTurn += 1;
  }

  exclusive(fn) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  port() {
    const p = this.opts.getPort ? Number(this.opts.getPort()) : DEFAULT_PORT;
    return Number.isInteger(p) && p > 1024 && p < 65536 ? p : DEFAULT_PORT;
  }

  profileDir() {
    return path.join(os.homedir(), '.chrome_gallery_profile');
  }

  async connect({ launch = true } = {}) {
    if (this.browser && this.browser.isConnected()) return this.browser;
    const port = this.port();
    if (!(await portOpen(port))) {
      if (!launch) return null;
      const exe = CHROME_PATHS.find((p) => fs.existsSync(p));
      if (!exe) throw new Error('크롬을 찾을 수 없습니다');
      spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${this.profileDir()}`, '--no-first-run', LOGIN_URL], { detached: true, stdio: 'ignore' }).unref();
      for (let i = 0; i < 20 && !(await portOpen(port)); i++) await sleep(500);
    }
    const { chromium } = require('playwright-core');
    this.browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    this.browser.on('disconnected', () => { this.browser = null; this.work = null; });
    return this.browser;
  }

  async page() {
    await this.connect();
    if (this.work && !this.work.isClosed()) return this.work;
    const ctx = this.browser.contexts()[0];
    if (!ctx) throw new Error('크롬 창을 찾지 못했습니다');
    // 막 띄운 크롬의 로그인 탭이 있으면 그것을 쓰고, 없으면 새 탭
    this.work = ctx.pages().find((p) => /wonjubokji\.or\.kr\/jAdmin\/my_login/.test(p.url())) || (await ctx.newPage());
    this.work.on('dialog', (d) => d.dismiss().catch(() => {})); // 예상 못 한 알림창은 닫는다 (삭제 확인 같은 것을 누르지 않도록 '취소')
    return this.work;
  }

  async goto(pg, url) {
    if (!isAllowedUrl(url)) throw new Error('허용하지 않은 주소입니다');
    await pg.goto(url, { waitUntil: 'load', timeout: 30000 });
  }

  // 관리자 화면 글자는 "관리자(아이디)님이⏎로그인 하셨습니다"처럼 줄이 바뀌어 있으므로 공백·줄바꿈을 모두 허용한다
  async loggedIn(pg) {
    if (!/\/jAdmin\//.test(pg.url()) || /my_login\.php/.test(pg.url())) return false;
    return pg.evaluate(() => !document.querySelector('input[name=admin_id]') && /로그아웃|님이\s*로그인\s*하셨습니다/.test(document.body ? document.body.innerText : '')).catch(() => false);
  }

  /** 자료실관리 → 포토갤러리 목록을 열어 로그인을 확인한다 (로그인 화면으로 넘어가면 로그인 안 됨) */
  async openList(pg) {
    await this.goto(pg, LIST_URL);
    return (await this.loggedIn(pg)) && /b_id=down3/.test(pg.url());
  }

  /** 저장한 아이디·비밀번호로 로그인 (같은 비밀번호로는 한 번만 시도) */
  async autoLogin(pg) {
    const cred = await this.opts.getCredential().catch(() => null);
    if (!cred || !cred.user || !cred.password) return false;
    const key = `${cred.user}:${cred.password.length}:${cred.password.slice(-2)}`;
    if (this.autoLoginFailedFor === key) return false;
    if (!/my_login\.php/.test(pg.url())) await this.goto(pg, LOGIN_URL);
    if (!(await pg.$('input[name=admin_id]'))) return this.loggedIn(pg);
    await pg.fill('input[name=admin_id]', cred.user);
    await pg.fill('input[name=admin_pwd]', cred.password);
    await Promise.all([pg.waitForNavigation({ waitUntil: 'load', timeout: 20000 }).catch(() => {}), pg.click('input[name=image]')]);
    await sleep(500);
    const ok = await this.openList(pg).catch(() => false);
    // 로그인 화면이 다시 나왔을 때만 틀린 비밀번호로 기억한다 (접속이 느렸던 것까지 세면 앱을 끌 때까지 자동 로그인이 안 됨)
    if (ok) this.autoLoginFailedFor = null;
    else if (/my_login\.php/.test(pg.url()) || (await pg.$('input[name=admin_id]').catch(() => null))) this.autoLoginFailedFor = key;
    return ok;
  }

  /** 관리자 로그인 상태. 로그인 화면이면 저장한 계정으로 로그인해 보고, 안 되면 사람에게 부탁한다 */
  async status() {
    const pg = await this.page();
    if (await this.openList(pg)) return { ok: true, state: 'ready', text: '복지관 홈페이지 관리자(자료실관리 → 포토갤러리)에 연결됐습니다.' };
    if (await this.autoLogin(pg)) return { ok: true, state: 'ready', text: '저장한 계정으로 홈페이지 관리자에 로그인했습니다.' };
    if (!/my_login\.php/.test(pg.url())) await this.goto(pg, LOGIN_URL).catch(() => {});
    await pg.bringToFront().catch(() => {});
    this.opts.onLoginNeeded();
    const saved = this.autoLoginFailedFor ? ' (저장한 비밀번호로는 로그인되지 않았습니다. 앱 설정 → 홈페이지 포토에서 다시 저장해 주세요)' : '';
    return { ok: false, state: 'login', text: `홈페이지 관리자 로그인이 필요합니다. 크롬 창에서 로그인해 주세요${saved}. 로그인하면 이어서 진행합니다.` };
  }

  async waitLogin(waitSeconds = 300) {
    const end = Date.now() + Math.min(Math.max(Number(waitSeconds) || 300, 10), 600) * 1000;
    const turn = this.waitTurn;
    let last = await this.status();
    while (!last.ok && Date.now() < end) {
      for (let i = 0; i < 8 && turn === this.waitTurn; i++) await sleep(500);
      if (turn !== this.waitTurn) return { ok: false, state: 'login', text: '사용자가 멈춰서 로그인 기다리기를 끝냈습니다.' };
      if (!(await this.connect({ launch: false }))) return { ok: false, state: 'login', text: '크롬 창이 닫혀 로그인 기다리기를 끝냈습니다. 필요하면 다시 요청해 주세요.' };
      const pg = await this.page();
      if (await this.loggedIn(pg)) return { ok: true, state: 'ready', text: '로그인을 확인했습니다. 이어서 진행합니다.' };
      // 사람이 로그인하면 관리자 첫 화면으로 넘어간다 → 주소가 로그인 화면이 아니면 다시 확인
      if (!/my_login\.php/.test(pg.url())) last = await this.status();
    }
    return last.ok ? last : { ok: false, state: 'login', text: '기다리는 동안 로그인이 확인되지 않았습니다. 로그인한 뒤 다시 요청해 주세요.' };
  }

  /** 지금 열린 목록에서 가장 큰 글 번호 (등록한 글이 정말 새 글인지 가리는 기준). 못 읽으면 null */
  async newestNum(pg) {
    const hrefs = await pg.evaluate(() => Array.from(document.querySelectorAll('a[href*="cmd=view"]')).map((a) => a.getAttribute('href'))).catch(() => null);
    if (!hrefs) return null;
    return hrefs.map((h) => Number(numFromUrl(new URL(h, ORIGIN).href)) || 0).reduce((a, b) => Math.max(a, b), 0);
  }

  async readForm(pg) {
    return pg.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const files = [];
      for (let i = 1; i <= 9; i++) {
        const f = q(`input[name=filename_${i}]`);
        if (f && f.files && f.files.length) files.push(f.files[0].name);
      }
      return {
        title: (q('input[name=title]') || {}).value || '',
        name: (q('input[name=name]') || {}).value || '',
        notice: !!(q('#fl_notice') && q('#fl_notice').checked),
        html: window.CKEDITOR && CKEDITOR.instances.content ? CKEDITOR.instances.content.getData() : null,
        files,
      };
    });
  }

  /** 글쓰기 화면을 열어 제목·본문·사진을 채운다. 등록하지 않는다 */
  async fill(params) {
    this.lastFill = null; // 채우기에 실패하면 앞 글이 남아 공개되지 않게
    const checked = normalizePost(params, { team: this.opts.getTeam(), galleryDir: this.opts.getGalleryDir() });
    if (!checked.ok) return { ok: false, text: `채우지 않았습니다.\n- ${checked.errors.join('\n- ')}` };
    const st = await this.status();
    if (!st.ok) return st;
    const pg = await this.page();
    if (!/b_id=down3/.test(pg.url()) || /cmd=/.test(pg.url())) await this.goto(pg, LIST_URL);
    const before = await this.newestNum(pg);
    await this.goto(pg, WRITE_URL);
    if (!/cmd=write/.test(pg.url()) || !(await pg.$('input[name=filename_1]'))) return { ok: false, text: '포토갤러리 글쓰기 화면을 열지 못했습니다(로그인이 풀렸을 수 있습니다).' };
    await pg.waitForFunction(() => window.CKEDITOR && CKEDITOR.instances.content && CKEDITOR.instances.content.status === 'ready', null, { timeout: 20000 });
    const v = checked.value;
    const html = bodyToHtml(v.body);
    await pg.fill('input[name=title]', v.title);
    await pg.evaluate((h) => CKEDITOR.instances.content.setData(h), html);
    for (let i = 0; i < v.photos.length; i++) await pg.setInputFiles(`input[name=filename_${i + 1}]`, v.photos[i]);
    await sleep(400);
    const form = await this.readForm(pg);
    if (form.notice) return { ok: false, text: '공지글이 체크되어 있어 멈췄습니다. 크롬 화면을 확인해 주세요.' };
    if (form.title !== v.title || form.files.length !== v.photos.length) return { ok: false, text: '제목이나 사진이 제대로 들어가지 않았습니다. 다시 시도해 주세요.' };
    this.lastFill = { value: v, form, before };
    const mode = this.opts.saveMode ? this.opts.saveMode() : 'ask';
    const nextStep = mode === 'auto'
      ? '이제 대화창에서 묻지 말고 바로 gallery_post로 등록하세요.'
      : mode === 'deny'
        ? "설정에서 '홈페이지 갤러리 등록'을 막아 두어 등록할 수 없습니다."
        : '이제 gallery_post를 호출해 확인 창에서 사용자 승인을 받으세요.';
    return {
      ok: true,
      text: `포토갤러리 글쓰기 화면을 채웠습니다(아직 등록 안 함).\n제목: ${v.title}\n본문: ${v.body.length}자\n사진: ${v.photos.length}장 (${form.files.join(', ')})\n${nextStep}`,
    };
  }

  /** 방금 채운 글을 등록한다 (승인 방식 '홈페이지 갤러리 등록'을 따른다. 기본은 확인) */
  async post() {
    if (!this.lastFill) return { ok: false, text: '먼저 gallery_fill로 글을 채워야 합니다.' };
    const { value, form, before } = this.lastFill;
    const mode = this.opts.saveMode();
    if (mode === 'deny') return { ok: false, text: "설정에서 '홈페이지 갤러리 등록'을 막아 두어 등록하지 않았습니다." };
    const pg = await this.page();
    const now = /cmd=write/.test(pg.url()) ? await this.readForm(pg).catch(() => null) : null;
    if (!now || now.title !== form.title || now.html !== form.html || now.files.join('|') !== form.files.join('|') || now.notice) {
      this.lastFill = null;
      return { ok: false, text: '채운 뒤 화면 값이 바뀌었거나 글쓰기 화면이 닫혀 등록하지 않았습니다. gallery_fill부터 다시 해 주세요.' };
    }
    if (mode !== 'auto') {
      const approved = await this.opts.requestPostApproval({ title: value.title, body: value.body, photos: value.photos });
      if (!approved) return { ok: true, posted: false, text: '사용자가 등록하지 않기로 했습니다. 크롬 글쓰기 화면에 채운 내용은 그대로 있고, 첨부한 사진도 지우지 않았습니다.' };
      // 확인 창을 보는 동안 화면이 바뀌지 않았는지 한 번 더
      const again = await this.readForm(pg).catch(() => null);
      if (!again || again.title !== form.title || again.html !== form.html || again.files.join('|') !== form.files.join('|') || again.notice) {
        this.lastFill = null;
        return { ok: false, text: '확인하는 동안 크롬 화면 값이 바뀌어 등록하지 않았습니다. gallery_fill부터 다시 해 주세요.' };
      }
    }
    const submit = pg.locator('form[enctype="multipart/form-data"] input[type=submit]');
    if ((await submit.count()) !== 1) return { ok: false, text: '등록 버튼을 찾지 못했습니다.' };
    this.lastFill = null; // 누른 뒤에는 결과와 관계없이 같은 글을 다시 올리지 않는다
    const unsure = '올라갔을 수 있으니, 홈페이지 포토갤러리 목록을 직접 확인하기 전에는 다시 올리지 마세요(사진은 지우지 않았습니다).';
    try {
      // 사진을 보내는 데 오래 걸릴 수 있어 누르기와 화면 이동을 따로 기다린다
      await Promise.all([pg.waitForNavigation({ waitUntil: 'load', timeout: 180000 }).catch(() => {}), submit.click({ noWaitAfter: true })]);
    } catch (err) {
      return { ok: false, posted: null, text: `등록 버튼을 누르는 중 문제가 생겼습니다(${err.message}). ${unsure}` };
    }
    await sleep(800);
    let num = numFromUrl(pg.url());
    if (!num) {
      // 보기 화면으로 넘어가지 않았으면 목록 첫 화면에서 같은 제목을 찾는다
      await this.goto(pg, LIST_URL).catch(() => {});
      const hrefs = await pg.evaluate((t) => Array.from(document.querySelectorAll('a[href*="cmd=view"]')).filter((x) => x.innerText.trim() === t).map((a) => a.getAttribute('href')), value.title).catch(() => []);
      // 지난달에 올린 같은 제목의 글을 방금 올린 글로 착각하지 않게, 채우기 전보다 번호가 큰 글만 새 글로 본다
      num = before === null ? null : hrefs.map((h) => numFromUrl(new URL(h, ORIGIN).href)).find((n) => Number(n) > before) || null;
    }
    if (!num) return { ok: false, posted: null, text: `등록 버튼은 눌렀지만 새 글을 확인하지 못했습니다. ${unsure}` };
    const info = { num, title: value.title, count: value.photos.length, photos: value.photos, adminUrl: adminViewUrl(num), publicUrl: publicViewUrl(num) };
    this.opts.onPosted(info);
    return { ok: true, posted: true, num, publicUrl: info.publicUrl, adminUrl: info.adminUrl, text: `등록했습니다. 글 번호 ${num}\n공개 주소: ${info.publicUrl}\n관리자 주소: ${info.adminUrl}` };
  }

  /** 로그인용으로 크롬을 띄운다 (저장한 계정이 있으면 바로 로그인) */
  async openForLogin() {
    const st = await this.status();
    const pg = await this.page();
    await pg.bringToFront().catch(() => {});
    return st.ok ? { ok: true, text: st.text } : { ok: true, text: '홈페이지 관리자 로그인 창을 열었습니다. 크롬에서 로그인해 주세요.' };
  }

  async close() {
    // 크롬은 로그인을 유지하도록 닫지 않고 연결만 끊는다
    if (this.browser) await this.browser.close().catch(() => {});
    this.browser = null;
    this.work = null;
  }
}

module.exports = { GalleryBrowser, normalizePost, bodyToHtml, isAllowedUrl, numFromUrl, MAX_PHOTOS, PHOTO_EXTS, DEFAULT_TEAM };
