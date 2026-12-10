// 처음 쓰는 기기: PC에 뜬 6자리 코드를 넣으면 이 기기용 열쇠(쿠키)를 받고 비서실 화면으로 넘어간다
'use strict';

const $ = (id) => document.getElementById(id);
$('pairName').value = /iPhone/.test(navigator.userAgent) ? '아이폰' : /iPad/.test(navigator.userAgent) ? '아이패드' : /Android/.test(navigator.userAgent) ? '안드로이드' : '브라우저';

$('pairForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('pairMsg').textContent = '확인하는 중…';
  try {
    const res = await fetch('/api/pair', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-office': '1' },
      body: JSON.stringify({ code: $('pairCode').value, name: $('pairName').value }),
      credentials: 'same-origin',
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      $('pairMsg').textContent = body.error || '연결하지 못했습니다';
      return;
    }
    location.replace('/');
  } catch {
    $('pairMsg').textContent = 'PC에 닿지 못했습니다. Tailscale이 켜져 있는지 확인해 주세요.';
  }
});
