#!/usr/bin/env node
// 사례관리 비서실 실행 기록 도구 (요구사항 A1).
// 기록에는 시각·결과·실패 사유·구분 코드·날짜만 남긴다. 허용하지 않은 칸이나
// 개인정보 모양이 들어오면 기록하지 않고 거절한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPii } from './pii-check.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logFile = () => path.join(process.env.CASE_OFFICE_LOG_DIR || path.join(ROOT, 'logs'), 'runs.jsonl');
const configFile = () => process.env.CASE_OFFICE_CONFIG || path.join(ROOT, 'config', 'office.json');

export const SKILLS = ['weekly-plan', 'case-note', 'performance', 'gallery-post', 'vehicle-log', 'form-fill', 'attendance', 'calendar-entry'];
const SKILL_ALIASES = { 'performance-entry': 'performance' }; // 스킬 폴더 이름으로 불러도 받는다
export const EVENTS = ['start', 'draft', 'confirmed', 'entered', 'cleaned', 'failed'];
const FIELDS = ['skill', 'event', 'reason', 'code', 'session', 'week', 'missing', 'editRatio'];
const DEFAULT_CODE_PATTERN = '^[A-Z]{1,3}-\\d{2,5}$';
const REASON_MAX = 80;
export const PERF_REASONS = ['웹앱 열기 실패', '로그인 필요', '기관 확인 전', '목록에 없는 값', '저장 실패', '저장 확인 불가'];
export const GALLERY_REASONS = ['로그인 필요', '사진 없음', '채우기 실패', '등록 실패', '등록 확인 불가'];
export const VEHICLE_REASONS = ['웹앱 열기 실패', '주소 설정 없음', '목록에 없는 값', '빠진 칸', '제출 실패', '제출 확인 불가'];
export const NOTE_REASONS = ['기관 확인 전', '시트 연결 승인 전', '시트 등록 없음', '상담일지 탭 없음', '쓰기 권한 없음', '입력 실패', '입력 확인 불가', '메모 파일 없음', '코드 형식 오류'];
export const OTHER_REASONS = ['연결 실패', '로그인 필요', '양식 없음', '빠진 칸', '저장 실패', '저장 확인 불가', '설정에서 막음'];

// ── 날짜 (한국 시간, 서머타임 없음) ──────────────────────────────
const KST_MS = 9 * 3600e3;
export const isoKst = (date = new Date()) => new Date(date.getTime() + KST_MS).toISOString().slice(0, 19) + '+09:00';
export const ymd = (date = new Date()) => isoKst(date).slice(0, 10);

function parseDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) throw new Error(`날짜 형식은 YYYY-MM-DD 입니다: ${s}`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error(`없는 날짜입니다: ${s}`);
  return d;
}
const addDays = (d, n) => new Date(d.getTime() + n * 86400e3);
const fmt = (d) => d.toISOString().slice(0, 10);

// 주는 월요일에 시작해 일요일에 끝난다
export function weeks(today = ymd()) {
  const d = parseDay(today);
  const weekday = '일월화수목금토'[d.getUTCDay()];
  const monday = addDays(d, -((d.getUTCDay() + 6) % 7));
  const span = (start) => ({ from: fmt(start), to: fmt(addDays(start, 6)) });
  return { today, weekday, lastWeek: span(addDays(monday, -7)), thisWeek: span(monday), nextWeek: span(addDays(monday, 7)) };
}

// ── 설정 ────────────────────────────────────────────────────────
export function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile(), 'utf8'));
  } catch {
    return {};
  }
}

// ── 기록 한 줄 검사 ─────────────────────────────────────────────
export function buildEntry(fields, config = loadConfig(), now = new Date()) {
  const unknown = Object.keys(fields).filter((k) => !FIELDS.includes(k));
  if (unknown.length) throw new Error(`허용하지 않은 칸: ${unknown.join(', ')}`);

  const { event } = fields;
  const skill = SKILL_ALIASES[fields.skill] || fields.skill;
  if (!SKILLS.includes(skill)) throw new Error(`skill은 ${SKILLS.join(' | ')} 중 하나입니다`);
  if (!EVENTS.includes(event)) throw new Error(`event는 ${EVENTS.join(' | ')} 중 하나입니다`);

  const entry = { at: isoKst(now), skill, event };
  const failed = event === 'failed';

  // 자유 글에 이름이나 상담 내용이 들어가지 않도록 정해진 사유로만 받는다
  const reasonOneOf = (label, list) => {
    if (!list.includes(String(fields.reason || '').trim())) throw new Error(`${label} 실패 사유는 다음 중 하나입니다: ${list.join(', ')}`);
  };
  if (skill === 'case-note' && failed) reasonOneOf('상담일지', NOTE_REASONS);

  // 실패 기록은 코드·주를 모를 때도 남길 수 있어야 한다 (예: 코드 형식 오류, 날짜 계산 실패)
  if (skill === 'case-note' && failed && fields.code === undefined && fields.session === undefined) {
    entry.runId = `C_failed_${ymd(now)}`;
  } else if (skill === 'gallery-post') {
    // 포토갤러리: 등록 기록은 앱이 직접 남긴다(글 번호·사진 장수). 여기서는 실패만, 정해진 사유로만 받는다
    if (!failed) throw new Error('포토갤러리 등록 기록은 사례관리 비서실 앱만 남깁니다');
    if (!GALLERY_REASONS.includes(String(fields.reason || '').trim())) throw new Error(`포토갤러리 실패 사유는 다음 중 하나입니다: ${GALLERY_REASONS.join(', ')}`);
    if (fields.code !== undefined || fields.session !== undefined || fields.week !== undefined || fields.missing !== undefined) throw new Error('gallery-post 기록에는 reason만 씁니다');
    entry.runId = `G_failed_${ymd(now)}`;
  } else if (skill === 'vehicle-log') {
    // 차량일지: 제출 기록은 앱이 직접 남긴다(날짜만). 여기서는 실패만, 정해진 사유로만 받는다
    if (!failed) throw new Error('차량일지 제출 기록은 사례관리 비서실 앱만 남깁니다');
    if (!VEHICLE_REASONS.includes(String(fields.reason || '').trim())) throw new Error(`차량일지 실패 사유는 다음 중 하나입니다: ${VEHICLE_REASONS.join(', ')}`);
    if (fields.code !== undefined || fields.session !== undefined || fields.week !== undefined || fields.missing !== undefined) throw new Error('vehicle-log 기록에는 reason만 씁니다');
    entry.runId = `V_failed_${ymd(now)}`;
  } else if (['form-fill', 'attendance', 'calendar-entry'].includes(skill)) {
    if (!failed) throw new Error(`${skill}은 실패만 기록합니다`);
    reasonOneOf(skill, OTHER_REASONS);
    if (fields.code !== undefined || fields.session !== undefined || fields.week !== undefined || fields.missing !== undefined) throw new Error(`${skill} 기록에는 reason만 씁니다`);
    entry.runId = `${{ 'form-fill': 'F', attendance: 'H', 'calendar-entry': 'D' }[skill]}_failed_${ymd(now)}`;
  } else if (skill === 'performance') {
    // 실적 입력: 저장 기록은 앱이 직접 남긴다. 여기서는 실패만, 정해진 사유로만 받는다(자유 글에 실명이 들어가지 않도록)
    if (!failed) throw new Error('실적 저장 기록은 사례관리 비서실 앱만 남깁니다');
    if (!PERF_REASONS.includes(String(fields.reason || '').trim())) throw new Error(`실적 실패 사유는 다음 중 하나입니다: ${PERF_REASONS.join(', ')}`);
    if (fields.code !== undefined || fields.week !== undefined || fields.missing !== undefined) throw new Error('performance 기록에는 session(날짜)만 씁니다');
    if (failed && fields.session === undefined) {
      entry.runId = `P_failed_${ymd(now)}`;
    } else {
      parseDay(fields.session);
      entry.session = fields.session;
      entry.runId = `P_${fields.session}`;
    }
  } else if (skill === 'case-note') {
    const pattern = new RegExp(config['구분코드_형식'] || DEFAULT_CODE_PATTERN);
    if (!fields.code || !pattern.test(fields.code)) {
      throw new Error(`구분 코드가 형식(${pattern.source})에 맞지 않습니다. 이름은 기록할 수 없습니다`);
    }
    parseDay(fields.session);
    if (fields.week !== undefined || fields.missing !== undefined) throw new Error('week·missing은 weekly-plan 기록에만 씁니다');
    entry.code = fields.code;
    entry.session = fields.session;
    entry.runId = `C_${fields.code}_${fields.session}`;
  } else {
    if (failed && fields.week === undefined) fields = { ...fields, week: weeks(ymd(now)).thisWeek.from };
    parseDay(fields.week);
    if (fields.code !== undefined || fields.session !== undefined) throw new Error('code·session은 case-note 기록에만 씁니다');
    entry.week = fields.week;
    entry.runId = `W_${fields.week}`;
    if (fields.missing !== undefined) {
      const n = Number(fields.missing);
      if (!Number.isInteger(n) || n < 0) throw new Error('missing은 0 이상의 정수입니다');
      entry.missing = n;
    }
  }

  if (fields.editRatio !== undefined) {
    if (event !== 'confirmed') throw new Error('editRatio는 confirmed 기록에만 씁니다');
    const r = Number(fields.editRatio);
    if (!(r >= 0 && r <= 1)) throw new Error('editRatio는 0~1 사이 숫자입니다');
    entry.editRatio = Math.round(r * 1000) / 1000;
  }

  if (fields.reason !== undefined) {
    if (event !== 'failed') throw new Error('reason은 failed 기록에만 씁니다');
    const reason = String(fields.reason).trim();
    if (!reason || reason.length > REASON_MAX) throw new Error(`reason은 1~${REASON_MAX}자로 짧게 씁니다`);
    if (findPii(reason).length) throw new Error('reason에 개인정보 모양이 있어 기록하지 않았습니다');
    entry.reason = reason;
  } else if (failed) {
    throw new Error('failed 기록에는 reason이 필요합니다');
  }

  return entry;
}

export function appendEntry(entry) {
  const file = logFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
}

export function readEntries() {
  let text = '';
  try {
    text = fs.readFileSync(logFile(), 'utf8');
  } catch {
    return [];
  }
  return text.split(/\r?\n/).filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

// ── 상담일지 상태 (주간업무 비서가 밀린 일지를 찾을 때 씀) ──────────
const STATUS_RANK = { start: 1, draft: 2, confirmed: 3, entered: 4, cleaned: 5 };
const STATUS_LABEL = { start: '작성 중', draft: '초안만 있음', confirmed: '확정(시스템 입력 전)', entered: '시스템 입력 완료', cleaned: '시스템 입력 완료' };
export function noteStatus(entries, from, to) {
  parseDay(from);
  parseDay(to);
  const byRun = new Map();
  for (const e of entries) {
    if (e.skill !== 'case-note' || !STATUS_RANK[e.event] || e.session < from || e.session > to) continue;
    const prev = byRun.get(e.runId);
    if (!prev || STATUS_RANK[e.event] > STATUS_RANK[prev.status]) {
      byRun.set(e.runId, { code: e.code, session: e.session, status: e.event, label: STATUS_LABEL[e.event] });
    }
  }
  return [...byRun.values()].sort((a, b) => (a.session + a.code).localeCompare(b.session + b.code));
}

// ── 수정 비율: 단어 단위 최장 공통 부분열로 계산 (0 = 그대로, 1 = 전부 고침) ──
// 마크다운 기호(표 구분선·제목 #·굵게 등)는 빼고 비교한다. 구글 문서로 옮겼다 다시 읽으면
// 기호 모양이 바뀌어서, 고치지 않았는데도 고친 것처럼 잡히기 때문이다.
const words = (text) => String(text).replace(/[|#*`>_~:-]+/g, ' ').split(/\s+/).filter(Boolean);
export function editRatio(before, after) {
  const a = words(before);
  const b = words(after);
  if (!a.length && !b.length) return 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return Math.round((1 - (2 * prev[b.length]) / (a.length + b.length)) * 1000) / 1000;
}

// ── 성공 지표 ───────────────────────────────────────────────────
const minutesBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const avg = (xs) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 100) / 100 : null);

export function stats(entries, from = '0000-01-01', to = '9999-12-31') {
  const inRange = entries.filter((e) => e.at.slice(0, 10) >= from && e.at.slice(0, 10) <= to);
  const runs = new Map();
  for (const e of inRange) {
    if (!runs.has(e.runId)) runs.set(e.runId, []);
    runs.get(e.runId).push(e);
  }
  const first = (list, event) => list.find((e) => e.event === event);
  const last = (list, event) => list.filter((e) => e.event === event).at(-1);

  const weekly = { 확정까지_분: [], 수정비율: [], 밀린일지: [] };
  const notes = { 작성_분: [], 수정비율: [], 확정: 0, 당일확정: 0 };
  for (const list of runs.values()) {
    const confirmed = first(list, 'confirmed');
    if (list[0].skill === 'weekly-plan') {
      const draft = first(list, 'draft');
      if (draft && confirmed) weekly.확정까지_분.push(minutesBetween(draft.at, confirmed.at));
      if (confirmed?.editRatio !== undefined) weekly.수정비율.push(confirmed.editRatio);
      const lastDraft = last(list, 'draft');
      if (lastDraft?.missing !== undefined) weekly.밀린일지.push({ week: lastDraft.week, missing: lastDraft.missing });
    } else if (list[0].skill === 'case-note') {
      const start = first(list, 'start');
      if (start && confirmed) notes.작성_분.push(minutesBetween(start.at, confirmed.at));
      if (confirmed?.editRatio !== undefined) notes.수정비율.push(confirmed.editRatio);
      if (confirmed) {
        notes.확정++;
        if (confirmed.at.slice(0, 10) === confirmed.session) notes.당일확정++;
      }
    }
  }
  const failed = (skill) => inRange.filter((e) => e.skill === skill && e.event === 'failed').length;
  return {
    기간: { from, to },
    주간업무: {
      초안수: [...runs.values()].filter((l) => l[0].skill === 'weekly-plan' && first(l, 'draft')).length,
      평균_확정까지_분: avg(weekly.확정까지_분),
      평균_수정비율: avg(weekly.수정비율),
      주별_밀린일지: weekly.밀린일지,
      실패: failed('weekly-plan'),
    },
    상담일지: {
      확정: notes.확정,
      당일확정률: notes.확정 ? Math.round((notes.당일확정 / notes.확정) * 1000) / 1000 : null,
      평균_작성_분: avg(notes.작성_분),
      평균_수정비율: avg(notes.수정비율),
      실패: failed('case-note'),
    },
    실적입력: {
      저장: inRange.filter((e) => e.skill === 'performance' && e.event === 'entered').length,
      실패: failed('performance'),
    },
  };
}

// ── 명령줄 ──────────────────────────────────────────────────────
function parseArgs(args) {
  const out = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (!key.startsWith('--')) throw new Error(`알 수 없는 인자: ${key}`);
    const value = args[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`${key} 값이 없습니다`);
    out[key.slice(2)] = value;
    i++;
  }
  return out;
}

const USAGE = `사용법:
  node scripts/log.mjs week [--date YYYY-MM-DD]
  node scripts/log.mjs add --skill weekly-plan --event draft --week 2026-12-07 [--missing 2]
  node scripts/log.mjs add --skill case-note --event start --code C-012 --session 2026-12-08
  node scripts/log.mjs add --skill <스킬> --event failed ... --reason "캘린더 연결 실패"
  node scripts/log.mjs done --from 2026-12-07 --to 2026-12-13
  node scripts/log.mjs ratio <초안 파일> <확정 파일>
  node scripts/log.mjs stats [--from YYYY-MM-DD] [--to YYYY-MM-DD]`;

function main(argv) {
  const [cmd, ...rest] = argv.slice(2);
  const print = (v) => console.log(JSON.stringify(v, null, 2));
  try {
    switch (cmd) {
      case 'week': {
        const { date } = parseArgs(rest);
        print(weeks(date || ymd()));
        return 0;
      }
      case 'add': {
        const entry = buildEntry(parseArgs(rest));
        appendEntry(entry);
        console.log(`기록함: ${entry.runId} ${entry.event}`);
        return 0;
      }
      case 'done': {
        const { from, to } = parseArgs(rest);
        print(noteStatus(readEntries(), from, to));
        return 0;
      }
      case 'ratio': {
        if (rest.length !== 2) throw new Error('파일 두 개가 필요합니다');
        const [a, b] = rest.map((f) => fs.readFileSync(f, 'utf8'));
        console.log(editRatio(a, b));
        return 0;
      }
      case 'stats': {
        const { from, to } = parseArgs(rest);
        print(stats(readEntries(), from, to));
        return 0;
      }
      default:
        console.error(USAGE);
        return 2;
    }
  } catch (err) {
    console.error(`오류: ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv);
}
