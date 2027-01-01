// 화면 검사: 가장 작은 창에서도 모든 버튼을 누를 수 있다
const check = require('./check.cjs');
exports.size = { width: 760, height: 520 };
exports.onRun = (run) => {
  for (let i = 0; i < 6; i++) { run.say({ kind: 'tool', id: `t${i}`, label: `${i + 1}번째 일` }); run.say({ kind: 'tool_result', id: `t${i}`, isError: i === 2 }); }
  run.say({ kind: 'text', text: '1. 하나\n   - 안쪽\n2. 둘' });
  run.end(true);
};
const CUT = `const out=[]; for (const id of ['newChat','openSettings','openDocs','openFolder','toggleSidebar','themeToggle','attach','modelQuick','send','input']) {
  const r=$(id).getBoundingClientRect(); const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  if (!hit || !($(id)===hit || $(id).contains(hit))) out.push(id); } return out`;
exports.test = async ({ js, shot, until, sleep }) => {
  await shot('small-home');
  check('첫 화면: 가려지거나 잘린 버튼 없음', !(await js(CUT)).length, JSON.stringify(await js(CUT)));
  await js(`document.querySelector('.skill[data-name="vehicle-log"]').click()`);
  await until(`state.agent === 'vehicle-log'`);
  await sleep(150);
  check('도움말 화면: 가려지거나 잘린 버튼 없음', !(await js(CUT)).length, JSON.stringify(await js(CUT)));
  await js(`$('input').value='시험'; $('composer').requestSubmit()`);
  await until(`!state.busy && document.querySelector('.msg-assistant')`);
  await shot('small-chat');
  check('대화 화면: 가려지거나 잘린 버튼 없음', !(await js(CUT)).length, JSON.stringify(await js(CUT)));
  const work = await js(`const w=document.querySelectorAll('.work'); return { n: w.length, open: w[0].open, text: w[0].querySelector('.work-text').textContent }`);
  check('한 일은 한 묶음으로 접힘', work.n === 1 && !work.open && work.text === '작업 6단계 · 문제 1', JSON.stringify(work));
  check('하위 목록과 번호', await js(`const o=document.querySelectorAll('.msg-assistant ol'); return o.length===1 && o[0].children.length===2 && !!o[0].children[0].querySelector('ul')`));
};
