// 피클처럼 443번만 쓸 수 있는 비서 앱의 전용 주소를 비서실이 직접 켜고 지킨다.
// - 연결 도구(talk-tools/standard-funnel.cjs)를 창 없이 자식 프로세스로 띄우고, 꺼지면 다시 켠다.
// - 전용 기기를 등록한 PC에서만 켠다. 등록은 도구의 --login으로 한다.
// - 상태가 바뀔 때마다 이유를 기록 파일에 남긴다. 대화 내용과 키는 적지 않는다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const childProcess = require('node:child_process');

const SLOW = 60000;
const LOG_LIMIT = 100 * 1024;

class TalkDevice {
  /** @param {{ profile: string, folder: string, script: string, spawn?: Function, onState?: () => void }} opts */
  constructor(opts) {
    this.opts = opts;
    this.child = null;
    this.timer = null;
    this.tries = 0;
    this.state = ''; // '' 등록 전이거나 모름, 'starting' 잇는 중, 'online' 연결됨
    this.last = '';
    this.other = false; // 예전 방식으로 켠 도구가 따로 실행 중
    this.closed = false;
  }

  registered() {
    try {
      const { pickleDevice } = JSON.parse(fs.readFileSync(path.join(this.opts.profile, 'relay.json'), 'utf8'));
      return typeof pickleDevice === 'string' && !!pickleDevice && fs.existsSync(path.join(this.opts.folder, 'tailscaled.state'));
    } catch {
      return false;
    }
  }

  start(delay = 0) {
    if (this.closed || this.child || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.open();
    }, delay);
  }

  open() {
    if (this.closed || this.child) return;
    // 나중에 등록해도 비서실을 다시 켤 필요가 없게 계속 살핀다.
    if (!this.registered()) {
      this.set('', '');
      this.start(SLOW);
      return;
    }
    const since = Date.now();
    let ended = false;
    const end = (why) => {
      if (ended) return;
      ended = true;
      this.child = null;
      if (this.closed) return;
      if (Date.now() - since >= SLOW) this.tries = 0;
      const delay = Math.min(SLOW, 5000 * 2 ** Math.min(this.tries++, 4));
      // 예전 방식으로 켠 도구가 이미 있으면 그것이 꺼질 때까지 기다렸다가 이어받는다.
      if (this.other) this.set('', '다른 창에서 켠 연결 도구가 실행 중');
      else this.set('starting', `연결 도구가 꺼져 다시 켬 (${why})`);
      this.start(delay);
    };
    let child;
    try {
      child = (this.opts.spawn || childProcess.spawn)(process.execPath, [this.opts.script], {
        cwd: this.opts.folder,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        windowsHide: true,
      });
    } catch (err) {
      end(err.code || '실행 실패');
      return;
    }
    this.child = child;
    // 다른 도구가 지키는 동안에는 이어받을 때까지 상태를 바꾸지 않는다.
    if (!this.state && !this.other) this.set('starting', '연결 도구 켬');
    child.on('message', (m) => {
      if (this.closed || ended || !m) return;
      this.other = m.state === 'other';
      if (m.state === 'online' || m.state === 'starting') this.set(m.state, String(m.reason || ''));
    });
    child.on('error', (err) => end(err.code || '실행 실패'));
    child.on('exit', (code, signal) => end(signal || `종료 코드 ${code}`));
  }

  set(state, reason) {
    const line = `${state}|${reason}`;
    if (line === this.last) return;
    this.last = line;
    const changed = state !== this.state;
    this.state = state;
    if (state || reason) this.log(`${{ online: '연결됨', starting: '잇는 중' }[state] || '쉼'}${reason ? ` · ${reason}` : ''}`);
    if (changed && this.opts.onState) this.opts.onState();
  }

  log(text) {
    const file = path.join(this.opts.profile, '피클연결기록.txt');
    try {
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size || 0;
      const line = `${new Date().toLocaleString('sv')} ${text}\n`;
      if (size > LOG_LIMIT) fs.writeFileSync(file, line);
      else fs.appendFileSync(file, line);
    } catch {
      // 기록을 못 남겨도 연결은 계속한다
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timer);
    // 도구가 끝나면 도구가 연 주소도 Windows가 함께 닫는다.
    if (this.child) this.child.kill();
    this.child = null;
  }
}

module.exports = { TalkDevice };
