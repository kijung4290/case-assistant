// 실적 입력 웹앱(복지관 통합 관리 시스템)을 크롬으로 조작한다.
// 사용자 요청(2026-12-09): 저장 전에 묻지 않고 바로 저장한다. 대신 저장한 내역을 앱 화면에 남겨
// 사용자가 나중에 시트에서 고칠 수 있게 한다.
// 화면 요소 ID는 `실적입력, 대상자조회/Index.html`의 실적 입력 폼 기준.
'use strict';

const SEL = {
  form: '#dataForm',
  tab: '#tab-input',
  participant: '#inpParticipant',
  date: '#inpDate',
  gender: '#inpGender',
  care: '#careCategory',
  work: '#workCategory',
  manager: '#managerCategory',
  counselingType: '#inpCounselingType',
  notes: '#inpNotes',
  submit: '#submitBtn',
  result: '#input-result',
};
const SELECT_FIELDS = ['gender', 'care', 'work', 'manager', 'counselingType'];
const LABELS = { participant: '대상자명', date: '날짜', gender: '성별', care: '보호구분', work: '업무구분', manager: '담당자', counselingType: '상담 유형', notes: '비고' };

/** 에이전트가 넘긴 실적 한 건을 검사한다. 선택 칸은 화면 목록 값과 정확히 같아야 한다 */
function validateRecord(record, options) {
  const r = record || {};
  const errors = [];
  const clean = {};
  const participant = String(r.participant || '').trim();
  if (!participant || participant.length > 30) errors.push('대상자명은 1~30자로 적어야 합니다');
  clean.participant = participant;
  const date = String(r.date || '').trim();
  const d = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) {
    errors.push(`날짜는 실제 있는 YYYY-MM-DD 여야 합니다: ${date}`);
  }
  clean.date = date;
  for (const field of SELECT_FIELDS) {
    const value = r[field] === undefined || r[field] === null ? '' : String(r[field]).trim();
    const allowed = (options && options[field]) || [];
    if (field === 'gender' && !value) errors.push('성별이 필요합니다');
    if (value && !allowed.includes(value)) errors.push(`${LABELS[field]} '${value}'는 목록에 없습니다. 가능한 값: ${allowed.join(', ') || '(목록 없음)'}`);
    clean[field] = value;
  }
  const notes = String(r.notes || '');
  if (notes.length > 1000) errors.push('비고는 1000자 이내로 적어야 합니다');
  clean.notes = notes;
  return { ok: errors.length === 0, errors, record: clean };
}

// 에이전트에게 돌려주는 글에는 이름을 가린다 (Claude Code 대화 기록에 실명이 남지 않도록)
const maskName = (name) => {
  const s = String(name || '');
  return s ? `${s[0]}${'*'.repeat(Math.max(1, s.length - 1))}` : '(비움)';
};

function describe(values) {
  return Object.keys(LABELS)
    .map((k) => `${LABELS[k]}: ${k === 'participant' ? maskName(values[k]) : values[k] || '(비움)'}`)
    .join('\n');
}

// 값이 다른 칸의 이름 목록 (값 자체는 돌려주지 않는다: 이름이 대화 기록에 남지 않도록)
const diffLabels = (a, b) => Object.keys(LABELS).filter((k) => String(a[k] || '') !== String(b[k] || '')).map((k) => LABELS[k]);

const LOCKED_TEXT = '실적 입력은 기관 확인 전이라 잠겨 있습니다. config/office.json의 실적입력_기관확인.완료를 사례관리자가 직접 true로 바꿔야 합니다.';

class PerfBrowser {
  /**
   * @param {{ profileDir: string, getUrl: () => string, isAllowed: () => boolean, onSaved: (values) => void,
   *           isHidden?: () => boolean }} opts  isHidden: true면 창 없이(headless) 뒤에서 조작한다
   */
  constructor(opts) {
    this.opts = opts;
    this.context = null;
    this.contextHidden = null;
    this.page = null;
    this.options = null;
    this.filled = null;
    this.queue = Promise.resolve();
  }

  /** 웹앱 조작은 한 번에 하나씩 (채우기와 저장 사이에 다른 채우기가 끼어들지 못하게) */
  exclusive(fn) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  wantHidden() {
    return this.opts.isHidden ? this.opts.isHidden() !== false : false;
  }

  /**
   * 내 PC의 크롬을 앱 전용 프로필로 띄운다 (기관 계정 로그인은 이 프로필에 한 번만).
   * hidden=true면 창 없이 실행. 숨김/보임이 바뀌면 크롬을 다시 띄운다(같은 프로필은 동시에 한 번만 열 수 있음).
   */
  async ensurePage(hidden = this.wantHidden()) {
    if (this.context && this.contextHidden !== hidden) await this.closeContext();
    if (this.context && this.page && !this.page.isClosed()) return this.page;
    const { chromium } = require('playwright-core');
    if (!this.context) {
      this.context = await chromium.launchPersistentContext(this.opts.profileDir, {
        channel: 'chrome',
        headless: hidden,
        viewport: hidden ? { width: 1280, height: 900 } : null,
      });
      this.contextHidden = hidden;
      this.context.on('close', () => { this.context = null; this.page = null; this.frame = null; this.contextHidden = null; });
    }
    this.page = this.context.pages()[0] || (await this.context.newPage());
    return this.page;
  }

  async closeContext() {
    const ctx = this.context;
    this.context = null;
    this.page = null;
    this.frame = null;
    this.contextHidden = null;
    if (ctx) await ctx.close().catch(() => {});
  }

  /** 로그인용으로 크롬 창을 보이게 띄워 웹앱을 연다 (로그인 후에는 다시 숨김으로 쓸 수 있음) */
  async openForLogin(urlOverride) {
    const url = String(urlOverride || this.opts.getUrl() || '').trim();
    if (!/^https:\/\/script\.google\.com\//.test(url)) {
      return { ok: false, text: '설정 → 연결 → 웹앱에서 실적 입력 웹앱 링크(https://script.google.com/…/exec)를 먼저 넣어 주세요.' };
    }
    const page = await this.ensurePage(false);
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.bringToFront();
    return { ok: true, text: '크롬 창을 열었습니다. 기관 구글 계정으로 로그인한 뒤 창을 닫거나 그대로 두세요.' };
  }

  async findFrame(timeoutMs) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      for (const frame of this.page.frames()) {
        try {
          if (await frame.$(SEL.form)) return frame;
        } catch {
          // 다른 출처의 프레임은 건너뛴다
        }
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    return null;
  }

  async open(urlOverride) {
    const url = String(urlOverride || this.opts.getUrl() || '').trim();
    if (!/^https:\/\/script\.google\.com\//.test(url)) {
      return { ok: false, text: '설정 → 연결 → 웹앱에 실적 입력 웹앱 링크가 없습니다. 사용자에게 링크를 넣어 달라고 안내하세요.' };
    }
    const page = await this.ensurePage();
    const load = () => page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    let fresh = false;
    if (!page.url().startsWith(url)) {
      await load();
      fresh = true;
    }
    let frame = /accounts\.google\.com/.test(page.url()) ? null : await this.findFrame(fresh ? 30000 : 3000);
    if (!frame && !fresh) {
      // 주소는 맞는데 입력 화면이 없으면(구글 일시 오류, 오래 열어 둔 화면) 한 번 새로 읽는다
      await load();
      if (!/accounts\.google\.com/.test(page.url())) frame = await this.findFrame(30000);
    }
    if (/accounts\.google\.com/.test(page.url())) {
      // 숨김 실행 중 로그인이 필요하면 창을 보이게 다시 띄워 사용자가 로그인할 수 있게 한다
      if (this.contextHidden) await this.openForLogin(url);
      else await page.bringToFront();
      return { ok: false, loginNeeded: true, text: '크롬 창에서 기관 구글 계정으로 로그인한 뒤 다시 요청해 주세요. (로그인은 처음 한 번만, 그 뒤로는 창 없이 처리합니다)' };
    }
    if (!this.contextHidden) await page.bringToFront();
    if (!frame) return { ok: false, text: '실적 입력 화면을 찾지 못했습니다. 웹앱 링크가 바뀌었을 수 있으니 설정 → 연결 → 웹앱에서 링크와 로그인 상태를 확인해 주세요.' };
    this.frame = frame;
    await frame.click(SEL.tab);
    await frame.waitForFunction(() => !document.getElementById('workCategory').disabled, null, { timeout: 30000 });
    this.options = null;
    return { ok: true, text: '실적 입력 화면을 열었습니다.' };
  }

  /** 설정 → 연결의 [연결 확인]: 저장 전 링크로 실적 입력 화면이 열리는지만 본다 */
  async check(url) {
    const res = await this.open(url);
    // 확인용으로 연 화면은 버린다 (실제 입력은 저장된 링크로 다시 연다)
    this.frame = null;
    this.options = null;
    this.filled = null;
    if (res.ok) return { ok: true, text: '실적 입력 화면이 열립니다.' };
    return { ok: false, loginNeeded: !!res.loginNeeded, text: res.loginNeeded ? '로그인이 필요합니다. 뜬 크롬 창에서 기관 계정으로 로그인한 뒤 다시 확인해 주세요.' : res.text };
  }

  async ensureFrame() {
    if (this.frame && !this.frame.isDetached()) return this.frame;
    const res = await this.open();
    if (!res.ok) throw new Error(res.text);
    return this.frame;
  }

  async readOptions() {
    const frame = await this.ensureFrame();
    this.options = await frame.evaluate((sel) => {
      const opts = (q) => Array.from(document.querySelectorAll(`${q} option`))
        .map((o) => o.value)
        .filter((v) => v && v !== '불러오는 중...' && v !== '불러오기 실패');
      return {
        gender: opts(sel.gender), care: opts(sel.care), work: opts(sel.work),
        manager: opts(sel.manager), counselingType: opts(sel.counselingType),
      };
    }, SEL);
    const text = JSON.stringify(this.options, null, 2);
    if (!this.options.care.length || !this.options.work.length) {
      // 목록을 못 불러온 화면은 담아 두지 않고 다음에 새로 연다
      this.options = null;
      this.frame = null;
      return { ok: false, text: '실적 웹앱이 선택 목록(보호구분·업무구분)을 아직 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.' };
    }
    return { ok: true, text };
  }

  async readForm(frame) {
    return frame.evaluate((sel) => {
      const v = (q) => (document.querySelector(q) || {}).value || '';
      return {
        participant: v(sel.participant), date: v(sel.date), gender: v(sel.gender), care: v(sel.care),
        work: v(sel.work), manager: v(sel.manager), counselingType: v(sel.counselingType), notes: v(sel.notes),
      };
    }, SEL);
  }

  async fill(record) {
    this.filled = null; // 채우기에 실패하면 앞 건이 남아 다시 저장되지 않게
    if (!this.opts.isAllowed()) return { ok: false, text: LOCKED_TEXT };
    const frame = await this.ensureFrame();
    if (!this.options) {
      const loaded = await this.readOptions();
      if (!loaded.ok) return loaded;
    }
    const checked = validateRecord(record, this.options);
    if (!checked.ok) return { ok: false, text: `채우지 않았습니다.\n- ${checked.errors.join('\n- ')}` };
    const r = checked.record;
    await frame.evaluate((sel) => document.querySelector(sel.form).reset(), SEL);
    await frame.fill(SEL.participant, r.participant);
    await frame.fill(SEL.date, r.date);
    for (const field of SELECT_FIELDS) {
      if (r[field]) await frame.selectOption(SEL[field], r[field]);
    }
    await frame.fill(SEL.notes, r.notes);
    this.filled = await this.readForm(frame);
    // 값을 준 칸만 비교한다 (상담 유형처럼 빈 선택지가 없는 칸은 비워도 첫 값이 보이므로)
    const given = Object.keys(LABELS).filter((k) => r[k] !== '' || k === 'notes');
    const pick = (o) => Object.fromEntries(given.map((k) => [k, o[k]]));
    const diff = diffLabels(pick(this.filled), pick(r));
    if (diff.length) {
      this.filled = null;
      return { ok: false, text: `화면에 값이 제대로 들어가지 않았습니다(${diff.join(', ')}). 저장하지 않았습니다.` };
    }
    return { ok: true, text: `칸을 채웠습니다(아직 저장 안 함).\n${describe(this.filled)}` };
  }

  /** 지금 채워진 한 건을 바로 저장한다. 채운 뒤 화면 값이 바뀌었으면 저장하지 않는다 */
  async save() {
    if (!this.opts.isAllowed()) return { ok: false, text: LOCKED_TEXT };
    if (!this.filled) return { ok: false, text: '먼저 perf_fill로 칸을 채워야 합니다.' };
    const frame = await this.ensureFrame();
    const values = await this.readForm(frame);
    const diff = diffLabels(values, this.filled);
    this.filled = null;
    if (diff.length) {
      return { ok: false, saved: false, text: `채운 뒤 화면 값이 바뀌어(${diff.join(', ')}) 저장하지 않았습니다. 다시 채워 주세요.` };
    }
    // 설정 → 승인 방식의 '실적 저장' (auto 자동 / ask 확인 후 / deny 막기)
    const mode = this.opts.saveMode ? this.opts.saveMode() : 'auto';
    if (mode === 'deny') return { ok: false, saved: false, text: "설정에서 '실적 저장'을 막아 두어 저장하지 않았습니다." };
    if (mode === 'ask') {
      let screenshot = '';
      try {
        screenshot = (await frame.locator(SEL.form).screenshot({ timeout: 10000 })).toString('base64');
      } catch {
        // 캡처가 안 돼도 값 목록으로 확인할 수 있다
      }
      const approved = await this.opts.requestSaveApproval({ values, labels: LABELS, screenshot });
      if (!approved) return { ok: true, saved: false, text: '사용자가 저장하지 않기로 했습니다. 이 건은 건너뜁니다.' };
      if (!this.opts.isAllowed()) return { ok: false, text: LOCKED_TEXT };
      const after = diffLabels(values, await this.readForm(frame));
      if (after.length) return { ok: false, saved: false, text: `확인하는 동안 화면 값이 바뀌어(${after.join(', ')}) 저장하지 않았습니다.` };
    }
    // 같은 성공 문구가 연달아 나와도 알아챌 수 있게 결과 칸을 먼저 비운다
    await frame.$eval(SEL.result, (el) => { el.textContent = ''; });
    await frame.click(SEL.submit);
    const message = await frame.waitForFunction(
      (q) => ((document.querySelector(q) || {}).textContent || '').trim() || null,
      SEL.result,
      { timeout: 60000 },
    ).then((h) => h.jsonValue()).catch(() => null);
    if (message === null) {
      // 웹앱이 늦게라도 저장할 수 있으므로 '실패'가 아니라 '확인 불가'로 알린다 (다시 넣으면 중복될 수 있음)
      this.opts.onSaved(values, 'unknown');
      return { ok: false, saved: null, text: '저장 결과를 60초 안에 확인하지 못했습니다. 늦게 저장됐을 수 있으니, 시트 실적탭을 직접 확인하기 전에는 이 건을 다시 넣지 마세요.' };
    }
    const saved = /성공/.test(message);
    if (saved) this.opts.onSaved(values, 'saved');
    return { ok: saved, saved, text: message.trim() };
  }

  async close() {
    await this.closeContext();
  }
}

module.exports = { PerfBrowser, validateRecord, SEL, LABELS };
