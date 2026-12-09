// Windows 자격 증명 관리자(PasswordVault)에 아이디·비밀번호를 둔다.
// - 이 PC의 이 Windows 사용자만 읽을 수 있다. 파일·설정·로그·에이전트에는 남기지 않는다.
// - 비밀번호는 명령줄 인자로 넘기지 않고 표준 입력으로만 주고받는다(다른 프로그램이 프로세스 목록에서 못 보게).
// - 사용자는 제어판 → 자격 증명 관리자 → Windows 자격 증명에서 지울 수 있다.
'use strict';

const { spawn } = require('node:child_process');

const PREAMBLE = [
  '$ErrorActionPreference = "Stop"',
  '[Console]::InputEncoding = [Text.Encoding]::UTF8',
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
  '[void][Windows.Security.Credentials.PasswordVault, Windows.Security.Credentials, ContentType = WindowsRuntime]',
  '$vault = New-Object Windows.Security.Credentials.PasswordVault',
  '$in = [Console]::In.ReadToEnd() | ConvertFrom-Json',
  'function Find-All($r) { try { @($vault.FindAllByResource($r)) } catch { @() } }',
].join('\n');

const SCRIPTS = {
  read: '$c = Find-All $in.resource | Select-Object -First 1\nif ($c) { $c.RetrievePassword(); @{ user = $c.UserName; password = $c.Password } | ConvertTo-Json -Compress } else { "null" }',
  user: '$c = Find-All $in.resource | Select-Object -First 1\nif ($c) { @{ user = $c.UserName } | ConvertTo-Json -Compress } else { "null" }',
  save: 'Find-All $in.resource | ForEach-Object { $vault.Remove($_) }\n$vault.Add((New-Object Windows.Security.Credentials.PasswordCredential($in.resource, $in.user, $in.password)))\n"true"',
  remove: 'Find-All $in.resource | ForEach-Object { $vault.Remove($_) }\n"true"',
};

function run(action, payload) {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') return reject(new Error('Windows에서만 쓸 수 있습니다'));
    const script = `${PREAMBLE}\n${SCRIPTS[action]}`;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], { windowsHide: true });
    let out = '';
    let err = '';
    const timer = setTimeout(() => ps.kill(), 15000);
    ps.stdout.on('data', (d) => { out += d; });
    ps.stderr.on('data', (d) => { err += d; });
    ps.on('error', (e) => { clearTimeout(timer); reject(e); });
    ps.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(`자격 증명 관리자 오류 (${err.trim().split('\n')[0] || code})`));
      try {
        resolve(JSON.parse(out.trim() || 'null'));
      } catch {
        reject(new Error('자격 증명 관리자 응답을 읽지 못했습니다'));
      }
    });
    ps.stdin.end(JSON.stringify(payload));
  });
}

const checkResource = (r) => {
  if (!/^[\w가-힣-]{3,60}$/.test(String(r || ''))) throw new Error('잘못된 자격 증명 이름');
  return String(r);
};

/** { user, password } 또는 null */
const readCredential = (resource) => run('read', { resource: checkResource(resource) });
/** 아이디만 (설정 화면 표시용). { user } 또는 null */
const readUser = (resource) => run('user', { resource: checkResource(resource) });

async function saveCredential(resource, user, password) {
  const u = String(user || '').trim();
  const p = String(password || '');
  if (!u || u.length > 60) throw new Error('아이디를 확인해 주세요');
  if (!p || p.length > 200) throw new Error('비밀번호를 확인해 주세요');
  return run('save', { resource: checkResource(resource), user: u, password: p });
}

const removeCredential = (resource) => run('remove', { resource: checkResource(resource) });

module.exports = { readCredential, readUser, saveCredential, removeCredential };
