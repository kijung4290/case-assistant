// 예약 실행: 설정의 예약 목록을 Windows 작업 스케줄러(schtasks)에 등록한다.
// 그 시각이 되면 작업 스케줄러가 이 앱을 `--scheduled <id>`로 실행한다(앱이 이미 켜져 있으면
// 켜져 있는 창이 받아서 실행). PC가 켜져 있고 사용자가 로그인해 있어야 한다.
'use strict';

const { execFile } = require('node:child_process');
const crypto = require('node:crypto');

const TASK_PREFIX = 'CaseOffice_';
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const DAY_LABELS = { MON: '월', TUE: '화', WED: '수', THU: '목', FRI: '금', SAT: '토', SUN: '일' };
const MAX_SCHEDULES = 20;

function normalizeSchedules(list, models) {
  if (!Array.isArray(list)) return [];
  if (list.length > MAX_SCHEDULES) throw new Error(`예약은 ${MAX_SCHEDULES}개까지 만들 수 있습니다`);
  const out = [];
  for (const raw of list) {
    const name = String((raw && raw.name) || '').trim().slice(0, 40);
    if (!name) throw new Error('예약 실행: 이름을 적어 주세요');
    const days = DAYS.filter((d) => Array.isArray(raw.days) && raw.days.includes(d));
    if (!days.length) throw new Error(`예약 '${name}': 요일을 하나 이상 고르세요`);
    const time = String(raw.time || '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`예약 '${name}': 시각은 00:00~23:59 형식입니다`);
    const prompt = String(raw.prompt || '').trim();
    if (!prompt) throw new Error(`예약 '${name}': 요청 문장을 적어 주세요`);
    if (prompt.length > 4000) throw new Error(`예약 '${name}': 요청 문장은 4000자 이내로 적어 주세요`);
    const model = models.includes(raw.model) ? raw.model : '';
    const id = /^[a-z0-9]{8}$/.test(String(raw.id || '')) ? raw.id : crypto.randomBytes(4).toString('hex');
    out.push({ id, name, days, time, prompt, model, enabled: raw.enabled !== false });
  }
  return out;
}

function describeSchedule(s) {
  return `매주 ${s.days.map((d) => DAY_LABELS[d]).join('·')} ${s.time}`;
}

/** schtasks /Create 인자. launch = { exe, args: [] } (이 앱을 다시 켜는 방법) */
function createArgs(s, launch) {
  const quote = (a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  const command = [launch.exe, ...launch.args, `--scheduled=${s.id}`].map(quote).join(' ');
  if (command.length > 261) throw new Error('앱 경로가 너무 길어 작업 스케줄러에 등록할 수 없습니다. 앱을 더 짧은 경로에 설치해 주세요');
  return ['/Create', '/F', '/TN', TASK_PREFIX + s.id, '/SC', 'WEEKLY', '/D', s.days.join(','), '/ST', s.time, '/TR', command];
}

function run(args) {
  return new Promise((resolve, reject) => {
    execFile('schtasks', args, { windowsHide: true, encoding: 'buffer' }, (err, stdout, stderr) => {
      const text = (buf) => new TextDecoder('euc-kr').decode(buf); // schtasks는 한글을 CP949로 쓴다
      if (err) reject(new Error((stderr && stderr.length ? text(stderr) : err.message).trim()));
      else resolve(text(stdout));
    });
  });
}

/**
 * 작업 스케줄러 기본값은 앱이 상주하는 데 맞지 않아 바꾼다.
 * 기본: 이미 실행 중이면 새로 시작 안 함(다음 예약을 건너뜀), 3일 뒤 강제 종료(앱이 꺼짐), 배터리면 시작 안 함·중지
 */
function settingsScript(names) {
  if (!names.every((n) => /^[A-Za-z]+_[a-z0-9]{8}$/.test(n))) throw new Error('작업 이름이 올바르지 않습니다');
  return [
    "$ErrorActionPreference='Stop'",
    `foreach($n in ${names.map((n) => `'${n}'`).join(',')}){`,
    '$t=Get-ScheduledTask -TaskName $n',
    "$t.Settings.ExecutionTimeLimit='PT0S'",
    "$t.Settings.MultipleInstances='Parallel'",
    '$t.Settings.DisallowStartIfOnBatteries=$false',
    '$t.Settings.StopIfGoingOnBatteries=$false',
    '$null=Set-ScheduledTask -InputObject $t}',
  ].join(';').replace('{;', '{');
}

function applySettings(names) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', settingsScript(names)], { windowsHide: true, timeout: 60000 }, (err) => (err ? reject(err) : resolve()));
  });
}

async function listTasks() {
  let out = '';
  try {
    out = await run(['/Query', '/FO', 'CSV', '/NH']);
  } catch {
    return [];
  }
  const names = new Set();
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^"\\?(CaseOffice_[a-z0-9]{8})"/);
    if (m) names.add(m[1]);
  }
  return [...names];
}

/** 켜진 예약은 등록·갱신하고, 목록에 없거나 꺼진 예약의 작업은 지운다. 문제는 모아서 돌려준다 */
async function syncTasks(schedules, launch) {
  const warnings = [];
  const wanted = new Set(schedules.filter((s) => s.enabled).map((s) => TASK_PREFIX + s.id));
  const made = [];
  for (const s of schedules.filter((x) => x.enabled)) {
    try {
      await run(createArgs(s, launch));
      made.push(TASK_PREFIX + s.id);
    } catch (err) {
      warnings.push(`예약 '${s.name}'을 등록하지 못했습니다: ${err.message}`);
    }
  }
  if (made.length) {
    try {
      await applySettings(made);
    } catch {
      warnings.push('예약은 등록했지만 실행 조건을 바꾸지 못했습니다. PC를 며칠 켜 두면 예약이 건너뛰어질 수 있으니 예약을 다시 저장해 주세요');
    }
  }
  for (const name of await listTasks()) {
    if (wanted.has(name)) continue;
    try {
      await run(['/Delete', '/F', '/TN', name]);
    } catch (err) {
      warnings.push(`지난 예약 작업(${name})을 지우지 못했습니다: ${err.message}`);
    }
  }
  return warnings;
}

module.exports = { normalizeSchedules, describeSchedule, createArgs, settingsScript, applySettings, syncTasks, listTasks, DAYS, TASK_PREFIX };
