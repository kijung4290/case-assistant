// 차량일지(차량 운행 데이터 입력) 웹앱을 크롬으로 조작한다.
// 이 웹앱은 로그인 없이 누구나 여는 Apps Script 폼이라 앱 전용 프로필 없이 창 없는(headless) 크롬을 쓴다.
// 화면 요소는 웹앱의 #car-form 기준. 제출하면 웹앱이 alert('제출되었습니다.')를 띄우고 폼을 비운다.
// '이전주행거리(입력X)' 칸은 사용자 말대로 늘 비워 둔다.
'use strict';

const SEL = {
  form: '#car-form',
  vehicle: '#vehicle',
  driver: '#driver',
  purpose: '#purpose',
  destination: '#end-location',
  startTime: '#start-time',
  endTime: '#end-time',
  pastDistance: '#pastdistance',
  distance: '#distance',
  special: '#special',
  submit: '#car-form button[type=submit]',
};
const FIELDS = ['vehicle', 'driver', 'purpose', 'destination', 'startTime', 'endTime', 'distance', 'special'];
const LABELS = { vehicle: '차량', driver: '운전원', purpose: '용무', destination: '목적지', startTime: '출발시간', endTime: '도착시간', distance: '주행거리', special: '특이사항' };

// 공개 폼이 쓰는 기관 시트로 가는 글이므로 연락처·주민번호 모양은 받지 않는다
const PII = [
  { re: /01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}/, label: '휴대전화 번호' },
  { re: /0\d{1,2}[-.\s]\d{3,4}[-.\s]\d{4}/, label: '전화번호' },
  { re: /\d{6}[-\s]?[1-8]\d{6}/, label: '주민등록번호' },
  // 목적지는 동·기관 이름까지만: 지번(123-4·123번지), 동·호수, 도로명(○○로 12·○○길 3)은 받지 않는다
  { re: /\d+\s*-\s*\d+|\d+\s*번지|\d+\s*동\s*\d+\s*호|\d+\s*호(?![가-힣])|[가-힣](로|길)\s*\d+/, label: '상세 주소' },
];

const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
function validDatetime(s) {
  if (!DATETIME.test(s)) return false;
  const d = new Date(`${s}:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === s;
}

/** 'YYYY-MM-DD HH:MM'·'YYYY-MM-DDTHH:MM:SS' 같은 흔한 모양을 datetime-local 값으로 맞춘다 */
function toDatetimeLocal(v) {
  const s = String(v || '').trim().replace(' ', 'T');
  const m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{1,2}):(\d{2})(?::\d{2})?$/);
  return m ? `${m[1]}T${m[2].padStart(2, '0')}:${m[3]}` : s;
}

/**
 * 에이전트가 넘긴 운행 한 건을 검사한다.
 * @param {object} record  vehicle·driver·purpose·destination·startTime·endTime·distance·special
 * @param {{ vehicles: string[] }} options  웹앱 화면의 차량 목록
 * @param {{ driver?: string, vehicle?: string }} defaults  앱 설정의 기본 운전원·기본 차량 (비운 칸에만)
 */
function validateTrip(record, options, defaults = {}) {
  const r = record || {};
  const errors = [];
  const clean = {};
  const text = (v) => (v === undefined || v === null ? '' : String(v).trim());
  const vehicles = (options && options.vehicles) || [];

  clean.vehicle = text(r.vehicle) || text(defaults.vehicle);
  if (!clean.vehicle) errors.push(`차량이 필요합니다. 가능한 값: ${vehicles.join(', ') || '(목록 없음)'}`);
  else if (!vehicles.includes(clean.vehicle)) errors.push(`차량 '${clean.vehicle}'는 목록에 없습니다. 가능한 값: ${vehicles.join(', ') || '(목록 없음)'}`);

  clean.driver = text(r.driver) || text(defaults.driver);
  if (!clean.driver) errors.push('운전원이 필요합니다 (앱 설정에 기본 운전원이 없습니다)');
  else if (clean.driver.length > 20) errors.push('운전원은 20자 이내로 적어야 합니다');

  for (const [key, max] of [['purpose', 100], ['destination', 100]]) {
    clean[key] = text(r[key]);
    if (!clean[key]) errors.push(`${LABELS[key]} 칸이 필요합니다`);
    else if (clean[key].length > max) errors.push(`${LABELS[key]} 칸은 ${max}자 이내로 적어야 합니다`);
  }

  clean.startTime = toDatetimeLocal(r.startTime);
  clean.endTime = toDatetimeLocal(r.endTime);
  const startOk = validDatetime(clean.startTime);
  const endOk = validDatetime(clean.endTime);
  if (!startOk) errors.push(`출발시간은 실제 있는 YYYY-MM-DDTHH:MM 이어야 합니다: ${clean.startTime}`);
  if (!endOk) errors.push(`도착시간은 실제 있는 YYYY-MM-DDTHH:MM 이어야 합니다: ${clean.endTime}`);
  if (startOk && endOk && clean.endTime < clean.startTime) errors.push('도착시간이 출발시간보다 빠릅니다');

  // 웹앱 칸이 number(step 1)라 소수는 브라우저가 제출을 막는다 → 정수만
  const dist = text(r.distance).replace(/,/g, '').replace(/\s*(km|㎞|킬로미터|키로)$/i, '');
  if (!/^\d{1,7}$/.test(dist)) errors.push(`주행거리는 0 이상의 정수(km)여야 합니다: ${text(r.distance) || '(비움)'}`);
  clean.distance = dist.replace(/^0+(?=\d)/, '');

  clean.special = text(r.special);
  if (clean.special.length > 200) errors.push('특이사항은 200자 이내로 적어야 합니다');

  for (const key of ['purpose', 'destination', 'special']) {
    const hit = PII.find((p) => p.re.test(clean[key]));
    if (hit) errors.push(`${LABELS[key]}에 ${hit.label} 모양이 있습니다. 빼고 다시 적어 주세요`);
  }
  return { ok: errors.length === 0, errors, record: clean };
}

function describe(values) {
  return FIELDS.map((k) => `${LABELS[k]}: ${values[k] || '(비움)'}`).join('\n');
}

const diffLabels = (a, b) => FIELDS.filter((k) => String(a[k] || '') !== String(b[k] || '')).map((k) => LABELS[k]);

// 개인 계정(/macros/s/…/exec)과 기관 계정(/a/macros/<도메인>/s/…/exec) 배포 주소, 뒤에 붙는 ?usp=… 허용
const isWebAppUrl = (url) => /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec(?:\?[^\s#]*)?$/.test(String(url || '').trim());

class VehicleBrowser {
  /**
   * @param {{ getUrl: () => string, getDefaults: () => ({ driver: string, vehicle: string }),
   *           saveMode?: () => string, requestSaveApproval?: (info) => Promise<boolean>,
   *           onSaved: (values, status) => void }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.browser = null;
    this.page = null;
    this.frame = null;
    this.options = null;
    this.filled = null;
    this.queue = Promise.resolve();
  }

  /** 웹앱 조작은 한 번에 하나씩 (채우기와 제출 사이에 다른 채우기가 끼어들지 못하게) */
  exclusive(fn) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  async ensurePage() {
    if (this.page && !this.page.isClosed()) return this.page;
    const { chromium } = require('playwright-core');
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({ channel: 'chrome', headless: true });
      this.browser.on('disconnected', () => { this.browser = null; this.page = null; this.frame = null; });
    }
    this.page = await this.browser.newPage({ viewport: { width: 900, height: 1400 } });
    return this.page;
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
    if (!isWebAppUrl(url)) {
      return { ok: false, text: '설정 → 연결 → 웹앱에 차량일지 웹앱 링크가 없습니다. 사용자에게 링크를 넣어 달라고 안내하세요.' };
    }
    const page = await this.ensurePage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (/accounts\.google\.com/.test(page.url())) {
      return { ok: false, text: '차량일지 웹앱이 로그인을 요구합니다. 웹앱 공개 범위가 바뀌었는지 담당자에게 확인해 주세요.' };
    }
    const frame = await this.findFrame(30000);
    if (!frame) return { ok: false, text: '차량 운행 입력 화면을 찾지 못했습니다. 웹앱 링크가 바뀌었을 수 있으니 설정 → 연결 → 웹앱에서 링크를 확인해 주세요.' };
    this.frame = frame;
    this.options = null;
    this.filled = null;
    return { ok: true, text: '차량일지 입력 화면을 열었습니다.' };
  }

  /** 설정 → 연결의 [연결 확인]: 저장 전 링크로 화면이 열리는지 보고 차량 목록을 돌려준다 */
  async check(url) {
    const res = await this.open(url);
    let vehicles = [];
    if (res.ok) {
      vehicles = await this.frame.$$eval(`${SEL.vehicle} option`, (opts) => opts.map((o) => o.value).filter(Boolean));
    }
    // 확인용으로 연 화면은 버린다 (실제 입력은 저장된 링크로 다시 연다)
    this.frame = null;
    this.options = null;
    this.filled = null;
    if (!res.ok) return res;
    return { ok: true, vehicles, text: `차량일지 화면이 열립니다. 차량 ${vehicles.length}대: ${vehicles.join(', ')}` };
  }

  async ensureFrame() {
    if (this.frame && !this.frame.isDetached()) return this.frame;
    const res = await this.open();
    if (!res.ok) throw new Error(res.text);
    return this.frame;
  }

  async readOptions() {
    const frame = await this.ensureFrame();
    const vehicles = await frame.$$eval(`${SEL.vehicle} option`, (opts) => opts.map((o) => o.value)
      .filter((v) => v && v !== '불러오는 중...' && v !== '불러오기 실패'));
    // 빈 목록은 담아 두지 않는다 (다음 채우기에서 다시 읽게)
    this.options = vehicles.length ? { vehicles } : null;
    const d = this.opts.getDefaults ? this.opts.getDefaults() : {};
    return {
      ok: true,
      text: JSON.stringify({ vehicles, 기본_운전원: d.driver || '(설정 없음)', 기본_차량: d.vehicle || '(설정 없음)' }, null, 2),
    };
  }

  async readForm(frame) {
    return frame.evaluate((sel) => {
      const v = (q) => (document.querySelector(q) || {}).value || '';
      return {
        vehicle: v(sel.vehicle), driver: v(sel.driver), purpose: v(sel.purpose), destination: v(sel.destination),
        startTime: v(sel.startTime), endTime: v(sel.endTime), distance: v(sel.distance), special: v(sel.special),
        pastDistance: v(sel.pastDistance),
      };
    }, SEL);
  }

  async fill(record) {
    this.filled = null; // 채우기에 실패하면 앞 건이 남아 다시 제출되지 않게
    const frame = await this.ensureFrame();
    if (!this.options) await this.readOptions();
    const checked = validateTrip(record, this.options || { vehicles: [] }, this.opts.getDefaults ? this.opts.getDefaults() : {});
    if (!checked.ok) return { ok: false, text: `채우지 않았습니다.\n- ${checked.errors.join('\n- ')}` };
    const r = checked.record;
    await frame.evaluate((sel) => document.querySelector(sel.form).reset(), SEL);
    await frame.selectOption(SEL.vehicle, r.vehicle);
    for (const key of FIELDS) {
      if (key !== 'vehicle') await frame.fill(SEL[key], r[key]);
    }
    const values = await this.readForm(frame);
    const diff = diffLabels(values, r);
    if (diff.length || values.pastDistance) {
      this.filled = null;
      return { ok: false, text: `화면에 값이 제대로 들어가지 않았습니다(${diff.join(', ') || '이전주행거리'}). 제출하지 않았습니다.` };
    }
    this.filled = values;
    return { ok: true, text: `칸을 채웠습니다(아직 제출 안 함).\n${describe(values)}` };
  }

  /** 지금 채워진 한 건을 바로 제출한다. 채운 뒤 화면 값이 바뀌었으면 제출하지 않는다 */
  async save() {
    if (!this.filled) return { ok: false, text: '먼저 vehicle_fill로 칸을 채워야 합니다.' };
    const frame = await this.ensureFrame();
    const values = await this.readForm(frame);
    const filled = this.filled;
    this.filled = null;
    const diff = diffLabels(values, filled);
    if (diff.length) return { ok: false, saved: false, text: `채운 뒤 화면 값이 바뀌어(${diff.join(', ')}) 제출하지 않았습니다. 다시 채워 주세요.` };
    // 브라우저 검사(필수 칸·숫자)에 걸리면 제출 이벤트가 안 일어나 결과를 기다리다 '확인 불가'가 되므로 미리 본다
    const valid = await frame.$eval(SEL.form, (f) => f.checkValidity());
    if (!valid) return { ok: false, saved: false, text: '웹앱 화면 검사(필수 칸·숫자 모양)를 통과하지 못해 제출하지 않았습니다.' };

    // 설정 → 승인 방식의 '차량일지 제출' (auto 자동 / ask 확인 후 / deny 막기)
    const mode = this.opts.saveMode ? this.opts.saveMode() : 'auto';
    if (mode === 'deny') return { ok: false, saved: false, text: "설정에서 '차량일지 제출'을 막아 두어 제출하지 않았습니다." };
    if (mode === 'ask') {
      const approved = await this.opts.requestSaveApproval({ title: '이 차량일지를 제출할까요?', values, labels: LABELS });
      if (!approved) return { ok: true, saved: false, text: '사용자가 제출하지 않기로 했습니다. 이 건은 건너뜁니다.' };
      const after = diffLabels(values, await this.readForm(frame));
      if (after.length) return { ok: false, saved: false, text: `확인하는 동안 화면 값이 바뀌어(${after.join(', ')}) 제출하지 않았습니다.` };
    }

    // 제출 결과는 웹앱이 띄우는 alert로만 알 수 있다. 버튼을 누르기 전에 받을 곳을 걸고, 뜨는 즉시 닫는다
    // (열린 알림창을 그대로 두면 클릭·화면 읽기가 멈춘다)
    const page = this.page; // 제출하는 동안 크롬이 꺼지면 this.page가 비므로 따로 잡아 둔다
    let onDialog;
    let timer;
    const message = new Promise((resolve) => {
      onDialog = (d) => {
        clearTimeout(timer);
        resolve(d.message());
        d.accept().catch(() => {});
      };
      page.once('dialog', onDialog);
      timer = setTimeout(() => resolve(null), 60000);
    });
    try {
      await frame.click(SEL.submit);
    } catch (err) {
      page.off('dialog', onDialog);
      clearTimeout(timer);
      // 눌렸는지 알 수 없으므로 다시 넣지 않게 '확인 불가'로 알린다
      this.opts.onSaved(values, 'unknown');
      return { ok: false, saved: null, text: `제출 버튼을 누르는 중 문제가 생겼습니다(${err.message}). 저장됐을 수 있으니, 차량일지 시트를 직접 확인하기 전에는 이 건을 다시 넣지 마세요.` };
    }
    const text = await message;
    page.off('dialog', onDialog);
    const saved = text !== null && /제출되었습니다/.test(text);
    this.opts.onSaved(values, saved ? 'saved' : 'unknown');
    if (saved) return { ok: true, saved: true, text: `제출했습니다: ${text}` };
    // 늦게라도, 또는 다른 문구로 저장됐을 수 있으므로 '실패'가 아니라 '확인 불가'로 알린다 (다시 넣으면 중복될 수 있음)
    const why = text === null ? '제출 결과를 60초 안에 확인하지 못했습니다' : `웹앱이 예상과 다른 알림을 띄웠습니다("${text}")`;
    return { ok: false, saved: null, text: `${why}. 저장됐을 수 있으니, 차량일지 시트를 직접 확인하기 전에는 이 건을 다시 넣지 마세요.` };
  }

  async close() {
    const b = this.browser;
    this.browser = null;
    this.page = null;
    this.frame = null;
    if (b) await b.close().catch(() => {});
  }
}

module.exports = { VehicleBrowser, validateTrip, toDatetimeLocal, isWebAppUrl, SEL, LABELS };
