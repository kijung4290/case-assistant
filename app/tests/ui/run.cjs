// npm run test:ui [이름…]: 화면 검사. 숨긴 창으로 뜨고 실제 계정·연결은 쓰지 않는다. 셋씩 함께 돌린다.
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const electron = require('electron');

const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(__dirname).map((f) => path.basename(f, '.cjs')).filter((n) => !['run', 'harness', 'check'].includes(n));
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
// fs.rmSync(recursive)는 Node 23에서 한글 이름을 지우지 못해 하나씩 지운다
function wipe(dir) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) wipe(p);
    else fs.unlinkSync(p);
  }
  fs.rmdirSync(dir);
}
const one = (name) => new Promise((done) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-office-'));
  const child = spawn(electron, [path.join(__dirname, 'harness.cjs')], { env: { ...env, QA_PROFILE: profile, QA_SCENARIO: path.join(__dirname, `${name}.cjs`) }, windowsHide: true });
  let text = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d; });
  child.on('close', (code) => {
    const lines = text.split(/\r?\n/).filter((l) => (code ? l.trim() : /^ {2}(통과|실패)/.test(l)) && !/deprecated/.test(l));
    console.log(`${code ? '실패' : '통과'} ${name}\n${lines.join('\n')}`);
    try {
      wipe(profile);
    } catch {
      // 아직 잡고 있는 파일이 있으면 Windows 임시 폴더 정리에 맡긴다
    }
    done(!code);
  });
});
(async () => {
  const results = [];
  for (let i = 0; i < names.length; i += 3) results.push(...await Promise.all(names.slice(i, i + 3).map(one)));
  process.exitCode = results.every(Boolean) ? 0 : 1;
})();
