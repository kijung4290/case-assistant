// 화면 검사: 잠금·진행 중 비서 바꾸기·낱말 연결
const path = require('path');
const { hashPassword } = require(path.join(__dirname, '..', '..', 'electron', 'app-lock.cjs'));
const check = require('./check.cjs');
exports.settings = { lock: { enabled: true, ...hashPassword('test1234') } };
exports.onRun = (run, qa) => { run.sid = '22222222-2222-4222-8222-222222222222'; run.say({ kind: 'session', sessionId: run.sid }); run.say({ kind: 'tool', id: 'x', label: '일하기' }); if (qa.auto) setTimeout(() => { run.say({ kind: 'text', text: '했습니다' }); run.end(true); }, 60); };
exports.test = async ({ js, until, sleep, qa, win, app }) => {
  await js(`$('lockInput').value='test1234'; $('lockForm').requestSubmit();`);
  check('비밀번호로 열림', await until(`!state.locked && state.skills.length`));
  // 1) 실적 창을 연 채 최소화 → 잠금 화면 위로 이름이 보이면 안 됨
  win.webContents.send('perf:saved', { status: 'saved', at: '10:00', values: { date: '2027-01-01', participant: '가상인물' } });
  await until(`!$('savedBar').hidden`); await js(`$('savedOpen').click()`);
  win.emit('minimize'); await until(`state.locked`); await sleep(100);
  check('잠기면 실적 창이 닫힘', !(await js(`return $('saved').open`)));
  check('잠기면 뒤 화면을 누를 수 없음(inert)', await js(`const m=document.querySelector('main.chat'); return m.inert===true`));
  await js(`if($('saved').open) $('saved').close(); $('lockInput').value='test1234'; $('lockForm').requestSubmit();`); await until(`!state.locked`); await sleep(300);
  // 2) 진행 중 다른 비서를 누른 뒤에도 화면과 본체의 대화창이 같아야 함
  await js(`document.querySelector('.skill[data-name="vehicle-log"]').click()`); await until(`state.agent==='vehicle-log'`); await sleep(200);
  await js(`$('input').value='일 시작'; $('composer').requestSubmit();`); await until(`state.busy`); await sleep(200);
  await js(`document.querySelector('.skill[data-name="calendar-entry"]').click()`); await sleep(250);
  const a = await js(`return { screen: state.agent, main: (await window.office.listChats()).agent }`);
  check('진행 중 비서를 눌러도 대화창 표시가 어긋나지 않음', a.screen === a.main, JSON.stringify(a));
  qa.runs[qa.runs.length - 1].end(true); await until(`!state.busy`); await sleep(200);
  await js(`document.querySelector('.skill[data-name="calendar-entry"]').click()`); await sleep(400);
  const b = await js(`return { screen: state.agent, main: (await window.office.listChats()).agent }`);
  check('끝난 뒤 그 비서로 실제로 옮겨짐', b.main === 'calendar-entry', JSON.stringify(b));
  // 3) 새 문서 알림이 떠 있어도 첫 요청은 맞는 비서로 연결
  await js(`document.querySelector('.skill[data-name=""]').click()`); await until(`state.agent===null`); await sleep(200);
  require('fs').writeFileSync(path.join(qa.office, 'output', '시험문서.md'), '시험');
  check('새 문서 알림', await until(`document.querySelector('.doc-line')`, 5000));
  await js(`window.__idle=[]; window.office.onEvent((e)=>window.__idle.push(e.kind)); $('input').value='차량일지 넣어줘'; $('composer').requestSubmit();`); await sleep(500);
  const c = await js(`return { agent: state.agent, kinds: window.__idle }`);
  check('알림이 있어도 차량이로 연결', c.agent === 'vehicle-log', JSON.stringify(c.agent));
  const cut = c.kinds.indexOf('user_message');
  check('보내기 전에 끝남 신호(idle)가 먼저 나오지 않음', cut > 0 && !c.kinds.slice(0, cut).includes('idle'), JSON.stringify(c.kinds));
  check('예상 못 한 오류 없음', !qa.uncaught);
};
