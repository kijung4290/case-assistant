// 바탕화면 캐릭터: 클릭 → 비서실 열기, 끌기 → 옮기기, 우클릭 → 메뉴.
// 창의 투명한 부분은 마우스를 통과시키고(뒤 바탕화면 클릭 가능), 캐릭터·말풍선 위에서만 마우스를 받는다.
'use strict';

const $ = (id) => document.getElementById(id);
const view = { agent: undefined, glassesKey: '', busy: false, moving: false, dir: 1, bubble: '' };
let ignoring = true;
let bubbleTimer = null;

function render(next) {
  let spriteDirty = false;
  if (next.glasses !== undefined) {
    const key = JSON.stringify(next.glasses || {});
    if (key !== view.glassesKey) {
      view.glassesKey = key;
      setCharacterGlasses(next.glasses || {});
      spriteDirty = true;
    }
  }
  if (next.agent !== undefined && next.agent !== view.agent) {
    view.agent = next.agent;
    spriteDirty = true;
  }
  if (spriteDirty) $('spriteBox').replaceChildren(renderSprite(view.agent, 72));
  Object.assign(view, next);
  const pet = $('pet');
  pet.classList.toggle('busy', !!view.busy);
  pet.classList.toggle('moving', !view.busy && !!view.moving);
  pet.classList.toggle('idle', !view.busy && !view.moving);
  pet.classList.toggle('flip', view.dir < 0);

  if (next.bubble !== undefined) {
    clearTimeout(bubbleTimer);
    const b = $('bubble');
    b.textContent = next.bubble || '';
    if (view.busy && next.bubble) {
      const dots = document.createElement('span');
      dots.className = 'dots';
      dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
      b.appendChild(dots);
    }
    b.hidden = !next.bubble;
    // 일하는 중 말풍선은 끝날 때까지, 나머지는 잠시 뒤 사라진다
    if (next.bubble && !view.busy) bubbleTimer = setTimeout(() => { b.hidden = true; }, next.sticky ? 60000 : 7000);
  }
}

window.pet.onState(render);
render({ agent: null });

// 캐릭터·말풍선 위에서만 마우스를 받는다
function setIgnore(v) {
  if (v === ignoring) return;
  ignoring = v;
  window.pet.setIgnore(v);
}
document.addEventListener('mousemove', (e) => {
  const hit = document.elementFromPoint(e.clientX, e.clientY);
  setIgnore(!(hit && (hit.closest('#pet') || hit.closest('#bubble'))));
});
document.addEventListener('mouseleave', () => setIgnore(true));

// 누르면 끌기 시작 (조금만 움직였으면 앱이 '클릭'으로 보고 비서실을 연다)
$('pet').addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  window.pet.drag('start');
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) window.pet.drag('end');
});
$('bubble').addEventListener('click', () => window.pet.open());
$('pet').addEventListener('contextmenu', (e) => {
  e.preventDefault();
  window.pet.menu();
});
