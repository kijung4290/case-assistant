// 희망이음(사회복지시설정보시스템) 근태 신청: 휴가·출장
// - 로그인(공동인증서·간편인증)은 사람이 한다. 앱은 로그인된 크롬에 붙어 칸을 채운다.
// - 크롬은 기존 '희망이음 근태 도우미'와 같은 방식(일반 크롬 + 디버깅 포트 + 전용 프로필)으로 켠다.
//   자동화 표시가 붙은 크롬은 인증서 보안 모듈·보안 키보드가 막을 수 있어서다.
// - 화면 조작 로직은 `희망이음_근태자동화/smart_helper.js`·`automation_core.py`(eXBuilder6 cpr API)에서 옮겼다.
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
const PORTAL_URL = 'https://www.ssis.go.kr/';
const ATTACH_EXTS = ['.pdf', '.hwp', '.hwpx', '.jpg', '.jpeg', '.png', '.doc', '.docx', '.xlsx'];
const ATTACH_MAX = 20 * 1024 * 1024;

// ── 입력 정리 (테스트 가능한 순수 함수) ─────────────────────────────
const VAC_TYPES = {
  년차: '년차', 연차: '년차', 연가: '년차', 오전: '오전', 오전반가: '오전', 오전반차: '오전', 오후: '오후', 오후반가: '오후', 오후반차: '오후',
  병가: '병가', 경조사: '경조사', 경조사휴가: '경조사', 경조휴가: '경조사', 특별: '특별', 특별휴가: '특별',
  공가: '공가', 하계: '하계', 하계휴가: '하계', 여름휴가: '하계', 포상: '포상', 포상휴가: '포상', 월차: '월차',
};
const VAC_TIMES = { 오전: ['09:00', '14:00'], 오후: ['14:00', '18:00'] };
const TRIP_TYPES = { 국내: '01', 국내출장: '01', '01': '01', 시내: '03', 시내출장: '03', 관내: '03', '03': '03', 해외: '02', 해외출장: '02', '02': '02', 기타: '09', 기타출장: '09', '09': '09' };
const TRIP_LABELS = { '01': '국내출장', '03': '시내출장', '02': '해외출장', '09': '기타출장' };

function validDate(s) {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
const validTime = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(s));
const digits = (s) => String(s || '').replace(/\D/g, '');

/** 휴가 신청 값 정리. defaults = { phone, proxy } (앱 설정) */
function normalizeVacation(p, defaults = {}) {
  const errors = [];
  const type = VAC_TYPES[String(p.type || '').replace(/\s/g, '')];
  if (!type) errors.push(`휴가구분은 ${Object.keys(VAC_TYPES).slice(0, 6).join('·')} 중 하나입니다`);
  const startDate = String(p.startDate || '').trim();
  if (!validDate(startDate)) errors.push('시작일(YYYY-MM-DD)이 필요합니다');
  let endDate = String(p.endDate || startDate).trim();
  if (type === '오전' || type === '오후') endDate = startDate; // 반가는 하루
  if (!validDate(endDate)) errors.push('종료일(YYYY-MM-DD)이 올바르지 않습니다');
  const [dStart, dEnd] = VAC_TIMES[type] || ['09:00', '18:00'];
  const startTime = String(p.startTime || dStart);
  const endTime = String(p.endTime || dEnd);
  if (!validTime(startTime) || !validTime(endTime)) errors.push('시간은 HH:MM(24시간) 형식입니다');
  if (!errors.length && `${endDate}T${endTime}` <= `${startDate}T${startTime}`) errors.push('종료 일시는 시작 일시보다 늦어야 합니다');
  const phone = digits(p.phone || defaults.phone);
  if (phone.length < 10 || phone.length > 11) errors.push('비상연락처가 없습니다. 앱 설정 → 희망이음에 넣어 주세요');
  const reason = String(p.reason || '').trim().slice(0, 200);
  if (!reason) errors.push('휴가 사유가 필요합니다');
  const proxy = String(p.proxy || defaults.proxy || '').trim().slice(0, 20);
  return { ok: !errors.length, errors, value: { type, startDate, endDate, startTime, endTime, phone, reason, proxy } };
}

/** 출장 신청 값 정리 */
function normalizeTrip(p) {
  const errors = [];
  const code = TRIP_TYPES[String(p.type || '').replace(/\s/g, '')];
  if (!code) errors.push('출장구분은 국내·시내·해외·기타 중 하나입니다');
  const startDate = String(p.startDate || '').trim();
  const endDate = String(p.endDate || startDate).trim();
  if (!validDate(startDate) || !validDate(endDate)) errors.push('출장 날짜(YYYY-MM-DD)가 필요합니다');
  const startTime = String(p.startTime || '09:00');
  const endTime = String(p.endTime || '18:00');
  if (!validTime(startTime) || !validTime(endTime)) errors.push('시간은 HH:MM(24시간) 형식입니다');
  if (!errors.length && `${endDate}T${endTime}` <= `${startDate}T${startTime}`) errors.push('종료 일시는 시작 일시보다 늦어야 합니다');
  const place = String(p.place || '').trim().slice(0, 100);
  const purpose = String(p.purpose || '').trim().slice(0, 200);
  if (!place) errors.push('출장 장소가 필요합니다');
  if (!purpose) errors.push('출장 목적이 필요합니다');
  const edu = p.edu === 'Y' || p.edu === true ? 'Y' : 'N';
  const remark = String(p.remark || '').trim().slice(0, 200);
  const members = (Array.isArray(p.members) ? p.members : []).map((m) => String(m).trim()).filter(Boolean).slice(0, 10);
  let attach = null;
  if (p.attachPath) {
    const file = path.resolve(String(p.attachPath));
    const ext = path.extname(file).toLowerCase();
    if (!ATTACH_EXTS.includes(ext)) errors.push(`첨부는 ${ATTACH_EXTS.join('·')} 파일만 됩니다`);
    else if (!fs.existsSync(file)) errors.push(`첨부 파일을 찾을 수 없습니다: ${path.basename(file)}`);
    else if (fs.statSync(file).size > ATTACH_MAX) errors.push('첨부 파일은 20MB 이하만 됩니다');
    else attach = file;
  }
  return { ok: !errors.length, errors, value: { code, typeLabel: TRIP_LABELS[code], startDate, endDate, startTime, endTime, place, purpose, edu, remark, members, attach } };
}

// ── 희망이음 화면 안에서 실행되는 함수들 (eXBuilder6 cpr API) ───────────
// page.evaluate로 넘기므로 바깥 변수를 쓰지 않는다.

/* 인사·회계 화면 준비 상태 */
function pageReady() {
  try {
    const p = window.cpr && cpr.core && cpr.core.Platform ? cpr.core.Platform.INSTANCE : null;
    if (!p) return false;
    return p.getAllRunningAppInstances().some((a) => a.app && a.app.id && a.app.id.includes('main/Main'));
  } catch (e) {
    return false;
  }
}

/* 포털에서 로그인돼 있으면 [인사회계] 새 탭을 연다 */
function portalOpenErp() {
  const p = window.cpr && cpr.core && cpr.core.Platform ? cpr.core.Platform.INSTANCE : null;
  if (!p) return 'no-cpr';
  const quick = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && a.app.id.includes('udcMainQuickMenu'));
  if (!quick) return 'not-logged-in';
  try {
    const btn = quick.lookup('btnNavErp');
    if (btn) { btn.dispatchEvent(new cpr.events.CMouseEvent('click')); btn.dispatchEvent(new cpr.events.CUIEvent('tap')); }
  } catch (e) { /* DOM 클릭으로 */ }
  const el = document.querySelector('.btnNavErpDown a') || document.querySelector('.btnNavErpDown');
  if (el) el.click();
  return 'clicked';
}

/* [나의업무 > 근태신청 > 휴가신청/출장신청] 화면을 연다 */
async function pageEnsureScreen(screen) {
  const p = cpr.core.Platform.INSTANCE;
  const isVac = (a) => a.app && a.app.id && (a.app.id.includes('CEMY32110M') || a.app.id.includes('CEMY33100M'));
  const isTrip = (a) => a.app && a.app.id && a.app.id.includes('CEMY33110M');
  const find = () => p.getAllRunningAppInstances().find(screen === 'vacation' ? isVac : isTrip);
  if (find()) {
    try {
      const main = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && a.app.id.includes('main/Main'));
      const mdi = main && (main.lookup('mdiCn') || main.lookup('mdiCnter'));
      const tab = mdi && mdi.getTabItems && mdi.getTabItems().find((it) => (it.text || '').includes(screen === 'vacation' ? '휴가' : '출장'));
      if (tab && mdi.setSelectedTabItem) mdi.setSelectedTabItem(tab);
    } catch (e) { /* 탭 전환 실패는 무시 */ }
    return true;
  }
  const header = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && a.app.id.includes('udcMainHeader'));
  const rdb0 = header && header.lookup('rdb0');
  if (rdb0 && rdb0.getItems) {
    const item = rdb0.getItems().find((i) => i.value === 'cemy000012' || (i.label || '').includes('나의'));
    if (item) {
      if (rdb0.selectItem) rdb0.selectItem(item);
      rdb0.value = item.value;
      rdb0.dispatchEvent(new cpr.events.CItemEvent('item-click', { item }));
      rdb0.dispatchEvent(new cpr.events.CSelectionEvent('selection-change', { oldSelection: [], newSelection: [item] }));
      rdb0.dispatchEvent(new cpr.events.CUIEvent('value-change'));
    }
  }
  await new Promise((r) => setTimeout(r, 600));
  const main = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && a.app.id.includes('main/Main'));
  const tree = main ? main.lookup('treMenu') : null;
  if (tree && tree.getItemByValue) {
    const attend = tree.getItemByValue('CEMY00004');
    if (attend && tree.expandItem) tree.expandItem(attend);
    await new Promise((r) => setTimeout(r, 300));
    const target = tree.getItemByValue(screen === 'vacation' ? 'CEMY00006' : 'CEMY00007');
    if (target) {
      tree.selectItem(target);
      tree.dispatchEvent(new cpr.events.CItemEvent('item-click', { item: target }));
      tree.dispatchEvent(new cpr.events.CSelectionEvent('selection-change', { oldSelection: [], newSelection: [target] }));
    }
  }
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 300));
    if (find()) { await new Promise((r) => setTimeout(r, 700)); return true; }
  }
  return false;
}

/* 휴가 신청서 채우기 (저장하지 않음). v = normalizeVacation 결과 + 날짜·시간을 숫자만으로 */
async function pageFillVacation(v) {
  const p = cpr.core.Platform.INSTANCE;
  const isVac = (a) => a.app && a.app.id && (a.app.id.includes('CEMY32110M') || a.app.id.includes('CEMY33100M'));
  let app = p.getAllRunningAppInstances().find(isVac);
  if (!app) return { ok: false, text: '휴가신청 화면을 찾지 못했습니다' };
  const clickOk = () => Array.from(document.querySelectorAll('div.cl-button, button')).filter((b) => (b.innerText || '').trim() === '확인').forEach((b) => b.click());
  try {
    const udc = app.lookup('udcsetaprvatrzbtn1');
    const udcApp = udc ? udc.getEmbeddedAppInstance() : null;
    const btnNew = udcApp ? udcApp.lookup('btnNew') : null;
    if (btnNew) btnNew.click(); else app.createNewInstance().run();
  } catch (e) { /* 이미 새 문서일 수 있음 */ }
  await new Promise((r) => setTimeout(r, 400));
  clickOk();
  await new Promise((r) => setTimeout(r, 1200));
  app = p.getAllRunningAppInstances().find(isVac) || app;

  // 실제 희망이음 목록(2026-12 확인): 반가가 '반가'라는 같은 이름으로 두 개(00101·00100)라 이름이 아니라 코드로 고른다.
  // 00101 = 오후 반가(기존 도구로 실제 저장 성공), 00100 = 오전 반가. 못 찾으면 년차로 넘기지 않고 멈춘다.
  const cmb = app.lookup('cmbDclzCd');
  if (!cmb) return { ok: false, text: '휴가구분 칸을 찾지 못했습니다' };
  const items = cmb.getItems ? cmb.getItems() : [];
  const lbl = (it) => (it.label || it.text || '').trim();
  const byCode = (c) => items.find((it) => it.value === c);
  const byName = (...words) => items.find((it) => words.some((w) => lbl(it).includes(w)));
  const pickers = {
    년차: () => byName('년차', '연가'),
    오전: () => byCode('00100'),
    오후: () => byCode('00101'),
    병가: () => byName('병가'),
    경조사: () => byName('경조'),
    특별: () => byName('특별'),
    공가: () => byName('공가'),
    하계: () => byName('하계'),
    포상: () => byName('포상'),
    월차: () => byName('월차'),
  };
  const hit = (pickers[v.type] || (() => byName(v.type)))();
  if (!hit) return { ok: false, text: `휴가구분 '${v.type}'을 희망이음 목록에서 찾지 못해 채우지 않았습니다. 목록: ${items.map(lbl).join(', ')}` };
  const code = hit.value;
  const label = v.type === '오전' ? '반가(오전)' : v.type === '오후' ? '반가(오후)' : lbl(hit);
  {
    cmb.value = code;
    cmb.dispatchEvent(new cpr.events.CUIEvent('selection-change'));
    cmb.dispatchEvent(new cpr.events.CUIEvent('value-change'));
    cmb.redraw();
  }
  await new Promise((r) => setTimeout(r, 1000)); // 시스템 자동 계산 대기

  const set = (ctrl, value) => {
    if (!ctrl) return;
    try { ctrl.enabled = true; ctrl.readOnly = false; } catch (e) { /* 무시 */ }
    ctrl.value = value;
    ctrl.dispatchEvent(new cpr.events.CUIEvent('value-change'));
    ctrl.redraw();
  };
  // 종료 먼저, 시작 나중 (기존 도구에서 검증된 순서: 충돌 방지)
  set(app.lookup('dtiEndYmd') || app.lookup('dtiEndDt'), v.endDate);
  set(app.lookup('dtiBgngYmd') || app.lookup('dtiBgngDt'), v.startDate);
  await new Promise((r) => setTimeout(r, 200));
  set(app.lookup('dtiEndHhMm'), v.endTime);
  await new Promise((r) => setTimeout(r, 200));
  set(app.lookup('dtiBgngHhMm'), v.startTime);
  await new Promise((r) => setTimeout(r, 300));

  const half = v.type === '오전' || v.type === '오후';
  const ds = app.lookup('dsVacationDtl');
  if (ds && ds.getRowCount() > 0) {
    ds.setValue(0, 'dclzCd', code);
    ds.setValue(0, 'dclzNm', lbl(hit));
    ds.setValue(0, 'bgngDt', v.startDate);
    ds.setValue(0, 'endDt', v.endDate);
    ds.setValue(0, 'bgngHhMm', v.startTime);
    ds.setValue(0, 'endHhMm', v.endTime);
    if (half) {
      ds.setValue(0, 'aplcnDcnt', '0.5');
      ds.setValue(0, 'vctnDcnt', 0.5);
      ds.setValue(0, 'calcVctnDcnt', 0.5);
    }
  }
  if (half) {
    const opt = app.lookup('optTotVctnDcnt') || app.lookup('optVctnDcnt');
    if (opt) { opt.value = 0.5; opt.redraw(); }
  }
  clickOk();

  const tel = app.lookup('udczazztel2');
  if (tel) {
    tel.value = v.phone;
    const emb = tel.getEmbeddedAppInstance ? tel.getEmbeddedAppInstance() : null;
    if (emb) {
      const parts = [v.phone.slice(0, 3), v.phone.slice(3, v.phone.length - 4), v.phone.slice(-4)];
      ['ipbNo1', 'ipbNo2', 'ipbNo3'].forEach((id, i) => { const c = emb.lookup(id); if (c) c.value = parts[i]; });
    }
    tel.dispatchEvent(new cpr.events.CUIEvent('value-change'));
    tel.redraw();
  }
  set(app.lookup('ipbVctnRsnCt'), v.reason);

  let proxyResult = '';
  if (v.proxy) {
    const sip = app.lookup('sipJbagtEmpNm');
    if (sip) sip.dispatchEvent(new cpr.events.CUIEvent('search'));
    await new Promise((r) => setTimeout(r, 1800));
    const pop = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && a.app.id.includes('CECB21310P'));
    if (pop) {
      const ipb = pop.lookup('ipbEmplNm');
      if (ipb) { ipb.value = v.proxy; ipb.redraw(); }
      const btnSch = pop.lookup('btnSearch');
      if (btnSch) btnSch.dispatchEvent(new cpr.events.CMouseEvent('click'));
      await new Promise((r) => setTimeout(r, 2000));
      const grd = pop.lookup('grdList');
      const rows = grd && grd.getRowCount ? grd.getRowCount() : 0;
      if (rows > 0) grd.selectRows(0);
      const btnSel = pop.lookup('btnSelect') || pop.getContainer().getAllRecursiveChildren().find((c) => c.value === '확인' || c.text === '확인');
      if (btnSel) btnSel.dispatchEvent(new cpr.events.CMouseEvent('click'));
      proxyResult = rows > 1 ? `검색 결과 ${rows}명 중 첫 번째 선택(동명이인 확인 필요)` : rows === 1 ? '선택' : '검색 결과 없음';
    } else {
      proxyResult = '검색 창을 열지 못함';
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  const read = (id) => { const c = app.lookup(id); return c ? String(c.value == null ? '' : c.value) : ''; };
  return {
    ok: true,
    summary: {
      휴가구분: label,
      기간: `${read('dtiBgngYmd') || read('dtiBgngDt')} ${read('dtiBgngHhMm')} ~ ${read('dtiEndYmd') || read('dtiEndDt')} ${read('dtiEndHhMm')}`,
      사유: read('ipbVctnRsnCt'),
      직무대행자: v.proxy ? `${v.proxy} (${proxyResult})` : '(없음)',
    },
  };
}

/* 출장 신청서 채우기 (저장하지 않음). attach = { name, mime, base64 } 또는 null */
async function pageFillTrip(args) {
  const { v, attach } = args;
  const p = cpr.core.Platform.INSTANCE;
  const isTrip = (a) => a.app && a.app.id && a.app.id.includes('CEMY33110M');
  let app = p.getAllRunningAppInstances().find(isTrip);
  if (!app) return { ok: false, text: '출장신청 화면을 찾지 못했습니다' };
  const clickOk = () => Array.from(document.querySelectorAll('div.cl-button, button')).filter((b) => (b.innerText || '').trim() === '확인').forEach((b) => b.click());
  try {
    const udc = app.lookup('udcsetaprvatrzbtn1');
    const udcApp = udc ? udc.getEmbeddedAppInstance() : null;
    const btnNew = udcApp ? udcApp.lookup('btnNew') : null;
    if (btnNew) btnNew.click();
  } catch (e) { /* 무시 */ }
  await new Promise((r) => setTimeout(r, 400));
  clickOk();
  await new Promise((r) => setTimeout(r, 1000));
  app = p.getAllRunningAppInstances().find(isTrip) || app;

  const dm = app.lookup('dmBusinessTrip');
  if (dm) {
    dm.setValue('bztrpDcd', v.code);
    dm.setValue('bgngDt', v.startDate);
    dm.setValue('bgngHhMm', v.startTime);
    dm.setValue('endDt', v.endDate);
    dm.setValue('endHhMm', v.endTime);
    dm.setValue('bztrpPla', v.place);
    dm.setValue('bztrpPrps', v.purpose);
    dm.setValue('eduTrnYn', v.edu);
    dm.setValue('remark', v.remark);
    dm.setValue('bztrpPlaNtnCd', v.code === '02' ? 'US' : 'KR');
  }

  const memberResults = [];
  if (v.members.length) {
    const btnInsert = app.lookup('btnInsertRow') || app.getContainer().getAllRecursiveChildren().find((c) => c.value === '행추가' || c.text === '행추가' || (c.id && c.id.toLowerCase().includes('insertrow')));
    for (const name of v.members) {
      if (btnInsert) { btnInsert.click(); await new Promise((r) => setTimeout(r, 1200)); }
      const pop = p.getAllRunningAppInstances().find((a) => a.app && a.app.id && (a.app.id.includes('CEHR5E111P') || a.app.id.includes('CECB21310P')));
      if (!pop) { memberResults.push(`${name}: 직원 검색 창을 열지 못함`); continue; }
      const dmSearch = pop.lookup('dmSearchParam');
      const ipb = pop.lookup('ipbEmpNm') || pop.lookup('ipbEmplNm');
      if (dmSearch) dmSearch.setValue('empNm', name);
      if (ipb) ipb.value = name;
      const btnSearch = pop.lookup('btnSearch');
      if (btnSearch) { btnSearch.click(); await new Promise((r) => setTimeout(r, 1200)); }
      const grd = pop.lookup('grdEmpInfo') || pop.lookup('grdList');
      const rows = grd && grd.getRowCount ? grd.getRowCount() : 0;
      if (rows > 0) {
        if (typeof grd.setCheckRowIndex === 'function') grd.setCheckRowIndex(0, true);
        if (typeof grd.selectRows === 'function') grd.selectRows([0]);
      }
      await new Promise((r) => setTimeout(r, 500));
      const btnConfirm = pop.lookup('btnConfirm') || pop.lookup('btnSelect') || pop.getContainer().getAllRecursiveChildren().find((c) => c.value === '확인' || c.text === '확인');
      if (btnConfirm) btnConfirm.click();
      memberResults.push(`${name}: ${rows > 1 ? `${rows}명 중 첫 번째(동명이인 확인 필요)` : rows === 1 ? '추가' : '검색 결과 없음'}`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  const ctrlMap = { cmbBztrpDcd: v.code, dtiBgngDt: v.startDate, dtiBgngHhMm: v.startTime, dtiEndDt: v.endDate, dtiEndHhMm: v.endTime, ipbBztrpPla: v.place, ipbBztrpPrps: v.purpose, rdbEduTrnYn: v.edu, ipbRemark: v.remark };
  for (const [id, val] of Object.entries(ctrlMap)) {
    const c = app.lookup(id);
    if (c) { c.value = val; c.dispatchEvent(new cpr.events.CUIEvent('value-change')); if (c.redraw) c.redraw(); }
  }

  let attachResult = '(없음)';
  if (attach) {
    try {
      const bin = atob(attach.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], attach.name, { type: attach.mime });
      const udcAttach = app.lookup('udczazzattachmulti1');
      const udcApp = udcAttach ? udcAttach.getEmbeddedAppInstance() : null;
      const upload = udcApp ? udcApp.lookup('fileUpload') : null;
      if (upload && upload.addFile) {
        upload.addFile(file);
        if (upload.redraw) upload.redraw();
        try { upload.dispatchEvent(new cpr.events.CUIEvent('file-add')); } catch (e) { /* 무시 */ }
        attachResult = `${attach.name} 첨부`;
      } else {
        attachResult = '첨부 영역을 찾지 못함';
      }
    } catch (e) {
      attachResult = `첨부 실패: ${e.message}`;
    }
  }
  const read = (id) => { const c = app.lookup(id); return c ? String(c.value == null ? '' : c.value) : ''; };
  return {
    ok: true,
    summary: {
      출장구분: v.typeLabel,
      기간: `${read('dtiBgngDt')} ${read('dtiBgngHhMm')} ~ ${read('dtiEndDt')} ${read('dtiEndHhMm')}`,
      장소: read('ipbBztrpPla'),
      목적: read('ipbBztrpPrps'),
      교육: v.edu === 'Y' ? '예' : '아니오',
      동행: memberResults.length ? memberResults.join(', ') : '(없음)',
      첨부: attachResult,
    },
  };
}

/* 저장하기 직전, 화면에 실제로 들어 있는 값 (채울 때의 summary와 같은 모양) */
function pageReadBack(screen) {
  const p = cpr.core.Platform.INSTANCE;
  const isVac = (a) => a.app && a.app.id && (a.app.id.includes('CEMY32110M') || a.app.id.includes('CEMY33100M'));
  const isTrip = (a) => a.app && a.app.id && a.app.id.includes('CEMY33110M');
  const app = p.getAllRunningAppInstances().find(screen === 'vacation' ? isVac : isTrip);
  if (!app) return null;
  const read = (id) => { const c = app.lookup(id); return c ? String(c.value == null ? '' : c.value) : ''; };
  const span = (start, end) => `${start} ${read('dtiBgngHhMm')} ~ ${end} ${read('dtiEndHhMm')}`;
  return screen === 'vacation'
    ? { 기간: span(read('dtiBgngYmd') || read('dtiBgngDt'), read('dtiEndYmd') || read('dtiEndDt')), 사유: read('ipbVctnRsnCt') }
    : { 기간: span(read('dtiBgngDt'), read('dtiEndDt')), 장소: read('ipbBztrpPla'), 목적: read('ipbBztrpPrps') };
}

const SAVE_DONE = /(저장|신청|등록|처리|완료)(이|가)?\s*(되었|됐|하였|했)|저장\s*완료/;
const SAVE_NOT_DONE = /(오류|실패|않|못|이미|초과|불가)/; // '이미 신청되었습니다'는 저장된 것이 아니다
const SAVE_FAILED = /(오류|실패|필수|입력하|선택하|확인하십시오|없습니다|초과|이미|불가|중복|않았|않습니다|못했)/;

/** 저장 뒤 뜬 알림들 → saved(저장됨) · failed(저장 안 됨) · unknown(모름). 성공 문구를 봤을 때만 저장됨으로 본다 */
function saveVerdict(messages) {
  const list = (messages || []).filter((m) => !/하시겠습니까/.test(m));
  const last = list[list.length - 1] || '';
  if (SAVE_DONE.test(last) && !SAVE_NOT_DONE.test(last)) return 'saved';
  return list.some((m) => SAVE_FAILED.test(m)) ? 'failed' : 'unknown';
}

/* 저장 버튼을 누르고, 뜨는 알림 문구를 모아 확인을 누른다. 결과 알림이 늦게 뜰 수 있어 최대 15초 기다린다 */
async function pageSave(screen) {
  const p = cpr.core.Platform.INSTANCE;
  const isVac = (a) => a.app && a.app.id && (a.app.id.includes('CEMY32110M') || a.app.id.includes('CEMY33100M'));
  const isTrip = (a) => a.app && a.app.id && a.app.id.includes('CEMY33110M');
  const app = p.getAllRunningAppInstances().find(screen === 'vacation' ? isVac : isTrip);
  if (!app) return { ok: false, text: '신청 화면을 찾지 못했습니다' };
  let btn = null;
  try {
    const udc = app.lookup('udcsetaprvatrzbtn1');
    const udcApp = udc ? udc.getEmbeddedAppInstance() : null;
    btn = udcApp ? udcApp.lookup('btnSave') : null;
  } catch (e) { /* 아래에서 찾기 */ }
  if (!btn) btn = app.getContainer().getAllRecursiveChildren().find((c) => c.value === '저장' || c.text === '저장' || c.id === 'btnSave');
  if (!btn) return { ok: false, text: '저장 버튼을 찾지 못했습니다' };
  if (btn.click) btn.click(); else btn.dispatchEvent(new cpr.events.CMouseEvent('click'));
  const messages = [];
  let clicked = '';
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 1200));
    const dialogs = Array.from(document.querySelectorAll('.cl-dialog, [class*="dialog"]')).filter((d) => d.offsetParent !== null);
    const text = dialogs.map((d) => (d.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ');
    if (!text) {
      clicked = '';
      if (messages.length && !/하시겠습니까/.test(messages[messages.length - 1])) break; // 결과 알림까지 닫혔다
      continue;
    }
    if (text === clicked) continue; // 닫히는 중인 창의 [확인]을 두 번 누르지 않는다
    messages.push(text.slice(0, 200));
    const ok = Array.from(document.querySelectorAll('div.cl-button, button')).filter((b) => (b.innerText || '').trim() === '확인' && b.offsetParent !== null);
    clicked = text;
    if (ok.length) ok[ok.length - 1].click();
  }
  return { ok: true, messages };
}

// ── 크롬 연결과 도구 ───────────────────────────────────────────────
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

const toDigits = (v) => ({ ...v, startDate: v.startDate.replace(/-/g, ''), endDate: v.endDate.replace(/-/g, ''), startTime: v.startTime.replace(':', ''), endTime: v.endTime.replace(':', '') });

class HopeBrowser {
  /**
   * @param {{ getPort: () => number, getDefaults: () => ({phone, proxy}), saveMode: () => string,
   *           requestSaveApproval: (info) => Promise<boolean>, onLoginNeeded: () => void, onSaved: (screen) => void }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.browser = null;
    this.lastFill = null;
    this.queue = Promise.resolve();
    this.waitTurn = 0;
  }

  /** [멈춤]을 누르면 로그인 기다리기를 바로 끝낸다 (다음 요청이 줄에서 기다리지 않게) */
  cancelWait() {
    this.waitTurn += 1;
  }

  exclusive(fn) {
    const next = this.queue.then(fn, fn);
    this.queue = next.catch(() => {});
    return next;
  }

  profileDir() {
    // 기존 '희망이음 근태 도우미'와 같은 프로필: 거기서 로그인해 둔 크롬을 그대로 이어받는다
    return path.join(os.homedir(), '.chrome_debug_profile');
  }

  async connect({ launch = true } = {}) {
    if (this.browser && this.browser.isConnected()) return this.browser;
    const port = this.opts.getPort();
    if (!(await portOpen(port))) {
      if (!launch) return null;
      const exe = CHROME_PATHS.find((p) => fs.existsSync(p));
      if (!exe) throw new Error('크롬을 찾을 수 없습니다');
      spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${this.profileDir()}`, '--no-first-run', PORTAL_URL], { detached: true, stdio: 'ignore' }).unref();
      for (let i = 0; i < 20 && !(await portOpen(port)); i++) await new Promise((r) => setTimeout(r, 500));
    }
    const { chromium } = require('playwright-core');
    this.browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
    this.browser.on('disconnected', () => { this.browser = null; });
    return this.browser;
  }

  pages() {
    return this.browser ? this.browser.contexts().flatMap((c) => c.pages()) : [];
  }

  async cesPage() {
    for (const pg of this.pages().filter((x) => /ssis-ces|ces\.ssis/.test(x.url()))) {
      if (await pg.evaluate(pageReady).catch(() => false)) return pg;
    }
    return null;
  }

  /** 로그인·인사회계 화면 상태. 포털에 로그인돼 있으면 인사회계 탭을 연다 */
  async status() {
    await this.connect();
    let ces = await this.cesPage();
    if (ces) return { ok: true, state: 'ready', text: '희망이음 인사·회계 화면에 연결됐습니다.' };
    const portal = this.pages().find((x) => /ssis-ceu|ssis\.go\.kr/.test(x.url()));
    if (portal) {
      const r = await portal.evaluate(portalOpenErp).catch(() => 'error');
      if (r === 'clicked') {
        for (let i = 0; i < 15 && !ces; i++) {
          await new Promise((res) => setTimeout(res, 1000));
          ces = await this.cesPage();
        }
        if (ces) return { ok: true, state: 'ready', text: '포털에서 인사·회계 화면을 열었습니다.' };
      }
    }
    await this.showPortal(portal);
    this.opts.onLoginNeeded();
    return { ok: false, state: 'login', text: '희망이음 로그인이 필요합니다. 크롬 창에서 공동인증서 또는 간편인증으로 로그인해 주세요. 로그인하면 이어서 진행합니다.' };
  }

  /** 사람이 로그인할 때까지 기다린다 (최대 waitSeconds초) */
  async waitLogin(waitSeconds = 300) {
    const end = Date.now() + Math.min(Math.max(Number(waitSeconds) || 300, 10), 600) * 1000;
    const turn = this.waitTurn;
    let last = await this.status();
    while (!last.ok && Date.now() < end) {
      for (let i = 0; i < 8 && turn === this.waitTurn; i++) await new Promise((r) => setTimeout(r, 500));
      if (turn !== this.waitTurn) return { ok: false, state: 'login', text: '사용자가 멈춰서 로그인 기다리기를 끝냈습니다.' };
      // 사용자가 크롬을 닫았으면 다시 띄우지 않는다
      if (!(await this.connect({ launch: false }))) return { ok: false, state: 'login', text: '크롬 창이 닫혀 로그인 기다리기를 끝냈습니다. 필요하면 다시 요청해 주세요.' };
      if (await this.cesPage()) return { ok: true, state: 'ready', text: '로그인을 확인했습니다. 이어서 진행합니다.' };
      const portal = this.pages().find((x) => /ssis-ceu|ssis\.go\.kr/.test(x.url()));
      if (portal && (await portal.evaluate(portalOpenErp).catch(() => '')) === 'clicked') {
        for (let i = 0; i < 15; i++) {
          await new Promise((r) => setTimeout(r, 1000));
          if (await this.cesPage()) return { ok: true, state: 'ready', text: '로그인을 확인하고 인사·회계 화면을 열었습니다.' };
        }
      }
    }
    return last.ok ? last : { ok: false, state: 'login', text: '기다리는 동안 로그인이 확인되지 않았습니다. 로그인한 뒤 다시 요청해 주세요.' };
  }

  async readyPage(screen) {
    await this.connect();
    const ces = await this.cesPage();
    if (!ces) return { error: (await this.status()).text };
    const opened = await ces.evaluate(pageEnsureScreen, screen);
    if (!opened) return { error: `[나의업무 > 근태신청 > ${screen === 'vacation' ? '휴가신청' : '출장신청'}] 화면을 열지 못했습니다.` };
    return { page: ces };
  }

  async fillVacation(params) {
    this.lastFill = null; // 채우기에 실패하면 앞 신청이 남아 확인 창과 다른 값이 저장되지 않게
    const checked = normalizeVacation(params, this.opts.getDefaults());
    if (!checked.ok) return { ok: false, text: `채우지 않았습니다.\n- ${checked.errors.join('\n- ')}` };
    const { page, error } = await this.readyPage('vacation');
    if (error) return { ok: false, text: error };
    const res = await page.evaluate(pageFillVacation, toDigits(checked.value));
    if (!res.ok) return res;
    this.lastFill = { screen: 'vacation', summary: res.summary };
    return { ok: true, text: `휴가신청서를 채웠습니다(아직 저장 안 함).\n${Object.entries(res.summary).map(([k, v]) => `${k}: ${v}`).join('\n')}` };
  }

  async fillTrip(params) {
    this.lastFill = null;
    const checked = normalizeTrip(params);
    if (!checked.ok) return { ok: false, text: `채우지 않았습니다.\n- ${checked.errors.join('\n- ')}` };
    const { page, error } = await this.readyPage('trip');
    if (error) return { ok: false, text: error };
    const v = checked.value;
    let attach = null;
    if (v.attach) {
      const ext = path.extname(v.attach).toLowerCase();
      const mime = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }[ext] || 'application/octet-stream';
      attach = { name: path.basename(v.attach), mime, base64: fs.readFileSync(v.attach).toString('base64') };
    }
    const res = await page.evaluate(pageFillTrip, { v: toDigits({ ...v, attach: undefined }), attach });
    if (!res.ok) return res;
    this.lastFill = { screen: 'trip', summary: res.summary };
    return { ok: true, text: `출장신청서를 채웠습니다(아직 저장 안 함).\n${Object.entries(res.summary).map(([k, val]) => `${k}: ${val}`).join('\n')}` };
  }

  async save() {
    if (!this.lastFill) return { ok: false, text: '먼저 hope_fill_vacation 또는 hope_fill_trip으로 채워야 합니다.' };
    const { screen, summary } = this.lastFill;
    const mode = this.opts.saveMode();
    if (mode === 'deny') return { ok: false, text: "설정에서 '희망이음 신청 저장'을 막아 두어 저장하지 않았습니다." };
    if (mode === 'ask') {
      const labels = Object.fromEntries(Object.keys(summary).map((k) => [k, k]));
      const approved = await this.opts.requestSaveApproval({ title: screen === 'vacation' ? '휴가신청을 저장할까요?' : '출장신청을 저장할까요?', labels, values: summary });
      if (!approved) { this.lastFill = null; return { ok: true, saved: false, text: '사용자가 저장하지 않기로 했습니다. 희망이음 화면에 채운 내용은 그대로 있습니다.' }; }
    }
    const { page, error } = await this.readyPage(screen);
    if (error) return { ok: false, text: error };
    this.lastFill = null;
    const now = await page.evaluate(pageReadBack, screen).catch(() => null);
    const changed = now ? Object.keys(now).filter((k) => now[k] !== summary[k]) : ['신청 화면'];
    if (changed.length) return { ok: false, saved: false, text: `채운 뒤 화면 값이 바뀌어(${changed.join(', ')}) 저장하지 않았습니다. 다시 채워 주세요.` };
    const unsure = '저장됐을 수 있으니, 희망이음 근태신청 목록을 직접 확인하기 전에는 이 신청을 다시 넣지 마세요.';
    let res;
    try {
      res = await page.evaluate(pageSave, screen);
    } catch (err) {
      return { ok: false, saved: null, text: `저장하는 중 화면과 연결이 끊겼습니다(${err.message}). ${unsure}` };
    }
    if (!res.ok) return { ok: false, saved: false, text: `희망이음 저장 결과: ${res.text}` };
    const said = res.messages.join(' → ');
    const verdict = saveVerdict(res.messages);
    if (verdict === 'saved') {
      this.opts.onSaved(screen);
      return { ok: true, saved: true, text: `희망이음 저장 결과: ${said}` };
    }
    if (verdict === 'failed') return { ok: false, saved: false, text: `희망이음이 저장하지 않았습니다: ${said}` };
    return { ok: false, saved: null, text: `저장 결과를 확인하지 못했습니다(${said ? `알림: ${said}` : '알림 문구 없음'}). ${unsure}` };
  }

  /** 희망이음 탭을 앞으로 (없으면 새 탭으로 포털을 연다. 사용자의 다른 탭은 건드리지 않음) */
  async showPortal(existing) {
    let pg = existing;
    if (!pg) {
      const ctx = this.browser.contexts()[0];
      pg = ctx ? await ctx.newPage().catch(() => null) : null;
      if (pg) await pg.goto(PORTAL_URL).catch(() => {});
    }
    if (pg) await pg.bringToFront().catch(() => {});
  }

  /** 로그인용으로 크롬을 띄우기만 한다 */
  async openForLogin() {
    await this.connect();
    await this.showPortal(this.pages().find((x) => /ssis/.test(x.url())));
    return { ok: true, text: '희망이음 크롬 창을 열었습니다. 공동인증서 또는 간편인증으로 로그인해 주세요.' };
  }

  async close() {
    // 크롬은 사용자 로그인을 유지하도록 닫지 않고 연결만 끊는다
    if (this.browser) await this.browser.close().catch(() => {});
    this.browser = null;
  }
}

module.exports = { HopeBrowser, normalizeVacation, normalizeTrip, saveVerdict };
