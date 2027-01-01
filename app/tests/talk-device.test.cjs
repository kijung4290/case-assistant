'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TalkDevice } = require('../electron/talk-device.cjs');

const asar = path.join(__dirname, '..');

function setup(t, { registered = true, spawn } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'talk-device-'));
  const relay = path.join(folder, 'relay.json');
  const register = () => fs.writeFileSync(relay, JSON.stringify({ endpoint: 'https://pc.example.ts.net:10000', pickleDevice: 'dev1' }));
  fs.writeFileSync(path.join(folder, 'tailscaled.state'), '');
  if (registered) register();
  const children = [];
  const states = [];
  const device = new TalkDevice({
    profile: folder, folder, script: 'tool.cjs',
    onState: () => states.push(device.state),
    spawn: spawn || ((exe, args, options) => {
      const child = new EventEmitter();
      Object.assign(child, { exe, args, options, killed: false, kill() { this.killed = true; } });
      children.push(child);
      return child;
    }),
  });
  const log = () => { try { return fs.readFileSync(path.join(folder, '피클연결기록.txt'), 'utf8'); } catch { return ''; } };
  t.after(() => {
    device.close();
    for (const name of fs.readdirSync(folder)) fs.unlinkSync(path.join(folder, name));
    fs.rmdirSync(folder);
  });
  return { device, children, states, log, register, tick: (ms) => t.mock.timers.tick(ms) };
}

test('피클 연결: 창 없이 켜고 상태를 알림', (t) => {
  const { device, children, states, log, tick } = setup(t);
  device.start(3000);
  device.start(3000);
  tick(3000);
  assert.equal(children.length, 1);
  assert.equal(children[0].options.windowsHide, true);
  assert.equal(children[0].options.env.ELECTRON_RUN_AS_NODE, '1');
  children[0].emit('message', { state: 'online' });
  assert.deepEqual(states, ['starting', 'online']);
  assert.match(log(), /연결됨/);
});

test('피클 연결: 도구가 꺼지면 다시 켜고, 계속 꺼지면 간격을 늘림', (t) => {
  const { device, children, log, tick } = setup(t);
  device.start();
  tick(0);
  children[0].emit('message', { state: 'online' });
  tick(600000);
  children[0].emit('exit', null, 'SIGTERM');
  children[0].emit('error', new Error('늦게 온 오류'));
  assert.equal(device.state, 'starting');
  assert.match(log(), /다시 켬 \(SIGTERM\)/);
  tick(5000);
  assert.equal(children.length, 2);
  children[1].emit('exit', 1);
  tick(5000);
  assert.equal(children.length, 2);
  tick(5000);
  assert.equal(children.length, 3);
  for (let i = 3; i < 12; i++) {
    children.at(-1).emit('exit', 1);
    tick(60000);
    assert.equal(children.length, i + 1); // 아무리 실패해도 1분마다는 다시 시도한다
  }
});

test('피클 연결: 실행 자체가 실패해도 다시 시도', (t) => {
  let calls = 0;
  const { device, log, tick } = setup(t, { spawn: () => { calls++; throw Object.assign(new Error('x'), { code: 'EPERM' }); } });
  device.start();
  tick(0);
  tick(5000);
  assert.equal(calls, 2);
  assert.match(log(), /EPERM/);
});

test('피클 연결: 등록 전에는 켜지 않고, 등록하면 1분 안에 켬', (t) => {
  const { device, children, log, register, tick } = setup(t, { registered: false });
  device.start();
  tick(0);
  tick(60000);
  assert.equal(children.length, 0);
  assert.equal(log(), '');
  register();
  tick(60000);
  assert.equal(children.length, 1);
});

test('피클 연결: 예전 창이 실행 중이면 기다렸다가 이어받음', (t) => {
  const { device, children, states, log, tick } = setup(t);
  device.start();
  tick(0);
  for (let i = 0; i < 20; i++) {
    children[i].emit('message', { state: 'other' });
    children[i].emit('exit', 0);
    tick(60000);
  }
  assert.deepEqual(states, ['starting', '']); // 기다리는 동안 화면과 기록이 반복해서 바뀌지 않는다
  assert.equal(log().trim().split('\n').length, 2);
  children.at(-1).emit('message', { state: 'online' });
  assert.deepEqual(states, ['starting', '', 'online']);
});

test('피클 연결: 비서실을 끝내면 도구도 끝내고 다시 켜지 않음', (t) => {
  const { device, children, tick } = setup(t);
  device.start();
  tick(0);
  device.close();
  assert.equal(children[0].killed, true);
  children[0].emit('exit', null, 'SIGTERM');
  tick(120000);
  assert.equal(children.length, 1);
});

test('피클 연결: 설치판에 연결 도구가 들어감', () => {
  const { build } = require('../package.json');
  const tools = build.extraResources.find((r) => r.to === 'talk-tools');
  assert.deepEqual(tools.filter, ['standard-funnel.cjs']);
  assert.ok(fs.existsSync(path.join(asar, tools.from, 'standard-funnel.cjs')));
  assert.match(fs.readFileSync(path.join(asar, 'electron', 'main.cjs'), 'utf8'), /resourcesPath, 'talk-tools', 'standard-funnel\.cjs'/);
});
