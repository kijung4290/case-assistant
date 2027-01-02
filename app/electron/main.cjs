// 사례관리 비서실 앱 본체.
// 화면(renderer) ↔ 이 파일 ↔ Claude Code(claude -p, 비서실 폴더) ↔ MCP 서버 ↔ 로컬 다리(bridge) ↔ 이 파일
'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Notification, Tray, Menu, nativeImage, safeStorage, nativeTheme, globalShortcut, session, powerMonitor } = require('electron');
const { DeskPet } = require('./desk-pet.cjs');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { AgentRun, findClaude, MODELS } = require('./agent.cjs');
const { startBridge } = require('./bridge.cjs');
const { parseSheetId, toSheetUrl } = require('./sheet-link.cjs');
const { readSettings, writeSettings, repairSettings } = require('./settings-store.cjs');
const { listSkills, routeSkill } = require('./skills.cjs');
const { ChatStore, titleFrom } = require('./chat-store.cjs');
const appLock = require('./app-lock.cjs');
const { PerfBrowser } = require('./perf-browser.cjs');
const { VehicleBrowser, isWebAppUrl } = require('./vehicle-browser.cjs');
const { HopeBrowser } = require('./hope-browser.cjs');
const { GalleryBrowser, DEFAULT_TEAM } = require('./gallery-browser.cjs');
const { savePhotos, attachmentLine, makeEncoder } = require('./photo-inbox.cjs');
const credentials = require('./credential-store.cjs');
const aiProvider = require('./ai-provider.cjs');
const voiceMod = require('./voice.cjs');
const petTalk = require('./pet-talk.cjs');
const { WebRemote } = require('./web-remote.cjs');
const { TalkTab, talkWebFile } = require('./talk-tab.cjs');
const { TalkDevice } = require('./talk-device.cjs');
const engines = require('./engines.cjs');
const { normalizeSchedules, describeSchedule, syncTasks } = require('./scheduler.cjs');
const { CATEGORIES, normalizePolicy, decide, approvalGuidance } = require('./approval-policy.cjs');

const MAX_PROMPT = 8000;
const APPROVAL_TIMEOUT_MS = 10 * 60 * 1000;

let win = null;
let bridge = null;
let perf = null;
let vehicle = null;
let hope = null;
let gallery = null;
let web = null; // 휴대폰 웹 화면 (Tailscale 전용)
let talkTab = null; // 비서톡 탭 (원본은 ../talk-src)
let talkDevice = null; // 피클용 전용 주소를 지키는 도구
// 홈페이지 관리자 계정은 Windows 자격 증명 관리자에 이 이름으로 둔다 (사용자 결정 2026-12-09)
const GALLERY_CREDENTIAL = '사례관리비서실-홈페이지';

let run = null;
let sessionId = null;
const pending = new Map();

// ── 설정 (사용자별, userData/settings.json) ─────────────────────────
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const mcpConfigFile = () => path.join(app.getPath('userData'), 'mcp-config.json');

// 설치판의 비서실 폴더: 상담 내용이 생길 수 있어 OneDrive로 동기화될 수 있는 '문서' 대신 LOCALAPPDATA에 둔다
function managedOfficeDir() {
  return path.join(process.env.LOCALAPPDATA || app.getPath('userData'), '사례관리비서실');
}

function defaultOfficeDir() {
  // 개발 중에는 app 폴더의 상위(사례관리비서실)를 쓴다
  return app.isPackaged ? managedOfficeDir() : path.resolve(__dirname, '..', '..');
}

// 설치 파일에 함께 들어 있는 비서실 기본 파일(스킬·규칙·스크립트)
const MANAGED_PATHS = ['CLAUDE.md', '.claude/settings.json', '.claude/skills', 'scripts', 'samples', 'config/office.example.json'];
const USER_DIRS = ['inbox', 'drafts', 'logs', 'output', 'templates', 'config'];

/**
 * 설치판 첫 실행·업데이트 때 비서실 폴더를 준비한다.
 * - 앱이 관리하는 폴더(LOCALAPPDATA)일 때만 손댄다. 사용자가 다른 폴더(예: 개발 폴더)를 고르면 건드리지 않는다.
 * - 스킬·규칙·스크립트는 앱 버전이 바뀔 때마다 새것으로 바꾼다.
 * - 사용자 데이터(config/office.json·connections.json, inbox·drafts·logs·output·templates)는 절대 덮어쓰지 않는다.
 */
function provisionOffice() {
  if (!app.isPackaged) return;
  const dir = loadSettings().officeDir;
  if (path.resolve(dir).toLowerCase() !== path.resolve(managedOfficeDir()).toLowerCase()) return;
  const bundle = path.join(process.resourcesPath, 'office');
  const marker = path.join(dir, '.app-version');
  let current = '';
  try {
    current = fs.readFileSync(marker, 'utf8').trim();
  } catch {
    // 첫 실행
  }
  for (const d of USER_DIRS) fs.mkdirSync(path.join(dir, d), { recursive: true });
  if (current !== app.getVersion()) {
    for (const rel of MANAGED_PATHS) {
      const src = path.join(bundle, rel);
      const dest = path.join(dir, rel);
      if (!fs.existsSync(src)) continue;
      // 지워진 스킬이 남지 않도록 폴더째 바꾼다
      if (fs.statSync(src).isDirectory()) fs.rmSync(dest, { recursive: true, force: true });
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.cpSync(src, dest, { recursive: true, force: true });
    }
    fs.writeFileSync(marker, app.getVersion());
  }
  // 사용자 설정이 없을 때만 예시(모든 잠금 false)로 만든다
  const officeJson = path.join(dir, 'config', 'office.json');
  if (!fs.existsSync(officeJson)) fs.copyFileSync(path.join(dir, 'config', 'office.example.json'), officeJson);
}

const DEFAULT_APP_NAME = '사례관리 비서실';
const APP_NAME_MAX = 20;
const AGENT_NAME_MAX = 12;

/** 이름 설정 정리: 앱 이름 20자, 비서 이름 12자까지. 빈 칸은 기본 이름 */
function normalizeNames(raw) {
  const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const out = { app: clean(raw && raw.app, APP_NAME_MAX), agents: {} };
  const agents = raw && raw.agents && typeof raw.agents === 'object' ? raw.agents : {};
  for (const [key, value] of Object.entries(agents)) {
    const name = clean(value, AGENT_NAME_MAX);
    if (/^[a-z0-9-]{1,40}$/.test(key) && name) out.agents[key] = name;
  }
  return out;
}

const GLASSES_STYLES = ['black', 'round', 'blue', 'sun'];

/** 캐릭터 안경 설정 정리: 비서 키(default 또는 스킬 이름) → 허용된 안경 스타일 */
function normalizeGlasses(raw) {
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const [key, value] of Object.entries(src)) {
    if (/^[a-z0-9-]{1,40}$/.test(key) && typeof value === 'string' && GLASSES_STYLES.includes(value)) {
      out[key] = value;
    }
  }
  return out;
}

const appName = () => loadSettings().names.app || DEFAULT_APP_NAME;

const REMOTE_PORT = 8795; // pii-shield(8790·8791)와 겹치지 않게
function normalizeRemote(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const port = Number(r.port);
  const devices = (Array.isArray(r.devices) ? r.devices : [])
    .filter((d) => d && /^[a-f0-9]{64}$/.test(String(d.hash)) && typeof d.id === 'string')
    .map((d) => ({ id: d.id, name: String(d.name || '기기').slice(0, 40), hash: d.hash, created: String(d.created || ''), lastSeen: String(d.lastSeen || ''), ...(/^[A-Za-z0-9]{1,64}$/.test(String(d.node || '')) ? { node: d.node } : {}) })); // node: 승인한 휴대폰의 Tailscale 기기 번호
  return { enabled: r.enabled === true, port: Number.isInteger(port) && port > 1024 && port < 65536 ? port : REMOTE_PORT, devices };
}

function loadSettings() {
  const saved = readSettings(settingsFile()).data;
  return {
    officeDir: typeof saved.officeDir === 'string' && saved.officeDir ? saved.officeDir : defaultOfficeDir(),
    // 설정 → 연결 → 웹앱: 비서(스킬 이름)마다 { 웹앱 링크, 결과 시트 링크 }.
    // 예전 칸(perfUrl·perfSheetUrl·vehicle.url)은 읽어서 옮기고, 저장하면 새 칸에만 남는다
    webapps: mergeWebapps(normalizeWebapps({
      'performance-entry': { url: saved.perfUrl, sheet: saved.perfSheetUrl },
      'vehicle-log': { url: saved.vehicle && saved.vehicle.url },
    }), saved.webapps),
    claudePath: typeof saved.claudePath === 'string' ? saved.claudePath : '',
    model: MODELS.includes(saved.model) ? saved.model : '',
    sheets: Array.isArray(saved.sheets) ? saved.sheets : [],
    templates: Array.isArray(saved.templates) ? saved.templates : [],
    schedules: Array.isArray(saved.schedules) ? saved.schedules : [],
    perfHidden: saved.perfHidden !== false, // 기본: 실적 웹앱은 창 없이 뒤에서 조작
    // 일의 종류별 승인 방식 (auto·ask·deny). 기본은 모두 자동 허용(사용자 결정 2026-12-09). 차단 규칙·훅은 그대로
    approvals: normalizePolicy(saved.approvals),
    // 희망이음: 디버깅 포트(기존 근태 도우미와 같은 9222), 비상연락처·기본 직무대행자(앱에만 저장, 에이전트에게 보내지 않음)
    hopePort: Number.isInteger(saved.hopePort) && saved.hopePort > 1024 && saved.hopePort < 65536 ? saved.hopePort : 9222,
    hopePhone: typeof saved.hopePhone === 'string' ? saved.hopePhone : '',
    hopeProxy: typeof saved.hopeProxy === 'string' ? saved.hopeProxy : '',
    autoUpdate: saved.autoUpdate === 'onquit' ? 'onquit' : 'idle', // 기본: 받으면 쉬는 때 바로 설치
    deskPet: saved.deskPet !== false, // 기본: 닫거나 최소화하면 바탕화면 캐릭터로
    chatHistory: saved.chatHistory === 'erase' ? 'erase' : 'keep', // 기본: 대화를 보관해 목록에 보임 (사용자 요청 2026-12-10)
    lock: appLock.normalizeLock(saved.lock), // 잠금: 비밀번호 해시만 (켜기는 비밀번호가 있을 때만)
    autoStartHidden: saved.autoStartHidden !== false, // 컴퓨터를 켜서 자동 실행될 때 창 대신 바탕화면 캐릭터로 (기본)
    theme: ['light', 'night', 'system'].includes(saved.theme) ? saved.theme : 'light', // 화면: 박주임 클레이 낮(기본)·밤·Windows 따라
    names: normalizeNames(saved.names), // 설정 → 캐릭터·이름: 앱 이름·비서 이름 (비우면 기본 이름)
    glasses: normalizeGlasses(saved.glasses), // 설정 → 캐릭터·이름: 비서별 안경 스타일 (비우면 안 씀)
    ai: aiProvider.normalizeAi(saved.ai), // 설정 → AI 연결: 구독(기본) 또는 API 키 (키는 자격 증명 관리자에)
    remote: normalizeRemote(saved.remote), // 설정 → 휴대폰 연결: Tailscale 웹 화면 (기본 꺼짐)
    gallery: { team: saved.gallery && typeof saved.gallery.team === 'string' && saved.gallery.team.trim() ? saved.gallery.team.trim() : DEFAULT_TEAM },
    vehicle: normalizeVehicle(saved.vehicle), // 차량일지: 기본 운전원·기본 차량 (링크는 webapps에)
    petTalk: petTalk.normalizePetTalk(saved.petTalk), // 바탕화면 캐릭터가 가끔 말 걸기 (기본 켬·보통)
    voice: voiceMod.normalizeVoice(saved.voice), // 설정 → 음성: ElevenLabs 받아 적기·읽어 주기 (기본 꺼짐, 키는 자격 증명 관리자에)
  };
}

const webappOf = (skill) => loadSettings().webapps[skill] || { url: '', sheet: '' };
const cleanText = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');

function normalizeVehicle(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  return { driver: cleanText(v.driver, 20), car: cleanText(v.car, 40) };
}

/** { 스킬 이름: { url: 웹앱 링크, sheet: 결과 시트 링크 } }. 글자 하나만 오면 웹앱 링크로 본다. 둘 다 비면 버린다 (모양 검사는 저장할 때) */
function normalizeWebapps(raw) {
  const out = {};
  for (const [skill, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    const o = v && typeof v === 'object' ? v : { url: v };
    const entry = { url: cleanText(o.url, 400), sheet: cleanText(o.sheet, 400) };
    if (/^[a-z0-9-]{1,40}$/.test(skill) && (entry.url || entry.sheet)) out[skill] = entry;
  }
  return out;
}

/** 비서별로 칸 단위로 덮어쓴다 (보낸 칸만 바뀜. 빈 글자를 보내면 그 칸을 지움) */
function mergeWebapps(cur, next) {
  const out = { ...cur };
  for (const [skill, v] of Object.entries(next && typeof next === 'object' ? next : {})) {
    const change = v && typeof v === 'object' ? v : { url: v };
    out[skill] = { ...(cur[skill] || {}), ...change };
  }
  return normalizeWebapps(out);
}

// ── 데이터 연결(구글 시트)·양식 연결(HWP 등) ──────────────────────────
const TEMPLATE_EXTS = ['.hwp', '.hwpx']; // 서식을 그대로 두고 칸만 채울 수 있는 형식 (kordoc patch_document)
const TEMPLATE_MAX_BYTES = 20 * 1024 * 1024;
const cleanName = (s) => String(s || '').trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 30);

function normalizeSheets(list) {
  const out = [];
  for (const raw of list) {
    const name = cleanName(raw && raw.name);
    if (!name) throw new Error('구글 시트: 시트 이름을 적어 주세요');
    if (out.some((s) => s.name === name)) throw new Error(`구글 시트: '${name}' 이름이 두 번 있습니다`);
    const id = parseSheetId(raw.id);
    if (!id) throw new Error(`구글 시트: '${name}'의 시트 주소(또는 ID)가 올바르지 않습니다`);
    const access = raw.access === 'write' ? 'write' : 'read';
    // 탭 이름(시트 안의 탭)과 쓰는 업무(예: case-note → 상담일지 탭에 입력)
    const tab = String(raw.tab || '').trim().replace(/[\\/?*[\]:]/g, '').slice(0, 50);
    const skill = String(raw.skill || '').trim().slice(0, 40);
    out.push({ name, id, tab, skill, access, purpose: String(raw.purpose || '').trim().slice(0, 200) });
  }
  return out;
}

/** 상담일지 비서는 '읽기·쓰기' 시트에만 입력한다 (case-note SKILL.md 1번). 쓸 시트가 하나도 없으면 알린다 */
function sheetWarnings(sheets) {
  const mine = sheets.filter((s) => s.skill === 'case-note');
  if (!mine.length || mine.some((s) => s.access === 'write')) return [];
  return [`상담일지에 연결한 '${mine[0].name}' 시트가 '읽기'라서 상담일지를 입력할 수 없습니다. 권한을 '읽기·쓰기'로 바꾸고 다시 저장해 주세요`];
}

function normalizeTemplates(list) {
  const out = [];
  for (const raw of list) {
    const name = cleanName(raw && raw.name);
    if (!name) throw new Error('한글 양식: 양식 이름을 적어 주세요');
    if (out.some((t) => t.name === name)) throw new Error(`한글 양식: '${name}' 이름이 두 번 있습니다`);
    const source = String(raw.source || '').trim();
    const ext = path.extname(source).toLowerCase();
    if (!TEMPLATE_EXTS.includes(ext)) throw new Error(`한글 양식: '${name}'은 ${TEMPLATE_EXTS.join('·')} 파일만 쓸 수 있습니다`);
    out.push({ name, source, ext, skill: String(raw.skill || '').trim().slice(0, 40), purpose: String(raw.purpose || '').trim().slice(0, 200) });
  }
  return out;
}

/**
 * 양식 파일을 비서실 templates/ 로 복사하고(원본은 건드리지 않음), 에이전트가 읽을 연결 목록을
 * config/connections.json 으로 쓴다. config/ 는 에이전트가 고칠 수 없는 폴더라 앱만 바꾼다.
 */
function syncConnections(settings) {
  const officeDir = settings.officeDir;
  const warnings = [];
  const templates = [];
  fs.mkdirSync(path.join(officeDir, 'templates'), { recursive: true });
  fs.mkdirSync(path.join(officeDir, 'output'), { recursive: true });
  for (const t of settings.templates) {
    const rel = `templates/${t.name}${t.ext}`;
    const dest = path.join(officeDir, rel);
    try {
      const stat = fs.statSync(t.source);
      if (stat.size > TEMPLATE_MAX_BYTES) throw new Error('20MB를 넘습니다');
      if (path.resolve(t.source) !== path.resolve(dest)) fs.copyFileSync(t.source, dest);
    } catch (err) {
      if (!fs.existsSync(dest)) {
        warnings.push(`양식 '${t.name}'을 가져오지 못했습니다: ${err.message}`);
        continue;
      }
      warnings.push(`양식 '${t.name}' 원본을 읽지 못해 예전에 가져온 사본을 씁니다`);
    }
    templates.push({ name: t.name, file: rel, ext: t.ext.slice(1), skill: t.skill, purpose: t.purpose });
  }
  const connections = {
    updatedAt: new Date().toISOString(),
    sheets: settings.sheets.map((s) => ({ ...s, url: `https://docs.google.com/spreadsheets/d/${s.id}/edit` })),
    templates,
  };
  fs.mkdirSync(path.join(officeDir, 'config'), { recursive: true });
  fs.writeFileSync(path.join(officeDir, 'config', 'connections.json'), JSON.stringify(connections, null, 2));
  return warnings;
}

function saveSettings(next) {
  const cur = loadSettings();
  const merged = {
    officeDir: typeof next.officeDir === 'string' && next.officeDir.trim() ? next.officeDir.trim() : cur.officeDir,
    // 화면은 카드마다 { url, sheet }를 보낸다(비운 칸 = 지움). 한 비서·한 칸만 보내면 그것만 바꾼다
    webapps: next.webapps && typeof next.webapps === 'object' ? mergeWebapps(cur.webapps, next.webapps) : cur.webapps,
    claudePath: typeof next.claudePath === 'string' ? next.claudePath.trim() : cur.claudePath,
    model: typeof next.model === 'string' ? next.model : cur.model,
    sheets: Array.isArray(next.sheets) ? normalizeSheets(next.sheets) : cur.sheets,
    templates: Array.isArray(next.templates) ? normalizeTemplates(next.templates) : cur.templates,
    schedules: Array.isArray(next.schedules) ? normalizeSchedules(next.schedules, MODELS) : cur.schedules,
    perfHidden: typeof next.perfHidden === 'boolean' ? next.perfHidden : cur.perfHidden,
    approvals: next.approvals && typeof next.approvals === 'object' ? normalizePolicy(next.approvals) : cur.approvals,
    hopePort: next.hopePort !== undefined ? Number(next.hopePort) : cur.hopePort,
    hopePhone: typeof next.hopePhone === 'string' ? next.hopePhone.replace(/[^\d-]/g, '').slice(0, 13) : cur.hopePhone,
    hopeProxy: typeof next.hopeProxy === 'string' ? next.hopeProxy.trim().slice(0, 20) : cur.hopeProxy,
    autoUpdate: next.autoUpdate === 'onquit' || next.autoUpdate === 'idle' ? next.autoUpdate : cur.autoUpdate,
    deskPet: typeof next.deskPet === 'boolean' ? next.deskPet : cur.deskPet,
    chatHistory: next.chatHistory === 'erase' || next.chatHistory === 'keep' ? next.chatHistory : cur.chatHistory,
    autoStartHidden: typeof next.autoStartHidden === 'boolean' ? next.autoStartHidden : cur.autoStartHidden,
    theme: ['light', 'night', 'system'].includes(next.theme) ? next.theme : cur.theme,
    lock: appLock.normalizeLock({ ...cur.lock, enabled: next.lock && typeof next.lock.enabled === 'boolean' ? next.lock.enabled : cur.lock.enabled }),
    names: next.names && typeof next.names === 'object' ? normalizeNames(next.names) : cur.names,
    glasses: next.glasses && typeof next.glasses === 'object' ? normalizeGlasses(next.glasses) : cur.glasses,
    ai: next.ai && typeof next.ai === 'object' ? aiProvider.normalizeAi(next.ai) : cur.ai,
    // 연결한 기기 목록은 화면에서 덮어쓰지 않는다 (켜기·포트만)
    remote: next.remote && typeof next.remote === 'object' ? normalizeRemote({ ...next.remote, devices: cur.remote.devices }) : cur.remote,
    gallery: { team: next.gallery && typeof next.gallery.team === 'string' ? next.gallery.team.trim().replace(/^\[|\]$/g, '').slice(0, 20) || DEFAULT_TEAM : cur.gallery.team },
    vehicle: next.vehicle && typeof next.vehicle === 'object' ? normalizeVehicle({ ...cur.vehicle, ...next.vehicle }) : cur.vehicle,
    voice: next.voice && typeof next.voice === 'object' ? voiceMod.normalizeVoice({ ...cur.voice, ...next.voice }) : cur.voice,
    petTalk: next.petTalk && typeof next.petTalk === 'object' ? petTalk.normalizePetTalk({ ...cur.petTalk, ...next.petTalk }) : cur.petTalk,
  };
  for (const [skill, w] of Object.entries(merged.webapps)) {
    const label = ((listSkills(merged.officeDir).find((s) => s.name === skill) || {}).webapp || {}).label || skill;
    if (w.url && !isWebAppUrl(w.url)) {
      throw new Error(`${label} 링크는 https://script.google.com/…/exec 모양이어야 합니다 (웹앱 배포 링크를 그대로 붙여 넣어 주세요)`);
    }
    if (w.sheet) {
      const sheetUrl = toSheetUrl(w.sheet); // ID만 넣어도 주소로 바꿔 저장
      if (!sheetUrl) throw new Error(`${label}의 결과 시트 주소(또는 ID)가 올바르지 않습니다`);
      w.sheet = sheetUrl;
    }
  }
  if (!(Number.isInteger(merged.hopePort) && merged.hopePort > 1024 && merged.hopePort < 65536)) throw new Error('희망이음 디버깅 포트는 1025~65535 사이 숫자입니다');
  if (!MODELS.includes(merged.model)) throw new Error('모델은 기본·opus·sonnet·haiku 중에서 고를 수 있습니다');
  const aiErrors = aiProvider.checkAi(merged.ai);
  if (aiErrors.length) throw new Error(aiErrors.join(' / '));
  writeSettings(settingsFile(), merged);
  let warnings = [];
  if (Array.isArray(next.sheets) || Array.isArray(next.templates) || next.officeDir) {
    warnings = syncConnections(merged);
    if (Array.isArray(next.sheets)) warnings.push(...sheetWarnings(merged.sheets));
  }
  return { ...merged, warnings };
}

function officeStatus(officeDir) {
  const ok = fs.existsSync(path.join(officeDir, '.claude', 'skills'));
  return { ok, officeDir, claude: findClaude(loadSettings().claudePath), node: !!engines.findNode() };
}

// 비서실 설정 파일은 앱도 읽기만 한다. 못 읽으면 잠금(fail-closed)
function perfAllowed() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(loadSettings().officeDir, 'config', 'office.json'), 'utf8'));
    return !!(cfg['실적입력_기관확인'] && cfg['실적입력_기관확인']['완료'] === true);
  } catch {
    return false;
  }
}

// 실적을 저장하면: 화면의 '저장 내역'에 보여 주고(사용자가 나중에 시트에서 고칠 수 있게),
// 실행 기록에는 날짜만 남긴다(이름·내용은 남기지 않음).
function onPerformanceSaved(values, status) {
  broadcast('perf:saved', { values, status, at: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) });
  if (status === 'saved') logPerformanceSaved(values);
}

// 실적 저장 기록은 앱이 직접 남긴다(에이전트가 고칠 수 있는 스크립트를 main에서 불러오지 않는다).
function logPerformanceSaved(values) {
  try {
    const date = String(values.date || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
    const file = path.join(loadSettings().officeDir, 'logs', 'runs.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at, skill: 'performance', event: 'entered', session: date, runId: `P_${date}`, source: 'app' }) + '\n');
  } catch (err) {
    console.error('실적 기록 실패:', err.message);
  }
}

// Claude Code는 대화를 ~/.claude/projects/<폴더>/<세션ID>.jsonl 로 저장한다.
// 실적 입력 대화에는 실명이 들어가므로, 새 대화를 시작하거나 앱을 닫을 때 지난 대화 파일을 지운다.
function deleteSessionFile(id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return;
  const root = path.join(app.getPath('home'), '.claude', 'projects');
  let dirs = [];
  try {
    dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    return;
  }
  for (const d of dirs) {
    const file = path.join(root, d.name, `${id}.jsonl`);
    try {
      fs.rmSync(file, { force: true });
      fs.rmSync(path.join(root, d.name, id), { recursive: true, force: true }); // 대화에 딸린 폴더
    } catch {
      // 다음 폴더
    }
  }
}

const usedSessions = new Set();

// ── 승인 창 ────────────────────────────────────────────────────────
const pendingInfo = new Map(); // 승인 요청 내용 (휴대폰에서 다시 들어와도 보이게)
function askApproval(request) {
  if ((!win || win.isDestroyed()) && !(web && web.running())) return Promise.resolve(false);
  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const done = (allow) => {
      clearTimeout(timer);
      pending.delete(id);
      pendingInfo.delete(id);
      broadcast('approval:resolved', { id });
      resolve(allow);
    };
    const timer = setTimeout(() => done(false), APPROVAL_TIMEOUT_MS);
    pending.set(id, done);
    pendingInfo.set(id, { id, ...request });
    broadcast('approval:request', { id, ...request });
    openMain(); // 바탕화면 캐릭터로 숨어 있어도 확인 창이 보이게
  });
}

// 승인 창에는 실제로 실행될 내용 전체를 보여 준다. 잘라서 보여 주면 안 보이는 뒷부분까지 승인하게 되므로,
// 사람이 읽을 수 없을 만큼 길면 아예 거절한다.
const APPROVAL_MAX_CHARS = 20000;
function fullInput(input) {
  return JSON.stringify(input || {}, null, 2);
}

// ── 로컬 다리 경로 ─────────────────────────────────────────────────
function perfRoute(fn) {
  return async (body) => {
    try {
      return await fn(body);
    } catch (err) {
      return { ok: false, text: `실적 웹앱 조작 중 문제가 생겼습니다: ${err.message}` };
    }
  };
}

// 설정 → 연결의 [연결 확인]을 처리할 비서별 브라우저. 웹앱 비서를 새로 만들면 여기에 한 줄 더한다
function webappBrowser(skill) {
  return { 'performance-entry': perf, 'vehicle-log': vehicle }[skill] || null;
}

function vehicleRoute(fn) {
  return async (body) => {
    try {
      return await fn(body || {});
    } catch (err) {
      return { ok: false, text: `차량일지 웹앱 조작 중 문제가 생겼습니다: ${err.message}` };
    }
  };
}

// 차량일지를 제출하면 대화창에 한 줄 남기고, 실행 기록에는 날짜만 남긴다(용무·목적지는 남기지 않음)
function onVehicleSaved(values, status) {
  const when = `${String(values.startTime || '').replace('T', ' ')}~${String(values.endTime || '').slice(11)}`;
  sendEvent({ kind: 'notice', sheetSkill: 'vehicle-log', text: status === 'saved' ? `🚗 차량일지 제출: ${values.vehicle} ${when}` : `⚠️ 차량일지 제출 결과 확인 불가: ${values.vehicle} ${when} (시트에서 확인 필요)` });
  if (status !== 'saved') return;
  try {
    const date = String(values.startTime || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
    const file = path.join(loadSettings().officeDir, 'logs', 'runs.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at, skill: 'vehicle-log', event: 'entered', session: date, runId: `V_${date}`, source: 'app' }) + '\n');
  } catch (err) {
    console.error('차량일지 기록 실패:', err.message);
  }
}

function hopeRoute(fn) {
  return async (body) => {
    try {
      return await fn(body || {});
    } catch (err) {
      return { ok: false, text: `희망이음 조작 중 문제가 생겼습니다: ${err.message}` };
    }
  };
}

function galleryRoute(fn) {
  return async (body) => {
    try {
      return await fn(body || {});
    } catch (err) {
      return { ok: false, text: `홈페이지 조작 중 문제가 생겼습니다: ${err.message}` };
    }
  };
}

// ── 포토갤러리 ──────────────────────────────────────────────────────
const galleryDir = () => path.join(loadSettings().officeDir, 'inbox', '갤러리');

/** 확인 창용 작은 썸네일 (사진 원본을 화면으로 보내지 않는다) */
function thumbnails(files) {
  return files.map((f) => {
    try {
      const img = nativeImage.createFromPath(f);
      return img.isEmpty() ? '' : img.resize({ width: 160, quality: 'good' }).toDataURL();
    } catch {
      return '';
    }
  });
}

// 등록이 끝나면 앱이 사진 임시 폴더를 지우고 기록을 남긴다 (기록에는 글 번호·사진 장수만)
function onGalleryPosted(info) {
  const root = galleryDir();
  const dirs = new Set(info.photos.map((f) => path.dirname(f)));
  for (const dir of dirs) {
    const rel = path.relative(root, dir);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) continue;
    // 사진 폴더는 한 단계뿐. fs.rmSync(recursive)는 최신 Node에서 한글 경로에 멈추는 문제가 있어 하나씩 지운다
    try {
      for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
      fs.rmdirSync(dir);
    } catch (err) {
      console.error('사진 폴더 정리 실패:', err.message);
    }
  }
  try {
    const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
    const file = path.join(loadSettings().officeDir, 'logs', 'runs.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, JSON.stringify({ at, skill: 'gallery-post', event: 'entered', num: info.num, photos: info.count, runId: `G_${info.num}`, source: 'app' }) + '\n');
  } catch (err) {
    console.error('갤러리 기록 실패:', err.message);
  }
}

function routes() {
  return {
    '/approve': async (body) => {
      const toolName = String(body.tool_name || '');
      // 아래 4개 도구는 앱 안의 각 브라우저 핸들러가 승인 방식(자동·확인·막기)을 직접 적용하며,
      // 확인 시 전용 요약·썸네일·화면 캡처 창을 띄운다. 여기서 또 묻으면 확인 창이 두 번 뜨므로 통과시킨다
      if (['mcp__office__perf_save', 'mcp__office__vehicle_save', 'mcp__office__hope_save', 'mcp__office__gallery_post'].includes(toolName)) {
        return { behavior: 'allow', updatedInput: body.input || {} };
      }
      // 일의 종류별 설정대로: 자동 허용(대화창에 기록만) / 막기 / 확인 창.
      // (settings.json의 deny 규칙과 훅은 이 경로보다 먼저 적용되므로 그대로 막힌다)
      const { key, mode } = decide(loadSettings().approvals, toolName, body.input);
      const label = (CATEGORIES.find((c) => c.key === key) || {}).label || key;
      if (mode === 'auto') {
        sendEvent({ kind: 'auto_approved', toolName, label });
        return { behavior: 'allow', updatedInput: body.input || {} };
      }
      if (mode === 'deny') {
        sendEvent({ kind: 'auto_denied', toolName, label });
        return { behavior: 'deny', message: `설정에서 '${label}'을 막아 두어 하지 않았습니다. 필요하면 사용자에게 설정 → 승인 방식에서 바꾸도록 안내하세요.` };
      }
      const detail = fullInput(body.input);
      if (detail.length > APPROVAL_MAX_CHARS) {
        return { behavior: 'deny', message: `요청 내용이 너무 길어(${detail.length}자) 사람이 확인할 수 없으므로 거절했습니다. 더 작게 나눠 주세요.` };
      }
      const allow = await askApproval({ kind: 'tool', toolName, label, summary: detail });
      return allow
        ? { behavior: 'allow', updatedInput: body.input || {} }
        : { behavior: 'deny', message: '사용자가 거절했습니다.' };
    },
    '/perf/open': perfRoute(() => perf.exclusive(() => perf.open())),
    '/perf/options': perfRoute(() => perf.exclusive(() => perf.readOptions())),
    '/perf/fill': perfRoute((b) => perf.exclusive(() => perf.fill(b))),
    '/perf/save': perfRoute(() => perf.exclusive(() => perf.save())),
    '/vehicle/open': vehicleRoute(() => vehicle.exclusive(() => vehicle.open())),
    '/vehicle/options': vehicleRoute(() => vehicle.exclusive(() => vehicle.readOptions())),
    '/vehicle/fill': vehicleRoute((b) => vehicle.exclusive(() => vehicle.fill(b))),
    '/vehicle/save': vehicleRoute(() => vehicle.exclusive(() => vehicle.save())),
    '/hope/status': hopeRoute(() => hope.exclusive(() => hope.status())),
    '/hope/wait_login': hopeRoute((b) => hope.exclusive(() => hope.waitLogin(b.waitSeconds))),
    '/hope/fill_vacation': hopeRoute((b) => hope.exclusive(() => hope.fillVacation(b))),
    '/hope/fill_trip': hopeRoute((b) => hope.exclusive(() => hope.fillTrip(b))),
    '/hope/save': hopeRoute(() => hope.exclusive(() => hope.save())),
    '/gallery/status': galleryRoute(() => gallery.exclusive(() => gallery.status())),
    '/gallery/wait_login': galleryRoute((b) => gallery.exclusive(() => gallery.waitLogin(b.waitSeconds))),
    '/gallery/fill': galleryRoute((b) => gallery.exclusive(() => gallery.fill(b))),
    '/gallery/post': galleryRoute(() => gallery.exclusive(() => gallery.post())),
  };
}

function officeMcpScript() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'mcp', 'office-mcp.cjs')
    : path.join(__dirname, '..', 'mcp', 'office-mcp.cjs');
}

// 한글 양식 도구(kordoc)가 이 PC에 있으면 codex·gemini에도 붙인다 (Claude는 사용자 설정에 이미 있음)
// cmd /c 로 감싸면 엔진이 끝나도 cmd 아래 node가 남으므로 node로 바로 띄운다
function kordocSpec() {
  const cli = path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'kordoc', 'dist', 'cli.js');
  const node = engines.findNode();
  return node && fs.existsSync(cli) ? { command: node, args: [cli, 'mcp'] } : null;
}

const geminiSettingsFile = () => path.join(app.getPath('userData'), 'gemini-settings.json');

/** codex·gemini 실행 준비: 인자와 환경 변수 */
function engineLaunch(kind, ai, env) {
  const office = { command: process.execPath, args: [officeMcpScript()] };
  // Codex·Gemini는 도구마다 승인 방식을 묻지 않으므로, 막거나 확인하기로 한 일은 도구·권한을 아예 주지 않는다
  const policy = loadSettings().approvals;
  const kordoc = policy.doc_write === 'auto' ? kordocSpec() : null;
  const readOnly = ['file_edit', 'command', 'cleanup'].some((k) => policy[k] !== 'auto');
  if (kind === 'codex') {
    // 다리 주소·열쇠는 환경 변수로만 (codex가 env_vars로 office 서버에 넘김)
    Object.assign(env, { OFFICE_BRIDGE_URL: bridge.url, OFFICE_BRIDGE_TOKEN: bridge.token, ELECTRON_RUN_AS_NODE: '1' });
    return engines.codexArgs({ resumeId: sessionId, model: ai.model, office, kordoc, readOnly });
  }
  const p = aiProvider.providerOf(ai.provider);
  const settings = engines.geminiSettings({
    office: { ...office, env: { ELECTRON_RUN_AS_NODE: '1', OFFICE_BRIDGE_URL: bridge.url, OFFICE_BRIDGE_TOKEN: bridge.token } },
    kordoc,
    auth: p.auth,
  });
  fs.writeFileSync(geminiSettingsFile(), JSON.stringify(settings, null, 2)); // 열쇠가 들어 있어 앱을 끌 때 지운다
  env.GEMINI_CLI_SYSTEM_SETTINGS_PATH = geminiSettingsFile();
  return engines.geminiArgs({ resumeId: sessionId, model: ai.model });
}

function writeMcpConfig() {
  const script = officeMcpScript();
  const config = {
    mcpServers: {
      office: {
        command: process.execPath,
        args: [script],
        env: { ELECTRON_RUN_AS_NODE: '1', OFFICE_BRIDGE_URL: bridge.url, OFFICE_BRIDGE_TOKEN: bridge.token },
      },
    },
  };
  fs.mkdirSync(path.dirname(mcpConfigFile()), { recursive: true });
  fs.writeFileSync(mcpConfigFile(), JSON.stringify(config, null, 2));
}

// ── 대화 ───────────────────────────────────────────────────────────
const SMOKE = process.argv.includes('--smoke');

// 화면(앱 창·휴대폰 웹) 모두에 보낸다
function broadcast(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
  if (web) web.broadcast(channel, payload);
}

// 지금 대화의 화면 사건. 휴대폰에서 나중에 들어와도 같은 대화를 보게 한다 (앱을 끄면 사라짐)
const transcript = [];
const TRANSCRIPT_MAX = 400;
const chatEvents = []; // 지금 대화의 저장용 사건 (휴대폰용 transcript와 달리 앞부분을 자르지 않음)
const CHAT_EVENTS_MAX = 5000;
function remember(ev) {
  if (ev.kind === 'cleared' || ev.kind === 'schedule') {
    transcript.length = 0;
    chatEvents.length = 0;
  }
  if (ev.kind === 'schedule') startRecord(`⏰ ${ev.name}`);
  if (ev.kind === 'user_message' && !currentChat) startRecord(ev.text);
  if (ev.kind === 'cleared' || ev.kind === 'session' || ev.kind === 'room') return;
  transcript.push(ev);
  if (transcript.length > TRANSCRIPT_MAX) transcript.splice(0, transcript.length - TRANSCRIPT_MAX);
  if (chatEvents.length < CHAT_EVENTS_MAX) chatEvents.push(ev);
  // 9) 글이 나올 때마다가 아니라 요청·끝·쉼에서만 저장 (암호화·파일 쓰기를 줄임)
  if (['user_message', 'done', 'idle', 'schedule'].includes(ev.kind)) scheduleSave();
}

// ── 대화 기록·비서별 대화창 ───────────────────────────────────────────
// 대화마다 비서(agent)가 정해진다. null = 전체(사례관리 비서). 화면(앱 창·휴대폰)은 모두 같은 대화를 본다.
let chatStore = null;
let currentChat = null; // 지금 대화 기록 (보관 설정일 때)
let currentAgent = null; // 지금 대화창의 비서
let saveTimer = null;

const canEncrypt = () => safeStorage.isEncryptionAvailable();
const keepHistory = () => loadSettings().chatHistory === 'keep' && canEncrypt(); // 암호화를 못 쓰면 평문으로 남기지 않고 보관하지 않는다
function store() {
  if (!chatStore) {
    chatStore = new ChatStore({
      dir: path.join(app.getPath('userData'), 'chats'),
      encrypt: (str) => safeStorage.encryptString(str), // Windows 보호(DPAPI)
      decrypt: (buf) => safeStorage.decryptString(buf),
    });
  }
  return chatStore;
}

function startRecord(firstText) {
  if (!keepHistory()) return;
  currentChat = store().create(titleFrom(firstText), { agent: currentAgent });
}

function scheduleSave() {
  if (!currentChat) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveChatNow, 800);
}

function saveChatNow() {
  clearTimeout(saveTimer);
  if (!currentChat || !keepHistory()) return;
  currentChat.events = chatEvents.slice();
  currentChat.sessionId = sessionId;
  currentChat.providerKey = sessionProvider;
  try {
    const dropped = store().save(currentChat);
    if (dropped.length) forgetSessions(dropped); // 200개를 넘어 지운 오래된 대화의 AI 기록도
  } catch (err) {
    console.error('대화 기록 저장 실패:', err.message);
  }
  broadcast('chats:changed', { agent: currentAgent });
}

/** 대화창 목록 (지금 비서의 대화만) */
function listChats(agent) {
  if (!keepHistory()) return { keep: false, reason: canEncrypt() ? 'setting' : 'no-encryption', agent: currentAgent, currentId: null, chats: [] };
  const a = agent === undefined ? currentAgent : agent || null;
  const chats = store().list().filter((c) => (c.agent || null) === a).map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
  return { keep: true, agent: a, currentId: currentChat ? currentChat.id : null, chats };
}

/** 화면을 지금 대화로 다시 그리게 한다 (대화창을 바꿨을 때) */
function showCurrent(empty, { sending = false } = {}) {
  // 대화창(비서)을 먼저 알려야 다시 그리는 답변에 그 비서 얼굴이 붙는다
  broadcast('agent:event', { kind: 'cleared' });
  broadcast('agent:event', { kind: 'room', agent: currentAgent, empty: !!empty });
  for (const ev of transcript) broadcast('agent:event', ev);
  // 이어서 바로 보낼 때(sending)는 알리지 않는다. 보내는 화면이 '끝났다'고 잘못 알아 음성 대답이 끊긴다
  if (!sending && !run && !starting) broadcast('agent:event', { kind: 'idle' });
  if (deskPet) deskPet.set({ agent: currentAgent });
  broadcast('chats:changed', { agent: currentAgent });
}

function assertIdle() {
  if (run || starting) throw new Error('진행 중인 요청이 끝난 뒤 바꿀 수 있습니다');
}

// 지금 대화를 닫는다 (보관이면 저장해 두고, 아니면 AI 쪽 기록까지 곧 지움)
function closeCurrentChat() {
  saveChatNow();
  if (!keepHistory()) {
    const old = [...usedSessions];
    setTimeout(() => forgetSessions(old), 3000);
  }
  currentChat = null;
  sessionId = null;
  sessionProvider = null;
  transcript.length = 0;
  chatEvents.length = 0;
}

/** 비서 대화창 열기: 그 비서의 가장 최근 대화를 이어서 (없으면 빈 대화창). fresh면 늘 새 대화 */
function openRoom(agent, { fresh = false, sending = false } = {}) {
  assertIdle();
  const a = agent || null;
  closeCurrentChat();
  currentAgent = a;
  if (deskPet) deskPet.set({ agent: a });
  const latest = !fresh && keepHistory() ? store().list().find((c) => (c.agent || null) === a) : null;
  const rec = latest ? store().load(latest.id) : null;
  if (rec) loadRecord(rec);
  showCurrent(!rec, { sending });
  return listChats();
}

function loadRecord(rec) {
  currentChat = rec;
  currentAgent = rec.agent || null;
  transcript.length = 0;
  chatEvents.length = 0;
  chatEvents.push(...(rec.events || []));
  transcript.push(...chatEvents.slice(-TRANSCRIPT_MAX));
  sessionId = rec.sessionId || null;
  sessionProvider = rec.providerKey || null;
  for (const id of rec.sessionIds || []) usedSessions.add(id);
}

function openChat(id) {
  assertIdle();
  const rec = store().load(String(id));
  if (!rec) throw new Error('대화를 찾을 수 없습니다');
  closeCurrentChat();
  loadRecord(rec);
  showCurrent(false);
  return listChats();
}

function deleteChat(id) {
  const isCurrent = currentChat && currentChat.id === id;
  if (isCurrent) {
    assertIdle();
    clearTimeout(saveTimer);
  }
  const ids = [...new Set([...store().remove(String(id)), ...(isCurrent ? currentChat.sessionIds : [])])];
  for (const sid of ids) usedSessions.delete(sid);
  forgetSessions(ids); // AI 쪽 대화 기록도
  if (isCurrent) {
    currentChat = null;
    sessionId = null;
    sessionProvider = null;
    transcript.length = 0;
    chatEvents.length = 0;
    showCurrent(true);
  } else broadcast('chats:changed', { agent: currentAgent });
  return listChats();
}

function deleteAllChats() {
  assertIdle();
  const ids = store().removeAll();
  clearTimeout(saveTimer);
  forgetSessions([...ids, ...usedSessions]);
  currentChat = null;
  sessionId = null;
  sessionProvider = null;
  transcript.length = 0;
  chatEvents.length = 0;
  showCurrent(true);
  return listChats();
}

// 에이전트가 환경 변수를 출력하는 등으로 API 키가 글에 섞여 나오면 가린다 (화면·휴대폰·기록 모두)
function redactKeys(ev) {
  const keys = [activeKey, ...keyCache.values()].filter((k) => k && k.length >= 8);
  if (!keys.length) return ev;
  let text = JSON.stringify(ev);
  let changed = false;
  for (const k of keys) {
    const enc = JSON.stringify(k).slice(1, -1); // JSON 안에서 보이는 모양
    if (text.includes(enc)) {
      text = text.split(enc).join('[API 키 가림]');
      changed = true;
    }
  }
  return changed ? JSON.parse(text) : ev;
}

// ── 작성한 문서 (output 폴더) ───────────────────────────────────────
const DOC_EXTS = ['.hwp', '.hwpx', '.pdf', '.docx', '.xlsx', '.pptx', '.md', '.txt'];
const DOC_MAX_BYTES = 50 * 1024 * 1024;
const outputDir = () => path.join(loadSettings().officeDir, 'output');

/** output 폴더 바로 아래의 문서 이름만 받아 전체 경로로 (하위 폴더·다른 확장자·너무 큰 파일은 null) */
function outputFile(name) {
  const n = String(name || '');
  if (!n || n !== path.basename(n) || /[\\/:*?"<>|]/.test(n) || n.startsWith('.')) return null;
  if (!DOC_EXTS.includes(path.extname(n).toLowerCase())) return null;
  const full = path.join(outputDir(), n);
  try {
    const st = fs.statSync(full);
    return st.isFile() && st.size <= DOC_MAX_BYTES ? full : null;
  } catch {
    return null;
  }
}

/** 최근 작성한 문서 목록 (새것부터 30개) */
function listDocuments() {
  let names = [];
  try {
    names = fs.readdirSync(outputDir());
  } catch {
    return [];
  }
  return names
    .map((name) => {
      const full = outputFile(name);
      const st = full && fs.statSync(full, { throwIfNoEntry: false });
      return st ? { name, size: st.size, at: st.mtime.toISOString() } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 30);
}

// output 폴더에 새 문서가 생기면 대화창에 [열기]/[내려받기] 줄을 띄운다 (양식 작성 비서가 저장했을 때)
let docWatcher = null;
let docWatchDir = '';
const docSeen = new Map(); // 이름 → 마지막으로 알린 수정 시각 (같은 파일을 여러 번 알리지 않게)
function watchDocuments() {
  const dir = outputDir();
  if (docWatcher && docWatchDir === dir) return;
  if (docWatcher) docWatcher.close();
  docWatcher = null;
  docWatchDir = dir;
  try {
    fs.mkdirSync(dir, { recursive: true });
    for (const d of listDocuments()) docSeen.set(d.name, d.at); // 이미 있던 문서는 알리지 않는다
    const timers = new Map();
    docWatcher = fs.watch(dir, (_type, name) => {
      if (!name) return;
      clearTimeout(timers.get(name));
      // 쓰기가 끝날 때까지 잠깐 기다렸다가 본다
      timers.set(name, setTimeout(() => {
        timers.delete(name);
        const full = outputFile(name);
        const st = full && fs.statSync(full, { throwIfNoEntry: false });
        if (!st) return;
        const at = st.mtime.toISOString();
        if (docSeen.get(name) === at) return;
        docSeen.set(name, at);
        sendEvent({ kind: 'document', name, size: st.size });
      }, 1500));
    });
    docWatcher.on('error', () => { docWatcher = null; });
  } catch (err) {
    console.error('작성한 문서 폴더를 지켜보지 못했습니다:', err.message);
  }
}

/** 웹앱 비서별 결과 시트 링크 { 스킬: 주소 } (시트 링크가 있는 것만) */
function sheetLinks() {
  const out = {};
  for (const [skill, w] of Object.entries(loadSettings().webapps)) if (toSheetUrl(w.sheet)) out[skill] = toSheetUrl(w.sheet);
  return out;
}

function sendEvent(raw) {
  const ev = redactKeys(raw);
  if (SMOKE) console.log('[event]', JSON.stringify(ev));
  remember(ev);
  broadcast('agent:event', ev);
  // 창이 숨어 있으면 바탕화면 캐릭터가 말풍선으로 알린다
  if (deskPet && deskPet.isVisible()) {
    if (ev.kind === 'notice') deskPet.set({ bubble: String(ev.text).slice(0, 70), sticky: true });
    else if (ev.kind === 'schedule') deskPet.set({ bubble: `⏰ ${ev.name} 하는 중` });
    else if (ev.kind === 'tool' && ev.label) deskPet.set({ bubble: ev.label });
  }
}

// ── 바탕화면 캐릭터·트레이 ─────────────────────────────────────────
let deskPet = null;
let tray = null;
let isQuitting = false;
const petEnabled = () => !SMOKE && loadSettings().deskPet !== false;

// ── 바탕화면 캐릭터 말 걸기 ──────────────────────────────────────────
// 캐릭터가 보이고, 비서가 쉬고 있고, 최근 1분 반 안에 다른 말풍선(알림)이 없을 때만 한 줄
let petTalkTimer = null;
const petRecent = [];
function petSay(force) {
  if (!deskPet || !deskPet.isVisible()) return;
  if (!force && (run || starting || pending.size || Date.now() - deskPet.lastBubbleAt < 90000)) return;
  const v = loadSettings().voice;
  const line = petTalk.pickLine({ agent: currentAgent, voice: { enabled: v.enabled, hotkey: v.hotkey }, recent: petRecent, force });
  if (!line) return;
  petRecent.push(line);
  if (petRecent.length > 8) petRecent.shift();
  deskPet.set({ bubble: line });
}
function schedulePetTalk() {
  clearTimeout(petTalkTimer);
  petTalkTimer = null;
  const t = loadSettings().petTalk;
  if (!t.enabled || SMOKE) return;
  petTalkTimer = setTimeout(() => {
    petSay(false);
    schedulePetTalk();
  }, petTalk.nextDelayMs(t.freq));
}

// ── 화면 테마 (박주임 Clay Kit 낮·밤) ───────────────────────────────
const THEME_COLORS = { light: { bg: '#ECEEF2', symbol: '#4E5968' }, night: { bg: '#1B1F27', symbol: '#B4BDCB' } };
function themeMode() {
  const t = loadSettings().theme;
  return t === 'system' ? (nativeTheme.shouldUseDarkColors ? 'night' : 'light') : t;
}
function applyWindowTheme() {
  if (talkTab) talkTab.theme();
  if (!win || win.isDestroyed()) return;
  const c = THEME_COLORS[themeMode()];
  win.setBackgroundColor(c.bg);
  try {
    win.setTitleBarOverlay({ color: c.bg, symbolColor: c.symbol, height: 34 });
  } catch {
    // 제목 줄 덮개를 못 쓰는 환경
  }
}
nativeTheme.on('updated', () => {
  if (loadSettings().theme === 'system') {
    applyWindowTheme();
    broadcast('theme:changed', themeMode());
  }
});

// ── 컴퓨터를 켤 때 자동 실행 ─────────────────────────────────────────
const AUTOSTART_ARG = '--autostart';
const startedByLogin = process.argv.includes(AUTOSTART_ARG);

function autoStartEnabled() {
  if (!app.isPackaged) return false;
  return app.getLoginItemSettings({ path: process.execPath, args: [AUTOSTART_ARG] }).openAtLogin;
}

/** 켜기·끄기 (설치판만. 개발 중에는 안내만) */
function setAutoStart(on) {
  if (!app.isPackaged) return '자동 실행은 설치판에서만 켤 수 있습니다.';
  app.setLoginItemSettings({ openAtLogin: !!on, path: process.execPath, args: [AUTOSTART_ARG] });
  return autoStartEnabled() === !!on ? '' : 'Windows 시작 프로그램에 등록하지 못했습니다.';
}

// ── 잠금 ──────────────────────────────────────────────────────────
let locked = false; // 시작할 때 정한다 (whenReady)
const lockAttempts = new appLock.Attempts();
const lockEnabled = () => loadSettings().lock.enabled;

/** 잠근다 (창을 숨기거나 최소화할 때). 화면에는 잠금 화면을 띄우게 알린다 */
function lockNow() {
  if (!lockEnabled() || locked) return;
  locked = true;
  if (talkTab) talkTab.hide();
  if (win && !win.isDestroyed()) win.webContents.send('lock:locked');
}

function openMain() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  // 비서톡을 보다가 잠갔으면 숨은 비서톡 입력칸 대신 비밀번호 칸이 글자를 받게 한다
  if (!talkTab || !talkTab.active) win.webContents.focus();
  if (deskPet) deskPet.hide();
}

function quitApp() {
  isQuitting = true;
  app.quit();
}

// ── 음성 모드 도우미 ────────────────────────────────────────────────
// ElevenLabs 키: 자격 증명 관리자에서 한 번 읽어 기억 (말할 때마다 PowerShell을 띄우지 않게, 저장·지우면 비움)
let voiceKeyCache = null;
async function voiceKey() {
  if (voiceKeyCache !== null) return voiceKeyCache;
  const c = await credentials.readCredential(voiceMod.CREDENTIAL).catch(() => undefined);
  if (c === undefined) return ''; // 읽기에 실패한 것은 '키 없음'으로 기억하지 않는다 (부팅 직후 느릴 때)
  voiceKeyCache = (c && c.password) || '';
  return voiceKeyCache;
}
async function requireVoiceKey() {
  const k = await voiceKey();
  if (!k) throw new Error('설정 → 음성에서 ElevenLabs API 키를 먼저 저장해 주세요.');
  return k;
}

// PC 창과 휴대폰 웹이 함께 쓰는 음성 처리 (지금 대화창이 허용될 때만 ElevenLabs로 보낸다)
async function voiceStatusNow() {
  const v = loadSettings().voice;
  const key = await voiceKey().catch(() => '');
  return { enabled: v.enabled, hasKey: !!key, speak: v.speak, autoListen: v.autoListen, hotkey: v.hotkey, allowed: voiceMod.voiceAllowed(v, currentAgent) };
}
async function voiceTranscribeNow(bytes, mime) {
  const allowed = voiceMod.voiceAllowed(loadSettings().voice, currentAgent);
  if (!allowed.ok) throw new Error(allowed.reason);
  return voiceMod.transcribe(await requireVoiceKey(), bytes, mime);
}
async function voiceSpeakNow(text) {
  const v = loadSettings().voice;
  if (!voiceMod.voiceAllowed(v, currentAgent).ok || !v.speak) return null; // 읽지 않는 대화창이면 조용히 넘어간다
  const say = voiceMod.speakableText(text);
  return say ? voiceMod.synthesize(await requireVoiceKey(), say, v) : null;
}

// 전역 단축키: 다른 창을 보고 있어도 누르면 비서실이 열리고 바로 듣기 시작 (잠겨 있으면 열기만)
let voiceHotkey = '';
function applyVoiceHotkey() {
  if (voiceHotkey) {
    try { globalShortcut.unregister(voiceHotkey); } catch { /* 이미 풀림 */ }
    voiceHotkey = '';
  }
  const v = loadSettings().voice;
  if (!v.enabled || SMOKE) return '';
  try {
    const ok = globalShortcut.register(v.hotkey, () => {
      openMain();
      if (!locked && win && !win.isDestroyed()) win.webContents.send('voice:hotkey');
    });
    if (!ok) return `음성 단축키 ${v.hotkey}를 다른 프로그램이 쓰고 있어 등록하지 못했습니다. 설정 → 음성에서 바꿔 주세요.`;
    voiceHotkey = v.hotkey;
    return '';
  } catch {
    return `음성 단축키 '${v.hotkey}' 모양이 올바르지 않습니다 (예: Ctrl+Alt+Space).`;
  }
}

// 마이크: 음성 모드가 켜져 있을 때 비서실 창의 '소리만' 허용. 다른 권한은 예전(Electron 기본값)과 같게 둔다
function allowMicOnlyForApp() {
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback, details) => {
    if (permission === 'media') {
      const types = (details && details.mediaTypes) || [];
      callback(!!win && !win.isDestroyed() && wc === win.webContents && types.length > 0 && types.every((t) => t === 'audio') && loadSettings().voice.enabled);
      return;
    }
    callback(true);
  });
}

// 트레이 → 업데이트 확인: 결과를 Windows 알림으로 (받아 둔 게 있으면 알림을 눌러 바로 설치)
async function trayCheckUpdate() {
  const s = await checkUpdateNow();
  if (!Notification.isSupported()) return;
  const text = {
    none: `지금 최신 버전(${s.current})입니다.`,
    downloading: `새 버전 ${s.version}을 받는 중입니다. 다 받으면 알려 드립니다.`,
    ready: `새 버전 ${s.version}을 받아 두었습니다. 이 알림을 누르면 지금 설치하고 다시 켭니다.`,
    error: '업데이트를 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.',
    dev: '개발 실행에서는 업데이트를 확인하지 않습니다.',
  }[s.status] || '업데이트를 확인하는 중입니다.';
  const n = new Notification({ title: appName(), body: text });
  if (s.status === 'ready') n.on('click', () => { try { installNow(); } catch (err) { console.error(err.message); } });
  n.show();
}

function setupTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'icon.png')).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.setToolTip(appName());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '비서실 열기', click: openMain },
    { label: '바탕화면 캐릭터 보이기', click: () => deskPet && deskPet.show() },
    { label: '업데이트 확인', click: trayCheckUpdate },
    { type: 'separator' },
    { label: '종료', click: quitApp },
  ]));
  tray.on('click', openMain);
}

let starting = false; // 키를 읽는 동안 두 번 시작하지 않게
let abortStart = false; // 키를 읽는 동안 '멈춤'·'새 대화'를 누르면 시작하지 않는다
const keyCache = new Map(); // 연결 방식별 API 키 (메시지마다 PowerShell을 띄우지 않게, 키를 바꾸면 비움)
let activeKey = ''; // 지금 실행에 쓰는 키 (화면에 보내는 글에서 가리기용)
let sessionProvider = null; // 대화를 이어 쓸 때 연결 방식이 바뀌었으면 새 대화로

async function startChat(text, opts = {}) {
  const prompt = String(text || '').trim();
  if (!prompt) throw new Error('요청 내용이 비어 있습니다');
  if (prompt.length > MAX_PROMPT) throw new Error(`요청은 ${MAX_PROMPT}자 이내로 적어 주세요`);
  if (run || starting) throw new Error('이전 요청이 아직 진행 중입니다');
  starting = true;
  abortStart = false;
  try {
    return await startChatNow(prompt, opts); // 시작했으면 true, 도중에 멈췄으면 false
  } finally {
    starting = false;
    if (!run) setTimeout(runNextScheduled, 500); // 시작하지 못했어도 기다리던 예약은 이어서
  }
}

async function apiKeyFor(provider) {
  if (keyCache.has(provider)) return keyCache.get(provider);
  const cred = await credentials.readCredential(aiProvider.credentialName(provider)).catch(() => null);
  const key = cred ? cred.password : '';
  if (key) keyCache.set(provider, key);
  return key;
}

// Claude Code는 오래된 대화 기록(기본 30일)을 스스로 지운다. 보관한 대화를 이어 쓸 때 기록이 없으면 새로 시작한다
const SESSION_LOST = /No conversation found/i;

async function startChatNow(prompt, opts) {
  const original = prompt;
  const settings = loadSettings();
  const status = officeStatus(settings.officeDir);
  if (!status.ok) throw new Error(`비서실 폴더를 찾을 수 없습니다: ${settings.officeDir}`);
  const ai = settings.ai;
  const kind = aiProvider.providerOf(ai.provider).kind;
  if (!status.claude && kind !== 'codex' && kind !== 'gemini') throw new Error('Claude Code(claude.exe)를 찾을 수 없습니다. 설정에서 경로를 지정해 주세요');
  const needsKey = aiProvider.publicProviders().find((p) => p.id === ai.provider).needsKey;
  const key = needsKey ? await apiKeyFor(ai.provider) : '';
  const env = aiProvider.buildEnv(process.env, ai, key); // 키가 없으면 여기서 안내 오류
  if (abortStart) return false; // 키를 읽는 사이에 멈춤·새 대화
  activeKey = key;
  const providerKey = `${ai.provider}:${ai.model}:${ai.baseUrl}`;
  if (sessionProvider !== providerKey) {
    if (sessionId) sendEvent({ kind: 'notice', text: 'AI 연결이 바뀌어, 지금 AI는 이 대화의 앞 내용을 기억하지 못합니다. 필요한 내용은 다시 적어 주세요.' });
    sessionId = null;
  }
  sessionProvider = providerKey;
  const hints = [];
  if (opts.skillHint && !sessionId) hints.push(opts.skillHint); // 새 세션에만 (화면에는 안 보임)
  const policyHint = approvalGuidance(settings.approvals); // 현재 승인 방식(모든 권한 자동 허용 / 항목별 확인)을 매 요청에 반영
  if (policyHint) hints.push(policyHint);
  if (hints.length) prompt = `${hints.join('\n')}\n${prompt}`;
  const chosen = opts.model !== undefined && opts.model !== '' ? opts.model : settings.model;
  const model = aiProvider.modelArg(ai, chosen);
  if (kind === 'codex' || kind === 'gemini') {
    if (!engines.findEngine(kind)) throw new Error(kind === 'codex' ? 'Codex CLI가 없습니다. npm install -g @openai/codex 후 codex login 해 주세요.' : 'Gemini CLI가 없습니다. npm install -g @google/gemini-cli 후 로그인해 주세요.');
    // 새 대화의 첫 요청에는 비서실 지침(CLAUDE.md·SKILL.md 위치)을 붙인다
    const fullPrompt = sessionId ? prompt : `${engines.preamble(listSkills(settings.officeDir))}\n${prompt}`;
    const args = engineLaunch(kind, { ...ai, model }, env);
    run = new engines.EngineRun({ engine: kind, cwd: settings.officeDir, args, env, prompt: fullPrompt }).start();
  } else {
    run = new AgentRun({ claudePath: status.claude, cwd: settings.officeDir, mcpConfigPath: mcpConfigFile(), sessionId, prompt, model, anyModel: kind !== 'subscription', env }).start();
  }
  const thisRun = run;
  const resumed = !!sessionId;
  run.on('event', (ev) => {
    if (thisRun.detached) { // 새 대화로 넘어간 뒤 멈추는 중인 실행
      if (ev.sessionId && !usedSessions.has(ev.sessionId)) thisRun.lateSession = ev.sessionId;
      return;
    }
    if (ev.kind === 'done' && !ev.ok && resumed && SESSION_LOST.test(ev.text)) {
      thisRun.again = true; // 닫힌 뒤 새 대화 기록으로 다시 보낸다
      return;
    }
    if ((ev.kind === 'session' || ev.kind === 'done') && ev.sessionId) {
      sessionId = ev.sessionId;
      usedSessions.add(ev.sessionId);
      if (currentChat && !currentChat.sessionIds.includes(ev.sessionId)) currentChat.sessionIds.push(ev.sessionId);
    }
    sendEvent(ev);
  });
  if (deskPet) deskPet.set({ busy: true, bubble: '생각하는 중' });
  run.on('close', () => {
    run = null;
    try {
      fs.rmSync(geminiSettingsFile(), { force: true }); // 다리 열쇠가 든 파일은 실행이 끝나면 바로
    } catch {
      // 무시
    }
    if (thisRun.again && !thisRun.detached) {
      sessionId = null;
      sendEvent({ kind: 'notice', text: '오래된 대화라 AI가 앞 내용을 기억하지 못합니다. 이번 요청만 새로 전달했습니다. 필요한 내용은 다시 적어 주세요.' });
      startChat(original, opts).then((ok) => { if (!ok) sendEvent({ kind: 'idle' }); }, (err) => {
        sendEvent({ kind: 'done', ok: false, text: err.message });
        sendEvent({ kind: 'idle' });
      });
      return;
    }
    if (thisRun.lateSession) forgetSessions([thisRun.lateSession]); // 어느 대화에도 없는 기록이라 남기지 않는다
    if (thisRun.detached) broadcast('agent:event', { kind: 'idle' }); // 화면 잠금만 풀고 새 대화에는 남기지 않음
    else sendEvent({ kind: 'idle' });
    if (deskPet) deskPet.set(deskPet.isVisible() ? { busy: false, bubble: '끝났어요! 눌러서 확인하세요', sticky: true } : { busy: false });
    setTimeout(runNextScheduled, 500); // 기다리던 예약이 있으면 이어서
  });
  return true;
}

// ── 예약 실행 ──────────────────────────────────────────────────────
const scheduledQueue = [];

function launchInfo() {
  // 작업 스케줄러가 이 앱을 다시 켜는 방법 (설치판은 exe만, 개발 중에는 electron + 앱 폴더)
  return app.isPackaged ? { exe: process.execPath, args: [] } : { exe: process.execPath, args: [app.getAppPath()] };
}

// '--scheduled=<id>' 한 덩어리로 받는다. 이미 켜진 앱에 넘어오는 인자는 Chromium이 순서를 바꿀 수 있어
// '--scheduled <id>'처럼 둘로 나뉘면 짝이 깨진다(예전 형식도 첫 실행에서는 읽어 준다).
function scheduledIdFrom(argv) {
  let id = '';
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i]);
    if (a.startsWith('--scheduled=')) id = a.slice('--scheduled='.length);
    else if (a === '--scheduled') id = String(argv[i + 1] || '');
  }
  return /^[a-z0-9]{8}$/.test(id) ? id : null;
}

function queueScheduled(id) {
  if (!scheduledQueue.includes(id)) scheduledQueue.push(id);
  if (!run) runNextScheduled();
}

async function runNextScheduled() {
  if (run || starting || !scheduledQueue.length) return;
  const id = scheduledQueue.shift();
  const s = loadSettings().schedules.find((x) => x.id === id && x.enabled !== false);
  if (!s) return runNextScheduled();
  // 예약은 항상 전체 대화창의 새 대화로 (보던 대화는 저장해 둠)
  closeCurrentChat();
  currentAgent = null;
  broadcast('agent:event', { kind: 'room', agent: null, empty: false });
  sendEvent({ kind: 'schedule', name: s.name, when: describeSchedule(s) });
  try {
    if (!(await startChat(s.prompt, { model: s.model }))) throw new Error('시작 전에 멈췄습니다');
  } catch (err) {
    finishScheduled(s, false);
    sendEvent({ kind: 'done', ok: false, text: `예약 '${s.name}'을 실행하지 못했습니다: ${err.message}` });
    return runNextScheduled();
  }
  run.on('event', (ev) => {
    if (ev.kind === 'done') finishScheduled(s, ev.ok);
  });
}

function finishScheduled(s, ok) {
  try {
    const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19) + '+09:00';
    const file = path.join(loadSettings().officeDir, 'logs', 'runs.jsonl');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // 기록에는 예약 ID와 결과만 (요청 문장·답변 내용은 남기지 않음)
    fs.appendFileSync(file, JSON.stringify({ at, skill: 'schedule', event: ok ? 'done' : 'failed', runId: `S_${s.id}_${at.slice(0, 10)}`, source: 'app' }) + '\n');
  } catch {
    // 기록 실패는 무시
  }
  if (Notification.isSupported()) {
    new Notification({ title: appName(), body: ok ? `예약 '${s.name}'을 마쳤습니다. 앱에서 결과를 확인하세요.` : `예약 '${s.name}'이 끝나지 못했습니다. 앱을 확인하세요.` }).show();
  }
}

function stopChat() {
  if (starting) abortStart = true;
  for (const b of [hope, gallery]) if (b) b.cancelWait(); // 로그인 기다리기도 끝낸다
  if (run) run.stop();
  for (const resolve of [...pending.values()]) resolve(false);
  pending.clear();
  pendingInfo.clear();
  broadcast('approval:cancel-all');
}

function forgetSessions(ids) {
  const list = ids || [...usedSessions];
  for (const id of list) usedSessions.delete(id);
  for (const id of list) {
    try {
      deleteSessionFile(id);
    } catch (err) {
      console.error('대화 기록 정리 실패:', err.message); // 하나 실패해도 종료 정리는 계속
    }
  }
  try {
    engines.deleteEngineSessions(app.getPath('home'), list); // Codex·Gemini 대화 기록
  } catch (err) {
    console.error('대화 기록 정리 실패:', err.message);
  }
}

// ChatGPT·Google 로그인 연결 시험: 빈 폴더에서 짧은 질문 하나 (실제 실행과 같은 인자 함수, 비서실 도구 없이)
let testRun = null;
function testEngineLogin(kind, ai) {
  return new Promise((resolve) => {
    if (testRun) return resolve({ ok: false, text: '연결 시험이 이미 진행 중입니다. 잠시 기다려 주세요.' });
    if (!engines.findEngine(kind)) return resolve({ ok: false, text: kind === 'codex' ? 'Codex CLI가 없습니다 (npm install -g @openai/codex 후 codex login).' : 'Gemini CLI가 없습니다 (npm install -g @google/gemini-cli 후 로그인).' });
    const dir = path.join(app.getPath('temp'), 'case-office-engine-test');
    fs.mkdirSync(dir, { recursive: true });
    const env = aiProvider.buildEnv(process.env, ai, '');
    let args;
    if (kind === 'codex') {
      args = engines.codexArgs({ model: ai.model, noMcp: true, readOnly: true });
    } else {
      fs.writeFileSync(geminiSettingsFile(), JSON.stringify(engines.geminiSettings({ auth: 'login' }), null, 2));
      env.GEMINI_CLI_SYSTEM_SETTINGS_PATH = geminiSettingsFile();
      args = engines.geminiArgs({ model: ai.model, noMcp: true });
    }
    const r = new engines.EngineRun({ engine: kind, cwd: dir, args, env, prompt: '연결 시험입니다. 도구를 쓰지 말고 "확인"이라고만 답해 주세요.' });
    testRun = r;
    let text = '';
    let result = null;
    let sessionIdSeen = null;
    const timer = setTimeout(() => r.stop('2분 안에 답이 없어 멈췄습니다 (로그인 창이 떠 있는지 확인해 주세요).'), 120000);
    r.on('event', (ev) => {
      if (ev.kind === 'text') text = ev.text;
      if (ev.kind === 'session') sessionIdSeen = ev.sessionId;
      if (ev.kind === 'done') result = ev;
    });
    r.on('close', () => {
      clearTimeout(timer);
      testRun = null;
      if (kind === 'gemini' && !run) fs.rmSync(geminiSettingsFile(), { force: true });
      if (sessionIdSeen) forgetSessions([sessionIdSeen]); // 시험 대화 기록도 남기지 않는다
      if (result && result.ok) resolve({ ok: true, text: `연결됐습니다. 답: ${text.slice(0, 40)}` });
      else resolve({ ok: false, text: `연결 실패: ${String((result && result.text) || '응답 없음').slice(0, 300)}` });
    });
    r.start();
  });
}

// ── 화면 공용 동작 (앱 창·휴대폰 웹이 같은 함수를 쓴다) ──────────────
async function chatSend(text, images) {
  let prompt = String(text || '').trim();
  const count = Array.isArray(images) ? images.length : 0;
  const skills = listSkills(loadSettings().officeDir);
  // 문서·업데이트 알림만 떠 있는 대화는 아직 새 대화로 본다
  if (!currentAgent && !run && !starting && !sessionId && !chatEvents.some((ev) => ev.kind === 'user_message')) {
    const target = routeSkill(prompt, count > 0, skills);
    if (target) {
      openRoom(target, { fresh: true, sending: true }); // 그 비서 대화창의 새 대화로 (예전 대화에 섞이지 않게)
      broadcast('agent:event', { kind: 'routed', agent: target });
    }
  }
  // 비서 대화창의 새 대화 첫 요청에는 그 업무 절차를 따르라고 알려 준다 (화면에는 보이지 않음)
  const skill = currentAgent && skills.find((x) => x.name === currentAgent);
  const skillHint = skill ? `[업무: ${skill.label} — .claude/skills/${skill.name}/SKILL.md 절차대로]` : '';
  let savedDir = null;
  if (count) {
    if (run || starting) throw new Error('이전 요청이 아직 진행 중입니다');
    const { dir, files } = savePhotos(loadSettings().officeDir, images, { encode: makeEncoder(nativeImage) });
    savedDir = dir;
    prompt = `${prompt}\n\n${attachmentLine(files)}`.trim();
  }
  let started;
  try {
    started = await startChat(prompt, { skillHint });
  } catch (err) {
    if (savedDir) removePhotoDir(savedDir); // 시작하지 못했으면 방금 저장한 사진도 남기지 않는다
    throw err;
  }
  if (!started) {
    if (savedDir) removePhotoDir(savedDir);
    broadcast('agent:event', { kind: 'idle' }); // 시작 전에 멈췄으니 입력창을 다시 연다
    return;
  }
  // 보낸 글은 모든 화면에 보인다 (사진 경로 대신 장수만)
  const shown = String(text || '').trim();
  sendEvent({ kind: 'user_message', text: count ? `${shown}${shown ? '\n' : ''}📎 사진 ${count}장` : shown });
}

// inbox/갤러리/<폴더> 하나 지우기 (그 안의 파일만, 한 단계)
function removePhotoDir(dir) {
  const rel = path.relative(galleryDir(), dir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes(path.sep)) return;
  try {
    for (const name of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, name));
    fs.rmdirSync(dir);
  } catch (err) {
    console.error('사진 폴더 정리 실패:', err.message);
  }
}

function chatNew() {
  if (run) run.detached = true;
  stopChat();
  closeCurrentChat();
  showCurrent(true); // 같은 비서 대화창에서 빈 대화로
}

function answerApproval(id, allow) {
  const done = pending.get(id);
  if (done) done(allow === true);
}

// ── 휴대폰 웹 화면 ───────────────────────────────────────────────────
function webHistory() {
  return { events: transcript, approvals: [...pendingInfo.values()], busy: !!run || starting, agent: currentAgent };
}

// 웹에서 부를 수 있는 동작은 이것뿐이다 (설정·폴더·파일 경로를 바꾸는 일은 PC에서만)
async function webCall(method, args) {
  const a = args && typeof args === 'object' ? args : {};
  switch (method) {
    case 'status': {
      const st = officeStatus(loadSettings().officeDir);
      return { ok: st.ok, claude: !!st.claude, version: app.getVersion(), web: true };
    }
    case 'listSkills':
      return listSkills(loadSettings().officeDir);
    case 'getSettings': {
      const s = loadSettings();
      return { model: s.model, names: s.names, glasses: s.glasses, ai: { provider: s.ai.provider, model: s.ai.model }, perfSheetUrl: (s.webapps['performance-entry'] || {}).sheet || '', sheetLinks: sheetLinks(), themeMode: themeMode(), web: true };
    }
    case 'setModel':
      if (!MODELS.includes(a.model)) throw new Error('모델은 기본·opus·sonnet·haiku 중에서 고를 수 있습니다');
      saveSettings({ model: a.model });
      return true;
    case 'send': {
      const images = (Array.isArray(a.images) ? a.images : []).slice(0, 10).map((i) => ({
        name: String(i.name || ''), type: String(i.type || ''), data: Buffer.from(String(i.base64 || ''), 'base64'),
      }));
      await chatSend(a.text, images);
      return true;
    }
    case 'newChat':
      chatNew();
      return true;
    case 'listChats':
      return listChats();
    case 'openRoom':
      return openRoom(a.agent ? String(a.agent) : null);
    case 'openChat':
      return openChat(String(a.id || ''));
    case 'deleteChat':
      return deleteChat(String(a.id || ''));
    case 'deleteAllChats':
      return deleteAllChats();
    case 'stop':
      stopChat();
      return true;
    case 'respondApproval':
      answerApproval(String(a.id || ''), a.allow === true);
      return true;
    case 'listDocs':
      return listDocuments();
    case 'talk': // 비서톡: 휴대폰에서 할 수 있는 일은 talk/host.mjs의 허용 목록이 정한다
      return talkTab.request(String(a.action || ''), a.params, { web: true });
    case 'voiceStatus': {
      // 휴대폰 마이크는 https에서만 되므로, http로 열렸으면 꺼진 것으로 알린다
      const st = await voiceStatusNow();
      return web && web.secure ? st : { ...st, enabled: false, reason: 'https가 아니라 휴대폰에서는 음성을 쓸 수 없습니다' };
    }
    case 'voiceTranscribe': {
      if (!web || !web.secure) throw new Error('https가 아니라 휴대폰에서는 음성을 쓸 수 없습니다');
      const b64 = String(a.base64 || '');
      if (!/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 14 * 1024 * 1024) throw new Error('녹음 파일이 올바르지 않거나 너무 깁니다');
      return voiceTranscribeNow(Buffer.from(b64, 'base64'), String(a.mime || ''));
    }
    case 'voiceSpeak': {
      if (!web || !web.secure) return null;
      const audio = await voiceSpeakNow(String(a.text || ''));
      return audio ? Buffer.from(audio).toString('base64') : null;
    }
    default:
      throw new Error('웹 화면에서는 할 수 없는 일입니다 (PC 앱에서 해 주세요)');
  }
}

// 여는 데 오래 걸릴 수 있어 켜기는 한 번에 하나씩. 끄기와 포트 바꾸기는 여는 중인 것을 바로 취소한다
let remoteLine = Promise.resolve();
async function applyRemote() {
  if (SMOKE) return { ok: false, text: '' };
  const r = loadSettings().remote;
  if (!r.enabled) {
    if (web) await web.stop();
    return { ok: true, text: '휴대폰 웹 화면이 꺼져 있습니다.' };
  }
  if (web && web.opening && web.opening !== r.port) await web.stop();
  const next = remoteLine.then(openRemote);
  remoteLine = next.catch(() => {});
  return next;
}

async function openRemote() {
  const r = loadSettings().remote;
  if (!r.enabled) return { ok: true, text: '휴대폰 웹 화면이 꺼져 있습니다.' };
  if (!web) {
    web = new WebRemote({
      rendererDir: path.join(__dirname, '..', 'renderer'),
      getDevices: () => loadSettings().remote.devices,
      saveDevices: (devices) => saveRemoteDevices(devices),
      history: webHistory,
      call: webCall,
      talkFile: talkWebFile,
      readDocument: (name) => {
        const full = outputFile(name);
        return full ? { name: path.basename(full), data: fs.readFileSync(full) } : null;
      },
    });
  }
  if (web.running() && web.port === r.port) return { ok: true, text: '휴대폰 웹 화면이 열려 있습니다.', urls: web.urls() };
  try {
    const res = await web.start(r.port);
    return res.cancelled ? { ...res, ok: true } : res; // 그사이 바꾼 설정대로 다음 차례가 연다
  } catch (err) {
    return { ok: false, text: err.message };
  }
}

// 잠금 값만 바꿔 저장 (다른 설정은 그대로)
function saveRawLock(lock) {
  const saved = readSettings(settingsFile()).data;
  writeSettings(settingsFile(), { ...saved, lock: appLock.normalizeLock(lock) });
}

// 기기 목록만 바꿔 저장 (다른 설정은 그대로)
function saveRemoteDevices(devices) {
  const saved = readSettings(settingsFile()).data;
  const remote = normalizeRemote({ ...(saved.remote || {}), devices });
  writeSettings(settingsFile(), { ...saved, remote });
}

function remoteStatus() {
  const r = loadSettings().remote;
  return {
    enabled: r.enabled,
    port: r.port,
    running: !!(web && web.running()),
    urls: web && web.running() ? web.urls() : [],
    secure: !!(web && web.running() && web.secure), // https로 열렸는지 (휴대폰 음성 가능)
    tlsError: web && web.running() ? web.tlsError : '',
    devices: r.devices.map(({ id, name, created, lastSeen, node }) => ({ id, name, created, lastSeen, auto: !!node })), // auto: 쿠키가 없어도 알아보는 휴대폰
  };
}

// ── 창 ─────────────────────────────────────────────────────────────
function createWindow({ hidden = false } = {}) {
  win = new BrowserWindow({
    show: !hidden,
    width: 1180,
    height: 780,
    minWidth: 760,
    minHeight: 520,
    title: appName(),
    backgroundColor: THEME_COLORS[themeMode()].bg,
    // 어두운 화면에 맞춰 기본 흰 제목 표시줄 대신 창 버튼만 겹쳐 그린다 (끌기 영역은 화면의 .titlebar)
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: THEME_COLORS[themeMode()].bg, symbolColor: THEME_COLORS[themeMode()].symbol, height: 34 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  for (const name of ['resize', 'maximize', 'unmaximize', 'restore', 'show']) win.on(name, () => talkTab && talkTab.layout());
  watchTabKeys(win.webContents);
  // 닫거나 최소화하면 창을 숨기고 바탕화면 캐릭터로 (진짜 종료는 트레이·캐릭터 메뉴의 '종료')
  win.on('close', (e) => {
    if (isQuitting || !petEnabled()) return;
    e.preventDefault();
    win.hide();
    lockNow(); // 바탕화면 캐릭터로 들어가면 잠근다
    deskPet.show();
  });
  win.on('closed', () => {
    win = null;
    if (!isQuitting) quitApp();
  });
  win.on('minimize', () => {
    lockNow(); // 최소화해도 잠근다
    if (!petEnabled()) return;
    win.hide();
    deskPet.show();
  });
}

// Ctrl+1 비서실, Ctrl+2 비서톡
function watchTabKeys(contents) {
  contents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown' || !input.control || input.alt || input.shift || input.meta || locked || !['1', '2'].includes(input.key)) return;
    e.preventDefault();
    if (input.key === '1') talkTab.hide();
    else talkTab.show().catch(() => {});
  });
}

/** 개인정보 모양 검사 규칙은 앱에 든 것만 쓴다 (비서실 폴더의 파일은 바뀔 수 있다) */
async function loadPiiRules() {
  const root = app.isPackaged ? path.join(process.resourcesPath, 'office') : path.join(__dirname, '..', '..');
  return (await import(pathToFileURL(path.join(root, 'scripts', 'pii-check.mjs')).href)).findPii;
}

function registerIpc() {
  const rawHandle = ipcMain.handle.bind(ipcMain);
  const OPEN_WHEN_LOCKED = new Set(['lock:status', 'lock:unlock']);
  ipcMain.handle = (channel, fn) => rawHandle(channel, (e, ...args) => {
    if (locked && !OPEN_WHEN_LOCKED.has(channel)) throw new Error('잠겨 있습니다. 비밀번호를 넣어 주세요.');
    return fn(e, ...args);
  });
  ipcMain.handle('lock:status', () => {
    const s = loadSettings();
    return { enabled: s.lock.enabled, hasPassword: !!s.lock.hash, locked, appName: appName(), themeMode: themeMode(), glasses: s.glasses };
  });
  ipcMain.handle('lock:unlock', (_e, password) => {
    if (!locked) return { ok: true };
    const wait = lockAttempts.waitMs();
    if (wait) return { ok: false, text: `여러 번 틀려 ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.` };
    if (appLock.verifyPassword(password, loadSettings().lock)) {
      locked = false;
      lockAttempts.reset();
      return { ok: true };
    }
    lockAttempts.fail();
    return { ok: false, text: '비밀번호가 맞지 않습니다.' };
  });
  // 비밀번호 정하기·바꾸기 (잠금이 풀린 상태에서만: 위 거절 규칙)
  ipcMain.handle('lock:set', (_e, password) => {
    const err = appLock.checkNewPassword(password);
    if (err) throw new Error(err);
    const cur = loadSettings().lock;
    const { salt, hash } = appLock.hashPassword(password);
    saveRawLock({ enabled: cur.enabled, salt, hash });
    return { ok: true };
  });
  ipcMain.handle('lock:clear', () => {
    saveRawLock({ enabled: false, salt: '', hash: '' });
    return { ok: true };
  });
  ipcMain.handle('tab:show', (e, name) => {
    if (!win || e.sender !== win.webContents) throw new Error('허용되지 않은 창입니다');
    return name === 'talk' ? talkTab.show() : talkTab.hide();
  });
  ipcMain.handle('talk:request', (e, action, params) => (talkTab.fromView(e) ? talkTab.request(action, params) : { error: '허용되지 않은 창이에요.' }));
  ipcMain.on('agent:changed', (e, name) => {
    if (deskPet && win && e.sender === win.webContents) deskPet.set({ agent: typeof name === 'string' && /^[a-z0-9-]{1,40}$/.test(name) ? name : null });
  });
  ipcMain.handle('app:status', () => ({ ...officeStatus(loadSettings().officeDir), perfAllowed: perfAllowed(), version: app.getVersion() }));
  ipcMain.handle('update:install', () => installNow());
  ipcMain.handle('update:check', () => checkUpdateNow());
  ipcMain.handle('update:state', () => (updater ? { ...updateState, current: app.getVersion() } : { status: 'dev', current: app.getVersion() }));
  // ── 음성 모드 (ElevenLabs). 키는 main에서만 쓰고, 지금 대화창이 허용될 때만 보낸다 ──
  ipcMain.handle('voice:status', () => voiceStatusNow());
  ipcMain.handle('voice:transcribe', (_e, bytes, mime) => voiceTranscribeNow(bytes, mime));
  ipcMain.handle('voice:speak', (_e, text) => voiceSpeakNow(text));
  ipcMain.handle('voice:test', async (_e, draft) => {
    const v = voiceMod.normalizeVoice({ ...loadSettings().voice, ...(draft && typeof draft === 'object' ? draft : {}) });
    return voiceMod.synthesize(await requireVoiceKey(), '안녕하세요. 사례관리 비서실입니다. 무엇을 도와드릴까요?', v);
  });
  ipcMain.handle('voice:voices', async () => voiceMod.listVoices(await requireVoiceKey()));
  ipcMain.handle('voice:key-status', async () => ({ saved: !!(await voiceKey().catch(() => '')) }));
  ipcMain.handle('voice:key-save', async (_e, key) => {
    const k = String(key || '').trim();
    if (!/^[A-Za-z0-9_-]{20,120}$/.test(k)) throw new Error('ElevenLabs API 키 모양이 아닙니다 (sk_로 시작하는 긴 글자).');
    await credentials.saveCredential(voiceMod.CREDENTIAL, 'api-key', k);
    voiceKeyCache = null;
    return true;
  });
  ipcMain.handle('voice:key-remove', async () => {
    await credentials.removeCredential(voiceMod.CREDENTIAL);
    voiceKeyCache = null;
    return true;
  });
  ipcMain.handle('skills:list', () => listSkills(loadSettings().officeDir));
  ipcMain.handle('chat:send', async (_e, text, images) => {
    await chatSend(text, images);
    return true;
  });
  ipcMain.handle('chat:new', () => {
    chatNew();
    return true;
  });
  ipcMain.handle('chats:list', () => listChats());
  ipcMain.handle('chats:room', (_e, agent) => openRoom(agent ? String(agent) : null));
  ipcMain.handle('chats:open', (_e, id) => openChat(String(id)));
  ipcMain.handle('chats:delete', (_e, id) => deleteChat(String(id)));
  ipcMain.handle('chats:delete-all', () => deleteAllChats());
  ipcMain.handle('chat:stop', () => {
    stopChat();
    return true;
  });
  ipcMain.handle('approval:respond', (_e, msg) => {
    if (msg) answerApproval(msg.id, msg.allow);
    return true;
  });
  ipcMain.handle('remote:status', () => remoteStatus());
  ipcMain.handle('remote:new-code', async () => {
    const res = await applyRemote();
    if (!web || !web.running()) throw new Error(res.text || '휴대폰 웹 화면을 먼저 켜 주세요');
    return web.newCode();
  });
  ipcMain.handle('remote:remove-device', (_e, id) => {
    saveRemoteDevices(loadSettings().remote.devices.filter((d) => d.id !== String(id)));
    if (web) web.dropDevice(String(id));
    return remoteStatus();
  });
  ipcMain.handle('remote:remove-all', async () => {
    saveRemoteDevices([]);
    if (web) await web.stop(); // 열려 있던 연결도 끊는다
    await applyRemote();
    return remoteStatus();
  });
  // 비밀번호 해시는 화면으로 보내지 않는다
  ipcMain.handle('settings:get', () => {
    const s = loadSettings();
    return { ...s, lock: { enabled: s.lock.enabled, hasPassword: !!s.lock.hash }, autoStart: autoStartEnabled(), autoStartAvailable: app.isPackaged, themeMode: themeMode(), approvalCategories: CATEGORIES };
  });
  ipcMain.handle('settings:save', async (_e, next) => {
    const before = loadSettings().chatHistory;
    const saved = saveSettings(next || {});
    applyWindowTheme();
    if (next && typeof next.autoStart === 'boolean' && next.autoStart !== autoStartEnabled()) {
      const err = setAutoStart(next.autoStart);
      if (err) saved.warnings = [...(saved.warnings || []), `자동 실행: ${err}`];
    }
    if (next && next.lock && next.lock.enabled && !saved.lock.enabled) saved.warnings = [...(saved.warnings || []), '잠금: 비밀번호를 먼저 정해야 켤 수 있습니다 ([비밀번호 저장] 뒤 다시 저장).'];
    if (before === 'keep' && saved.chatHistory === 'erase') {
      // '남기지 않기'로 바꾸면 보관하던 대화도 지운다 (진행 중이면 끝난 뒤 다시 저장해 달라고 알림)
      if (run || starting) saved.warnings = [...(saved.warnings || []), '진행 중인 요청이 있어 저장된 대화는 아직 지우지 않았습니다. 끝난 뒤 다시 저장해 주세요.'];
      else if (canEncrypt()) deleteAllChats();
    }
    if (tray) tray.setToolTip(appName()); // 이름을 바꾸면 트레이 글자도 바로
    if (deskPet) deskPet.set({ glasses: saved.glasses }); // 바탕화면 캐릭터 안경도 바로 반영
    broadcast('appearance:changed', { names: saved.names, glasses: saved.glasses }); // 휴대폰 웹 등 다른 화면도 바로 반영
    broadcast('theme:changed', themeMode()); // 화면 테마 변경도 바로 반영
    watchDocuments(); // 비서실 폴더가 바뀌었으면 새 output 폴더를 지켜본다
    if (next && next.petTalk) schedulePetTalk(); // 말 걸기 간격을 바꿨으면 다시 잰다
    const hotkeyWarn = applyVoiceHotkey(); // 음성 단축키 다시 등록
    if (hotkeyWarn) saved.warnings = [...(saved.warnings || []), hotkeyWarn];
    const remote = await applyRemote(); // 휴대폰 웹 화면 켜기·끄기·포트
    if (next && next.remote && next.remote.enabled && !remote.ok) saved.warnings = [...(saved.warnings || []), remote.text];
    if (next && Array.isArray(next.schedules)) {
      saved.warnings = [...(saved.warnings || []), ...(await syncTasks(saved.schedules, launchInfo()))];
    }
    return saved;
  });
  ipcMain.handle('ai:providers', () => aiProvider.publicProviders());
  ipcMain.handle('ai:key-status', async (_e, provider) => {
    const p = aiProvider.providerOf(provider);
    if (p.kind === 'subscription') return { ok: true, saved: false };
    const c = await credentials.readUser(aiProvider.credentialName(p.id)).catch(() => null);
    return { ok: true, saved: !!c };
  });
  ipcMain.handle('ai:key-save', async (_e, provider, key) => {
    const p = aiProvider.providerOf(provider);
    if (p.kind === 'subscription' || p.auth === 'login' || p.id !== provider) throw new Error('API 키가 필요 없는 연결 방식입니다');
    const k = String(key || '').trim();
    if (k.length < 8 || /\s/.test(k)) throw new Error('API 키를 확인해 주세요');
    await credentials.saveCredential(aiProvider.credentialName(p.id), 'api-key', k);
    keyCache.delete(p.id);
    return { ok: true };
  });
  ipcMain.handle('ai:key-remove', async (_e, provider) => {
    const p = aiProvider.providerOf(provider);
    if (p.kind !== 'subscription') await credentials.removeCredential(aiProvider.credentialName(p.id));
    keyCache.delete(p.id);
    return { ok: true };
  });
  // 연결 시험: 저장한 키로 그 회사에 짧은 요청을 하나 보낸다 (Claude Code와 같은 주소·인증)
  ipcMain.handle('ai:test', async (_e, draft) => {
    const ai = aiProvider.normalizeAi(draft);
    const errors = aiProvider.checkAi(ai);
    if (errors.length) return { ok: false, text: errors.join(' / ') };
    const prov = aiProvider.providerOf(ai.provider);
    if (prov.kind === 'subscription') return { ok: true, text: '구독 연결은 이 PC의 Claude 로그인을 씁니다. 대화창에서 바로 써 보세요.' };
    if (prov.auth === 'login') return testEngineLogin(prov.kind, ai);
    const cred = await credentials.readCredential(aiProvider.credentialName(ai.provider)).catch(() => null);
    if (!cred) return { ok: false, text: '저장된 API 키가 없습니다. 키를 먼저 저장해 주세요.' };
    const req = aiProvider.testRequest(ai, cred.password);
    try {
      const res = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(30000) });
      const body = await res.text();
      if (res.ok) return { ok: true, text: `연결됐습니다 (${ai.model}).` };
      let msg = body.slice(0, 200);
      try {
        const j = JSON.parse(body);
        msg = (j.error && (j.error.message || j.error.type)) || j.message || msg;
      } catch {
        // 글자 그대로
      }
      return { ok: false, text: `연결 실패 (${res.status}): ${String(msg).slice(0, 200)}` };
    } catch (err) {
      return { ok: false, text: `연결 실패: ${err.message}` };
    }
  });
  ipcMain.handle('gallery:login', async () => {
    try {
      return await gallery.exclusive(() => gallery.openForLogin());
    } catch (err) {
      return { ok: false, text: `크롬을 열지 못했습니다: ${err.message}` };
    }
  });
  // 계정: 화면에는 아이디만 돌려준다. 비밀번호는 저장만 하고 다시 화면으로 보내지 않는다
  ipcMain.handle('gallery:account', async () => {
    try {
      const c = await credentials.readUser(GALLERY_CREDENTIAL);
      return { ok: true, user: c ? c.user : '' };
    } catch (err) {
      return { ok: false, user: '', text: err.message };
    }
  });
  ipcMain.handle('gallery:account-save', async (_e, user, password) => {
    await credentials.saveCredential(GALLERY_CREDENTIAL, user, password);
    return { ok: true };
  });
  ipcMain.handle('gallery:account-remove', async () => {
    await credentials.removeCredential(GALLERY_CREDENTIAL);
    return { ok: true };
  });
  ipcMain.handle('hope:login', async () => {
    try {
      return await hope.exclusive(() => hope.openForLogin());
    } catch (err) {
      return { ok: false, text: `크롬을 열지 못했습니다: ${err.message}` };
    }
  });
  ipcMain.handle('webapp:check', async (_e, skill, url) => {
    const target = webappBrowser(String(skill || ''));
    if (!target) return { ok: false, text: '이 비서는 연결 확인을 아직 지원하지 않습니다. 링크만 저장해 두세요.' };
    if (!isWebAppUrl(url)) return { ok: false, text: '링크 모양이 다릅니다. https://script.google.com/…/exec 를 그대로 붙여 넣어 주세요.' };
    try {
      return await target.exclusive(() => target.check(String(url).trim()));
    } catch (err) {
      return { ok: false, text: `확인하지 못했습니다: ${err.message}` };
    }
  });
  ipcMain.handle('perf:login', async () => {
    try {
      return await perf.exclusive(() => perf.openForLogin());
    } catch (err) {
      return { ok: false, text: `크롬을 열지 못했습니다: ${err.message}` };
    }
  });
  ipcMain.handle('schedule:run-now', (_e, id) => {
    if (!/^[a-z0-9]{8}$/.test(String(id || ''))) return false;
    queueScheduled(id);
    return true;
  });
  ipcMain.handle('office:open', () => shell.openPath(loadSettings().officeDir));
  // 웹앱 비서의 결과 시트 열기. 설정 화면에서는 저장 전 주소·ID(typed)로도 연다. 구글 시트 주소만 연다
  ipcMain.handle('sheet:open', (_e, skill, typed) => {
    const url = toSheetUrl(typeof typed === 'string' && typed.trim() ? typed : webappOf(typeof skill === 'string' && skill ? skill : 'performance-entry').sheet);
    if (!url) return false;
    shell.openExternal(url);
    return true;
  });
  ipcMain.handle('template:pick', async () => {
    const res = await dialog.showOpenDialog(win, {
      title: '양식 파일 선택',
      properties: ['openFile'],
      filters: [{ name: '한글 양식', extensions: TEMPLATE_EXTS.map((e) => e.slice(1)) }],
    });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('docs:list', () => listDocuments());
  ipcMain.handle('docs:open', (_e, name) => {
    const full = outputFile(name);
    if (!full) throw new Error('그 문서를 찾지 못했습니다 (작성한 문서 폴더에 있는 문서만 열 수 있습니다)');
    return shell.openPath(full);
  });
  ipcMain.handle('sheet:links', () => Object.fromEntries(Object.keys(sheetLinks()).map((k) => [k, true])));
  ipcMain.handle('output:open', () => {
    const dir = path.join(loadSettings().officeDir, 'output');
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });
  ipcMain.handle('office:pick', async () => {
    const res = await dialog.showOpenDialog(win, { title: '사례관리비서실 폴더 선택', properties: ['openDirectory'] });
    return res.canceled ? null : res.filePaths[0];
  });
}

// 앱은 하나만 켠다. 작업 스케줄러가 이미 켜진 앱을 또 켜면, 켜져 있는 창이 예약을 받아 실행한다.
// 예약 ID는 인자와 별도로 additionalData로도 넘긴다(가장 확실한 전달 방법).
const gotLock = SMOKE || app.requestSingleInstanceLock({ scheduled: scheduledIdFrom(process.argv) });
if (!gotLock) {
  app.quit();
} else if (!SMOKE) {
  app.on('second-instance', (_e, argv, _cwd, data) => {
    const id = (data && /^[a-z0-9]{8}$/.test(String(data.scheduled || '')) && data.scheduled) || scheduledIdFrom(argv);
    // 예약 실행은 캐릭터로 있을 때 그대로 두고 말풍선으로만 알린다. 사람이 다시 켠 것이면 창을 연다
    if (!(id && deskPet && deskPet.isVisible())) openMain();
    if (id) queueScheduled(id);
  });
}

// ── 자동 업데이트 (설치판만, GitHub 릴리스) ─────────────────────────
let updater = null;
function setupAutoUpdate() {
  if (!app.isPackaged || SMOKE) return;
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
  } catch (err) {
    console.error('업데이트 모듈을 불러오지 못했습니다:', err.message);
    return;
  }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true; // 받아 둔 업데이트는 앱을 닫을 때도 설치
  updater.on('checking-for-update', () => setUpdateState({ status: 'checking' }));
  updater.on('update-not-available', () => setUpdateState({ status: 'none', checkedAt: Date.now() }));
  updater.on('update-available', (info) => setUpdateState({ status: 'downloading', version: info.version, percent: 0 }));
  updater.on('download-progress', (p) => {
    if (updateState.status === 'downloading') setUpdateState({ status: 'downloading', version: updateState.version, percent: Math.round(p.percent || 0) });
  });
  updater.on('update-downloaded', (info) => {
    setUpdateState({ status: 'ready', version: info.version });
    broadcast('update:ready', { version: info.version });
    if (loadSettings().autoUpdate !== 'onquit') {
      installWhenIdle(info.version);
    } else if (Notification.isSupported()) {
      // '닫을 때 설치'인데 바탕화면 캐릭터로 계속 켜 두면 설치가 미뤄지므로 알림으로 알린다 (누르면 바로 설치)
      const n = new Notification({ title: appName(), body: `새 버전 ${info.version}을 받았습니다. 이 알림을 누르면 지금 설치하고 다시 켭니다.` });
      n.on('click', () => { try { installNow(); } catch (err) { openMain(); sendEvent({ kind: 'notice', text: `⬆️ ${err.message}` }); } });
      n.show();
    }
  });
  updater.on('error', (err) => {
    console.error('업데이트 확인 실패:', err && err.message);
    if (updateState.status !== 'ready') setUpdateState({ status: 'error', error: String((err && err.message) || err).slice(0, 200) });
  });
  setTimeout(checkUpdateNow, 15000);
  setInterval(() => { if (updateState.status !== 'ready') checkUpdateNow(); }, 3600e3); // 1시간마다
}

// 업데이트 상태: idle → checking → none(최신) / downloading → ready(받음, 설치 대기) / error / dev(개발 실행)
let updateState = { status: 'idle' };
function setUpdateState(next) {
  updateState = { ...next, current: app.getVersion() };
  broadcast('update:state', updateState);
}

/** 지금 새 버전을 확인한다. 이미 받아 둔 게 있으면 그대로 돌려준다 */
async function checkUpdateNow() {
  if (!updater) return { status: 'dev', current: app.getVersion() };
  if (updateState.status === 'ready' || updateState.status === 'downloading') return updateState;
  try {
    await updater.checkForUpdates();
  } catch (err) {
    setUpdateState({ status: 'error', error: String((err && err.message) || err).slice(0, 200) });
  }
  return updateState;
}

/** 받아 둔 업데이트를 지금 설치하고 다시 켠다 (진행 중인 요청이 있으면 거절) */
function installNow() {
  if (!updater || updateState.status !== 'ready') return false;
  if (run || starting || (talkTab && talkTab.busy())) throw new Error('진행 중인 요청이 끝난 뒤 다시 눌러 주세요');
  isQuitting = true; // 창 닫기를 캐릭터로 바꾸지 않게
  setImmediate(() => updater.quitAndInstall(true, true)); // 조용히 설치 + 설치 후 다시 실행
  return true;
}

// 받은 업데이트를 비서가 쉬고 있을 때 설치하고 다시 켠다 (진행 중인 요청·확인 창이 있으면 끝날 때까지 기다림)
let installTimer = null;
const INSTALL_IDLE_SEC = 120;
/** 지금 다시 켜면 안 되는 때: 일하는 중, 확인 창을 기다리는 중, 사람이 비서실 창을 쓰는 중(적던 글이 사라지지 않게) */
function busyForInstall() {
  const inUse = !!win && !win.isDestroyed() && win.isFocused() && powerMonitor.getSystemIdleTime() < INSTALL_IDLE_SEC;
  return !!(run || starting || pending.size || scheduledQueue.length || (talkTab && talkTab.busy()) || inUse);
}
function installWhenIdle(version) {
  if (installTimer) return;
  const tryInstall = () => {
    if (busyForInstall()) {
      installTimer = setTimeout(tryInstall, 30000);
      return;
    }
    if (Notification.isSupported()) {
      new Notification({ title: appName(), body: `새 버전 ${version}을 설치하고 다시 켭니다.` }).show();
    }
    sendEvent({ kind: 'notice', text: `⬆️ 새 버전 ${version}을 설치하고 곧 다시 켭니다.` });
    installTimer = setTimeout(() => {
      if (busyForInstall()) { // 알리는 사이에 새 요청을 보냈으면 미룬다
        installTimer = setTimeout(tryInstall, 30000);
        return;
      }
      isQuitting = true; // 창 닫기를 캐릭터로 바꾸지 않게
      updater.quitAndInstall(true, true); // 조용히 설치 + 설치 후 다시 실행
    }, 4000);
  };
  installTimer = setTimeout(tryInstall, 5000);
}

app.whenReady().then(async () => {
  if (!gotLock) return;
  try {
    const state = repairSettings(settingsFile());
    if (!SMOKE && (state === 'recovered' || state === 'broken')) {
      dialog.showMessageBox({
        type: 'warning',
        title: DEFAULT_APP_NAME,
        message: state === 'recovered' ? '설정 파일이 깨져 있어 백업으로 되살렸습니다.' : '설정 파일이 깨졌고 백업도 없어 기본 설정으로 시작합니다.',
        detail: '설정 → 승인 방식(막기·확인), 연결, 예약이 맞는지 한 번 확인해 주세요. 깨진 파일은 settings.broken.json으로 남겨 두었습니다.',
      }).catch(() => {});
    }
  } catch (err) {
    console.error('설정 파일 점검 실패:', err.message);
  }
  try {
    provisionOffice();
  } catch (err) {
    console.error('비서실 폴더 준비 실패:', err.message);
  }
  setupAutoUpdate();
  try {
    fs.rmSync(geminiSettingsFile(), { force: true }); // 지난번에 비정상 종료로 남았을 수 있음
  } catch {
    // 무시
  }
  bridge = await startBridge(routes());
  writeMcpConfig();
  perf = new PerfBrowser({
    profileDir: path.join(app.getPath('userData'), 'chrome-profile'),
    getUrl: () => webappOf('performance-entry').url,
    isAllowed: perfAllowed,
    isHidden: () => loadSettings().perfHidden,
    saveMode: () => loadSettings().approvals.perf_save,
    requestSaveApproval: (info) => askApproval({ kind: 'perf_save', ...info }),
    onSaved: onPerformanceSaved,
  });
  vehicle = new VehicleBrowser({
    getUrl: () => webappOf('vehicle-log').url,
    getDefaults: () => {
      const v = loadSettings().vehicle;
      return { driver: v.driver, vehicle: v.car };
    },
    saveMode: () => loadSettings().approvals.vehicle_save,
    requestSaveApproval: (info) => askApproval({ kind: 'record_save', ...info }),
    onSaved: onVehicleSaved,
  });
  hope = new HopeBrowser({
    getPort: () => loadSettings().hopePort,
    getDefaults: () => ({ phone: loadSettings().hopePhone, proxy: loadSettings().hopeProxy }),
    saveMode: () => loadSettings().approvals.hope_save,
    requestSaveApproval: (info) => askApproval({ kind: 'record_save', ...info }),
    onLoginNeeded: () => {
      sendEvent({ kind: 'notice', text: '🔐 희망이음 로그인이 필요합니다. 크롬 창에서 공동인증서 또는 간편인증으로 로그인해 주세요.' });
      if (Notification.isSupported()) new Notification({ title: appName(), body: '희망이음 로그인이 필요합니다. 크롬 창에서 로그인해 주세요.' }).show();
    },
    onSaved: () => {},
  });
  gallery = new GalleryBrowser({
    getTeam: () => loadSettings().gallery.team,
    getGalleryDir: galleryDir,
    saveMode: () => loadSettings().approvals.web_post,
    requestPostApproval: (info) => askApproval({ kind: 'gallery_post', title: info.title, body: info.body, count: info.photos.length, thumbs: thumbnails(info.photos) }),
    getCredential: () => credentials.readCredential(GALLERY_CREDENTIAL),
    onLoginNeeded: () => {
      sendEvent({ kind: 'notice', text: '🔐 홈페이지 관리자 로그인이 필요합니다. 크롬 창에서 로그인해 주세요.' });
    },
    onPosted: onGalleryPosted,
  });
  locked = !SMOKE && lockEnabled(); // 켤 때 비밀번호
  const talkProfile = path.join(app.getPath('userData'), '비서톡');
  talkDevice = new TalkDevice({
    profile: talkProfile,
    folder: path.join(process.env.LOCALAPPDATA || '', 'OfficeTalkFunnel'),
    script: app.isPackaged
      ? path.join(process.resourcesPath, 'talk-tools', 'standard-funnel.cjs')
      : path.join(__dirname, '..', '..', 'talk-src', 'office', 'standard-funnel.cjs'),
    onState: () => talkTab.changed(),
  });
  talkTab = new TalkTab({
    getWindow: () => win,
    profile: talkProfile,
    device: () => talkDevice.state,
    version: app.getVersion(),
    isLocked: () => locked,
    isNight: () => themeMode() === 'night',
    findPii: loadPiiRules,
    onState: (state) => { if (win && !win.isDestroyed()) win.webContents.send('tab:state', state); },
    onChanged: () => { if (web) web.broadcast('talk:changed', null); },
    onView: watchTabKeys,
  });
  registerIpc();
  if (SMOKE) {
    // 점검용: 창 없이 요청 하나를 돌리고 사건을 출력한 뒤 끝낸다. 승인 요청은 모두 거절한다.
    const prompt = process.env.OFFICE_SMOKE_PROMPT || 'node scripts/log.mjs week 를 실행해서 오늘 날짜만 한 줄로 알려줘.';
    startChat(prompt).then(() => run.on('close', () => app.quit())).catch((err) => {
      console.error(err.message);
      app.quit();
    });
    return;
  }
  deskPet = new DeskPet({
    preload: path.join(__dirname, 'preload-pet.cjs'),
    html: path.join(__dirname, '..', 'renderer', 'pet.html'),
    onOpen: openMain,
    onQuit: quitApp,
    onTalk: () => petSay(true),
    isTalkOn: () => loadSettings().petTalk.enabled,
    onToggleTalk: () => {
      const on = !loadSettings().petTalk.enabled;
      saveSettings({ petTalk: { enabled: on } });
      schedulePetTalk();
      if (deskPet) deskPet.set({ bubble: on ? '가끔 말 걸게요 🙂' : '조용히 있을게요. 오른쪽 버튼으로 다시 켤 수 있어요' });
    },
    onSetGlasses: (key, style) => {
      const cur = { ...loadSettings().glasses };
      if (style) cur[key] = style;
      else delete cur[key];
      const saved = saveSettings({ glasses: cur });
      if (deskPet) deskPet.set({ glasses: saved.glasses, bubble: style ? '어때요, 잘 어울리나요? 👓' : '안경을 벗었어요!' });
      broadcast('appearance:changed', { names: saved.names, glasses: saved.glasses });
    },
  });
  deskPet.set({ glasses: loadSettings().glasses });
  schedulePetTalk();
  setupTray();
  // 컴퓨터를 켜서 자동 실행됐고 '바탕화면 캐릭터로 시작'이면 창 없이 캐릭터만 (잠금이 켜져 있으면 열 때 비밀번호)
  const quietStart = startedByLogin && loadSettings().autoStartHidden && petEnabled();
  allowMicOnlyForApp();
  watchDocuments();
  createWindow({ hidden: quietStart });
  applyVoiceHotkey();
  if (quietStart) deskPet.show();
  talkTab.scheduleAutoStart();
  talkDevice.start(3000);
  applyRemote().then((r) => { if (!r.ok && r.text) console.error('휴대폰 웹 화면:', r.text); });
  // Tailscale이 앱보다 늦게 켜지거나 주소가 바뀌면 30초마다 확인해 다시 연다
  setInterval(() => {
    if (!loadSettings().remote.enabled) return;
    if (web && web.opening) return;
    if (web && web.running() && web.currentIpMatches()) {
      // 부팅 직후 인증서를 못 받아 http로 열렸으면 https로 다시 연다
      web.canUpgrade().then((ok) => ok && web.stop().then(applyRemote)).catch(() => {});
      return;
    }
    (web && web.running() ? web.stop() : Promise.resolve()).then(applyRemote).catch(() => {});
  }, 30000);
  // 작업 스케줄러가 앱을 켰으면 화면이 뜬 뒤 그 예약을 실행한다
  const scheduledId = scheduledIdFrom(process.argv);
  if (scheduledId) win.webContents.once('did-finish-load', () => setTimeout(() => queueScheduled(scheduledId), 800));
});

app.on('window-all-closed', () => app.quit());

app.on('before-quit', () => {
  if (!gotLock) return; // 두 번째로 켜진 앱은 켜져 있는 앱의 파일을 건드리지 않는다
  isQuitting = true;
  if (testRun) testRun.stop();
  if (deskPet) deskPet.destroy();
  if (tray) tray.destroy();
  stopChat();
  saveChatNow();
  if (!keepHistory()) forgetSessions();
  if (perf) perf.close();
  if (vehicle) vehicle.close();
  if (hope) hope.close(); // 연결만 끊고 크롬(로그인)은 그대로 둔다
  if (gallery) gallery.close();
  globalShortcut.unregisterAll();
  if (docWatcher) docWatcher.close();
  if (web) web.stop();
  if (talkDevice) talkDevice.close();
  if (talkTab) talkTab.close();
  if (bridge) bridge.close();
  try {
    fs.rmSync(mcpConfigFile(), { force: true }); // 토큰이 든 파일은 남기지 않는다
    fs.rmSync(geminiSettingsFile(), { force: true });
  } catch {
    // 무시
  }
});
