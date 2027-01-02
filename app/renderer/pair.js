// 처음 쓰는 기기: PC에 뜬 6자리 코드를 넣으면 이 기기용 열쇠(쿠키)를 받고 비서실 화면으로 넘어간다
'use strict';

const $ = (id) => document.getElementById(id);
$('pairName').value = /iPhone/.test(navigator.userAgent) ? '아이폰' : /iPad/.test(navigator.userAgent) ? '아이패드' : /Android/.test(navigator.userAgent) ? '안드로이드' : '브라우저';

// 이미 승인한 기기면 코드 없이 들어간다. PC가 잠깐 답하지 못해 이 화면이 뜬 경우도 여기서 풀린다
let entering = false;
async function enterIfKnown() {
  if (entering || document.hidden) return;
  const known = await fetch('/api/paired', { credentials: 'same-origin' }).then((r) => r.ok, () => false);
  if (!known || entering) return;
  entering = true;
  location.replace('/');
}
enterIfKnown();
setInterval(enterIfKnown, 5000);
document.addEventListener('visibilitychange', enterIfKnown);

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
    entering = true;
    location.replace('/');
  } catch {
    $('pairMsg').textContent = 'PC에 닿지 못했습니다. Tailscale이 켜져 있는지 확인해 주세요.';
  }
});
