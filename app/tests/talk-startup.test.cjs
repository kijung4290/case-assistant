'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TalkTab } = require('../electron/talk-tab.cjs');

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'talk-boot-'));
  fs.mkdirSync(path.join(profile, '기록'));
  fs.writeFileSync(path.join(profile, '기록', 'talk.sqlite'), '');
  const endpoint = 'https://pc.example.ts.net:10000';
  fs.writeFileSync(path.join(profile, 'relay.json'), JSON.stringify({ endpoint }));
  let reads = 0, resumed = 0, opened = 0;
  const tab = new TalkTab({
    profile, isLocked: () => true, findPii: async () => () => [],
    load: async () => ({
      openHost: async ({ fixed }) => {
        assert.equal(fixed.endpoint, endpoint);
        if (++reads < 3) throw new Error('기록 폴더 준비 중');
        opened++;
        return { resume() { resumed++; }, close() {} };
      },
    }),
  });
  t.after(() => {
    tab.close();
    if (fs.existsSync(path.join(profile, 'relay.json'))) fs.unlinkSync(path.join(profile, 'relay.json'));
    fs.unlinkSync(path.join(profile, '기록', 'talk.sqlite'));
    fs.rmdirSync(path.join(profile, '기록'));
    fs.rmdirSync(profile);
  });
  const tick = async ms => {
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
  return { tab, tick, counts: () => [reads, opened, resumed] };
}

test('비서톡 자동 시작: 주소 미등록 PC에서는 연결하지 않음', async t => {
  const { tab, tick, counts } = setup(t);
  fs.unlinkSync(path.join(tab.opts.profile, 'relay.json'));
  tab.scheduleAutoStart();
  await tick(3000);
  await tick(60000);
  assert.deepEqual(counts(), [0, 0, 0]);
});

test('비서톡 자동 시작: 로그인 직후 기록 폴더가 늦게 준비돼도 잠긴 채 한 번만 복구', async t => {
  const { tab, tick, counts } = setup(t);
  tab.scheduleAutoStart();
  tab.scheduleAutoStart();
  await tick(3000);
  assert.deepEqual(counts(), [1, 0, 0]);
  await tick(6000);
  assert.deepEqual(counts(), [2, 0, 0]);
  await tick(12000);
  assert.deepEqual(counts(), [3, 1, 1]);
  assert.equal(tab.view, null);
  tab.scheduleAutoStart();
  await tick(60000);
  assert.deepEqual(counts(), [3, 1, 1]);
});

test('비서톡 자동 시작: 재시도 대기 중 앱을 닫으면 중단', async t => {
  const { tab, tick, counts } = setup(t);
  tab.scheduleAutoStart();
  await tick(3000);
  tab.close();
  await tick(60000);
  assert.deepEqual(counts(), [1, 0, 0]);
});

test('비서톡 자동 시작: 탭을 먼저 열면 대기하던 재시도는 취소', async t => {
  const { tab, tick, counts } = setup(t);
  tab.scheduleAutoStart();
  await tick(3000);
  await tick(6000);
  await tab.start();
  await tick(60000);
  assert.deepEqual(counts(), [3, 1, 1]);
});
