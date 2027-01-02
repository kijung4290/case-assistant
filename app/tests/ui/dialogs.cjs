// 화면 검사: 승인 창, 확인 창, 설정 닫기 확인, 안내, 예시 붙이기, 대화 찾기
const check = require('./check.cjs');
exports.onRun = (run, qa) => { run.sid = `33333333-3333-4333-8333-${String(qa.runs.length).padStart(12, '0')}`; run.say({ kind: 'session', sessionId: run.sid }); run.say({ kind: 'text', text: '네' }); if (!qa.hold) run.end(true); };
exports.test = async ({ js, shot, until, sleep, qa, win }) => {
  const send = async (t) => { await js(`$('input').value=${JSON.stringify(t)}; $('composer').requestSubmit();`); };
  // 승인 창
  const req = (id, input) => win.webContents.send('approval:request', { id, kind: 'tool', toolName: 'mcp__claude_ai_Google_Calendar__create_event', label: '일정 등록·수정', summary: JSON.stringify(input, null, 2) });
  req('a1', { summary: '사례회의', startTime: '2027-01-05T10:00:00', endTime: '2027-01-05T11:00:00', attendees: [{ email: 'x@example.com' }], location: '<b>3층</b>' });
  req('a2', { summary: '둘째' });
  await until(`$('approval').open`); await sleep(150); await shot('30-approval');
  const ap = await js(`return { rows: [...document.querySelectorAll('#approvalBody .kv tr')].map(r=>r.textContent), foot: $('approvalFoot').textContent, focus: document.activeElement.id, b: !!document.querySelector('#approvalBody .kv b') }`);
  check('승인 창이 모든 값을 표로', ap.rows.length === 5 && ap.rows[0] === '제목사례회의' && ap.rows[4].includes('<b>3층</b>') && !ap.b, JSON.stringify(ap.rows));
  check('남은 건수·시간 안내, 처음 초점은 거절', ap.foot.includes('1건 더') && ap.focus === 'approvalDeny', ap.foot);
  await js(`$('approvalDeny').click()`); check('다음 승인으로 넘어감', await js(`return $('approval').open && $('approvalBody').textContent.includes('둘째')`));
  await js(`$('approvalDeny').click()`);
  // 예시: 적던 글을 지우지 않음
  await js(`$('input').value='내가 적던 글'; document.querySelector('.quick-chip').click()`);
  check('적던 글 아래에 예시를 붙임', (await js(`return $('input').value`)).startsWith('내가 적던 글\n오늘 실적'));
  await js(`$('input').value=''; const q=document.querySelectorAll('.quick-chip'); q[0].click(); q[1].click()`);
  check('예시끼리는 바꿔 끼움', (await js(`return $('input').value`)) === '이번 주 일정 정리해서 알려줘');
  // 안내는 대화에 남지 않음
  await js(`$('input').value=''; addFiles([new File(['x'],'a.webp',{type:'image/webp'})])`); await sleep(200);
  check('잘못된 사진 안내가 첫 화면을 밀어내지 않음', await js(`return !$('hero').hidden && $('toasts').textContent.includes('jpg') && $('toasts').matches(':popover-open')`));
  await shot('31-toast');
  // 대화 여러 개 → 찾기·묶음
  for (let i = 1; i <= 9; i++) { await send(`시험 대화 ${i}`); await until(`!state.busy && $('messages').textContent.includes('시험 대화 ${i}')`); if (i < 9) { await js(`$('newChat').click()`); await until(`!$('messages').childElementCount`); } }
  await sleep(1100);
  check('대화가 쌓이면 찾기 칸', await until(`!$('chatSearch').hidden`), JSON.stringify(await js(`return document.querySelectorAll('.chat-row').length`)));
  await js(`$('chatSearch').value='대화 7'; $('chatSearch').dispatchEvent(new Event('input'))`); await sleep(200);
  check('제목으로 찾기', (await js(`return [...document.querySelectorAll('.chat-title')].map(x=>x.textContent).join()`)) === '시험 대화 7');
  await js(`document.querySelector('.chat-del').click()`); await sleep(120); await shot('32-confirm');
  check('지우기 확인 창, 초점은 취소', await js(`return $('confirm').open && document.activeElement.id==='confirmNo'`));
  await js(`$('confirmNo').click()`); await sleep(150); check('취소하면 남음', (await js(`return document.querySelectorAll('.chat-row').length`)) === 1);
  await js(`document.querySelector('.chat-del').click()`); await sleep(80); await js(`$('confirmYes').click()`); const t0 = Date.now(); let left; do { await sleep(100); left = await js(`return (await window.office.listChats()).chats.length`); } while (left !== 8 && Date.now() - t0 < 8000);
  check('확인하면 지워짐', (await js(`return (await window.office.listChats()).chats.length`)) === 8);
  await js(`$('chatSearch').value=''; $('chatSearch').dispatchEvent(new Event('input'))`);
  // 진행 중 새 대화는 묻고
  qa.hold = true; await send('오래 걸리는 일'); await until(`state.busy`); await js(`$('newChat').click()`); await sleep(120);
  check('일하는 중 새 대화는 먼저 물음', await js(`return $('confirm').open && state.busy`)); await js(`$('confirmYes').click()`); await until(`!state.busy`);
  check('멈추고 새 대화', await js(`return !$('messages').childElementCount`)); qa.hold = false;
  // 설정
  await js(`await openSettings()`); await js(`$('settingsCancel').click()`); await sleep(100); check('바꾼 것이 없으면 바로 닫힘', !(await js(`return $('settings').open`)));
  await js(`await openSettings(); $('setAppName').value='새 이름'; $('settingsCancel').click()`); await sleep(100);
  check('저장 안 한 변경은 물음', await js(`return $('confirm').open && $('settings').open`)); await shot('33-unsaved');
  await js(`$('confirmNo').click()`); await sleep(80); check('계속 고치기', await js(`return $('settings').open && $('setAppName').value==='새 이름'`));
  await js(`showSettingsTab('tabConnect'); addSheetRow({ name: '이름만' }); showSettingsTab('tabBasic'); $('settingsSave').click()`); await sleep(400);
  check('오류가 난 메뉴로 이동', await js(`return !$('tabConnect').hidden && $('settingsMsg').textContent.includes('시트 주소')`), await js(`return $('settingsMsg').textContent`));
  await js(`document.querySelector('#sheetRows tr').remove(); $('settingsSave').click()`); await sleep(700);
  check('저장하고 안내', await js(`return !$('settings').open && $('toasts').textContent.includes('저장했습니다') && $('brandApp').textContent==='새 이름'`));
  check('예상 못 한 오류 없음', !qa.uncaught);
};
