// 박주임 클레이 키트에서 이 앱에 쓰는 알림만 남겼다.
let toastTimer;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), Math.min(8000, Math.max(2000, msg.length * 90))); // 긴 안내는 읽을 만큼
}
