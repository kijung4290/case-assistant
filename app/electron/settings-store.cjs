// 설정 파일(settings.json) 읽기·쓰기. 저장 중 꺼져도 설정이 사라지지 않게 한다
// - 쓰기: 임시 파일에 다 쓴 뒤 이름을 바꾼다. 같은 내용을 settings.backup.json에도 둔다
//   (백업은 직전 값이 아니라 최신 값의 사본: 연결을 끊은 기기나 옛 비밀번호가 되살아나지 않게)
// - 읽기: 파일이 없으면 처음 실행, 깨졌으면 백업을 쓴다
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const besideFile = (file, kind) => path.join(path.dirname(file), `${path.basename(file, '.json')}.${kind}.json`);

function parseFile(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new SyntaxError('설정 모양이 아닙니다');
  return data;
}

function writeAtomic(file, text) {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  try {
    fs.renameSync(tmp, file);
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

/** { data, status }: ok · new(처음 실행) · recovered(백업 사용) · broken(깨졌고 백업도 없음) */
function readSettings(file) {
  try {
    return { data: parseFile(file), status: 'ok' };
  } catch (err) {
    if (err.code === 'ENOENT') return { data: {}, status: 'new' };
  }
  try {
    return { data: parseFile(besideFile(file, 'backup')), status: 'recovered' };
  } catch {
    return { data: {}, status: 'broken' };
  }
}

function writeSettings(file, data) {
  const text = JSON.stringify(data, null, 2);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeAtomic(file, text);
  try {
    writeAtomic(besideFile(file, 'backup'), text);
  } catch (err) {
    console.error('설정 백업을 쓰지 못했습니다:', err.message); // 본 파일은 저장됨
  }
}

/** 시작할 때 한 번: 깨진 파일은 settings.broken.json으로 남기고 백업으로 되살린다. 백업이 없으면 만들어 둔다 */
function repairSettings(file) {
  const { data, status } = readSettings(file);
  if (status === 'recovered' || status === 'broken') {
    fs.copyFileSync(file, besideFile(file, 'broken'));
    if (status === 'recovered') writeSettings(file, data);
  } else if (status === 'ok' && !fs.existsSync(besideFile(file, 'backup'))) {
    writeAtomic(besideFile(file, 'backup'), JSON.stringify(data, null, 2));
  }
  return status;
}

module.exports = { readSettings, writeSettings, repairSettings };
