// 화면 검사: 시작 도중 멈춤, 중단된 작업 표시
const check = require('./check.cjs');
exports.settings = { ai: { provider: 'openrouter', model: 'a/b' } };
exports.onRun = (run) => { run.say({ kind: 'tool', id: 'x', label: '오래 걸리는 일' }); };
exports.test = async ({ js, until, sleep, qa }) => {
  qa.key = 'sk-test-000000000000'; qa.keyDelay = 700;
  await js(`$('input').value='안녕'; $('composer').requestSubmit();`); await sleep(150);
  await js(`$('stop').click()`); await sleep(1500);
  check('키를 읽는 동안 멈추면 입력창이 다시 열림', !(await js(`return state.busy`)), `실행 ${qa.runs.length}개`);
  await js(`setBusy(false); $('input').value='다시'; $('composer').requestSubmit();`); await until(`document.querySelector('.activity')`); await sleep(100);
  await js(`$('stop').click()`); await until(`!state.busy`); await sleep(150);
  check('멈춘 뒤 모래시계가 남지 않음', !(await js(`return $('messages').textContent.includes('⏳')`)));
  check('예상 못 한 오류 없음', !qa.uncaught);
};
