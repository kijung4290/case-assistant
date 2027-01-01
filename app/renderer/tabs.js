// 창 맨 위의 [비서실] [비서톡] 탭. 비서톡 화면은 앱 본체가 이 창 위에 따로 띄운다.
'use strict';

(function () {
  const office = document.getElementById('tabOffice');
  const talk = document.getElementById('tabTalk');
  const badge = document.getElementById('talkBadge');
  const gate = document.getElementById('talkGate');
  const gateText = document.getElementById('talkGateText');
  const retry = document.getElementById('talkRetry');

  // 휴대폰에서는 같은 주소의 다른 쪽으로 옮겨 간다 (승인은 함께 쓴다)
  if (window.office.isWeb) {
    talk.addEventListener('click', () => { location.href = '/talk/dist/'; });
    return;
  }

  let state = { active: 'office', phase: 'idle', message: '', unread: 0 };
  let waiting = false; // 비서톡을 보는 동안 비서실에서 확인할 일이 생겼는지
  function draw(next) {
    if (next) state = next;
    const onTalk = state.active === 'talk';
    if (!onTalk) waiting = false;
    office.setAttribute('aria-selected', String(!onTalk));
    talk.setAttribute('aria-selected', String(onTalk));
    office.classList.toggle('needs-look', waiting);
    office.title = waiting ? '비서실에서 확인할 일이 있습니다 (Ctrl+1)' : '업무 비서 (Ctrl+1)';
    badge.hidden = !state.unread || onTalk;
    badge.textContent = state.unread > 99 ? '99+' : String(state.unread);
    gate.hidden = !onTalk || state.phase === 'ready';
    gateText.textContent = state.phase === 'failed' ? state.message : '비서톡을 여는 중입니다…';
    retry.hidden = state.phase !== 'failed';
  }
  const show = (name) => window.office.showTab(name).then(draw, (err) => draw({ active: 'office', phase: 'idle', message: err.message, unread: state.unread }));
  office.addEventListener('click', () => show('office'));
  talk.addEventListener('click', () => show('talk'));
  retry.addEventListener('click', () => show('talk'));
  window.office.onTabState(draw);
  window.office.onApproval(() => { if (state.active === 'talk') { waiting = true; draw(); } });
  window.office.onVoiceHotkey(() => { if (state.active === 'talk') show('office'); });
  draw();
})();
