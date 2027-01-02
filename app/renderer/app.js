// 화면 동작. 에이전트가 보낸 글은 모두 textContent로만 넣는다(HTML로 해석하지 않음).
// 업무 버튼은 대화를 시작하지 않고 사용 방법(HELP.md)만 보여 준다. 요청은 사용자가 직접 적는다.
'use strict';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};
const cleanError = (err) => String((err && err.message) || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

// 버튼 그림 (index.html의 icon-sheet). 그림 글자(이모지)는 PC·휴대폰마다 모양이 달라 버튼에는 쓰지 않는다
const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.appendChild(use);
  return svg;
}

// 잠깐 떴다 사라지는 안내. 대화에 남길 필요가 없는 말은 여기에 (대화창을 더 지저분하게 하지 않게)
function toast(text, { tone = '', ms = 4500 } = {}) {
  const box = $('toasts');
  const item = el('div', `toast ${tone}`.trim(), text);
  box.appendChild(item);
  while (box.childElementCount > 3) box.firstElementChild.remove();
  // 열려 있는 설정·확인 창보다 위에 보이게 맨 위 층으로 다시 올린다
  if (box.showPopover) {
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  setTimeout(() => {
    item.remove();
    if (!box.childElementCount && box.hidePopover && box.matches(':popover-open')) box.hidePopover();
  }, ms);
}

/** 앱 모양의 확인 창. 확인을 누르면 true */
function askConfirm({ title, body = '', ok = '확인', cancel = '취소' }) {
  const d = $('confirm');
  if (d.open) return Promise.resolve(false);
  $('confirmTitle').textContent = title;
  $('confirmBody').textContent = body;
  $('confirmYes').textContent = ok;
  $('confirmNo').textContent = cancel;
  return new Promise((resolve) => {
    d.returnValue = '';
    d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true });
    d.showModal();
    $('confirmNo').focus(); // Enter를 잘못 눌러도 지워지지 않게
  });
}
$('confirmYes').addEventListener('click', () => $('confirm').close('yes'));
$('confirmNo').addEventListener('click', () => $('confirm').close(''));

// agent: 지금 고른 비서(스킬 이름). 없으면 기본 비서. 화면의 도트 캐릭터가 이걸 따라 바뀐다
const state = { busy: false, tools: new Map(), approvals: [], saved: [], skills: [], agent: null, themeMode: 'light' };

function isNearBottom() {
  const s = $('stage');
  return s.scrollHeight - s.scrollTop - s.clientHeight < 140;
}
function syncScrollBtn() {
  const btn = $('scrollBottom');
  if (!btn) return;
  const hasMsgs = $('messages').childElementCount > 0;
  btn.hidden = !hasMsgs || isNearBottom();
}
function scrollDown(force = false) {
  const s = $('stage');
  if (force || isNearBottom()) s.scrollTop = s.scrollHeight;
  syncScrollBtn();
}
$('stage').addEventListener('scroll', syncScrollBtn);
$('scrollBottom').addEventListener('click', () => scrollDown(true));

// 입력창 높이 자동 조절 (여러 줄 붙여넣기 편하게, 최대 220px)
function fitInput() {
  const ta = $('input');
  if (!ta) return;
  ta.style.height = 'auto';
  const max = 220;
  const h = Math.min(ta.scrollHeight, max);
  ta.style.height = ta.value ? `${h}px` : '';
  ta.style.overflowY = ta.scrollHeight > max ? 'auto' : 'hidden';
}
$('input').addEventListener('input', fitInput);

// 대화가 시작되면 가운데 환영 화면을 숨긴다. 대화도 도움말도 없으면 채팅창만 가운데 크게 둔다
function syncHero() {
  const talking = $('messages').childElementCount > 0;
  $('hero').hidden = talking || !$('help').hidden; // 도움말을 볼 때는 큰 캐릭터 대신 도움말만
  document.body.classList.toggle('empty', !talking && $('help').hidden);
  syncScrollBtn();
}

// 왼쪽 비서 목록 접기·펴기 (상태는 이 PC에만 기억)
function setSidebar(open) {
  document.body.classList.toggle('nav-collapsed', !open);
  $('toggleSidebar').setAttribute('aria-expanded', String(open));
  try {
    localStorage.setItem('sidebarOpen', open ? '1' : '0');
  } catch {
    // 저장 못 해도 동작에는 문제없음
  }
}
$('toggleSidebar').addEventListener('click', () => setSidebar(document.body.classList.contains('nav-collapsed')));
document.addEventListener('keydown', (e) => {
  if (state.locked) return;
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
    e.preventDefault();
    setSidebar(document.body.classList.contains('nav-collapsed'));
  } else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'n') {
    if (document.querySelector('dialog[open]')) return;
    e.preventDefault();
    $('newChat').click();
  } else if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key === ',') {
    if (window.office.isWeb || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    openSettings();
  }
});
try {
  if (localStorage.getItem('sidebarOpen') === '0') setSidebar(false);
} catch {
  // 무시
}

function copyText(text, btn) {
  const ok = () => {
    btn.textContent = '✓ 복사됨';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = '복사';
      btn.classList.remove('copied');
    }, 1600);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(ok).catch(() => {});
  }
}

function addMessage(role, text) {
  const sticky = role === 'user' || isNearBottom();
  let node;
  if (role === 'assistant') {
    node = el('div', 'msg-row');
    const avatar = el('span', 'msg-avatar');
    avatar.dataset.agent = state.agent || '';
    avatar.appendChild(renderSprite(state.agent, 30));
    node.appendChild(avatar);
    const wrap = el('div', 'msg-wrap');
    const bubble = el('div', 'msg msg-assistant');
    if (typeof renderMarkdown === 'function') renderMarkdown(bubble, text);
    else bubble.textContent = text;
    const copyBtn = el('button', 'msg-copy', '복사');
    copyBtn.type = 'button';
    copyBtn.title = '이 답변을 클립보드에 복사';
    copyBtn.addEventListener('click', () => copyText(text, copyBtn));
    wrap.append(bubble, copyBtn);
    node.appendChild(wrap);
  } else {
    node = el('div', `msg msg-${role}`, text);
  }
  $('messages').appendChild(node);
  syncHero();
  scrollDown(sticky);
  return node;
}

// 사용 방법(HELP.md)의 첫 문장 (화면 위 역할 줄). SKILL.md 설명은 AI에게 하는 말이라 쓰지 않는다
function roleOf(skill) {
  const first = parseHelp(skill.help).find((b) => b.type === 'p');
  return first ? first.text.split(/(?<=[.。])\s/)[0] : skill.label;
}

const DEFAULT_QUICK = [
  { label: '📊 오늘 실적 넣기', text: '오늘 실적 넣어줘:\n- ' },
  { label: '📆 이번 주 일정 보기', text: '이번 주 일정 정리해서 알려줘' },
  { label: '🚗 차량일지 쓰기', text: '차량일지 넣어줘:\n- ' },
  { label: '📄 주간업무일지 쓰기', text: '이번 주 주간업무일지 작성해줘' },
];

function firstExampleOf(skill) {
  if (!skill || !skill.help || typeof parseHelp !== 'function') return '';
  const hit = parseHelp(skill.help).find((b) => b.type === 'example' && b.text.trim());
  return hit ? hit.text : '';
}

function renderHeroQuick(skill) {
  const box = $('heroQuick');
  if (!box) return;
  box.textContent = '';
  if (!skill) {
    for (const q of DEFAULT_QUICK) {
      const b = el('button', 'quick-chip', q.label);
      b.type = 'button';
      b.addEventListener('click', () => useExample(q.text));
      box.appendChild(b);
    }
    return;
  }
  const ex = firstExampleOf(skill);
  if (ex) {
    const b = el('button', 'quick-chip', '⚡ 예시 바로 채우기');
    b.type = 'button';
    b.addEventListener('click', () => useExample(ex));
    box.appendChild(b);
  }
  const helpBtn = el('button', 'quick-chip', '📖 사용 방법 보기');
  helpBtn.type = 'button';
  helpBtn.addEventListener('click', () => showHelp(skill));
  box.appendChild(helpBtn);
}

/** 지금 일할 비서를 바꾼다: 위 이름표·가운데 캐릭터·생각 중 표시·답변 옆 얼굴 */
function setAgent(skill) {
  state.agent = skill ? skill.name : null;
  window.office.agentChanged(state.agent || ''); // 바탕화면 캐릭터도 같은 비서로
  const ch = characterFor(state.agent);
  $('agentAvatar').replaceChildren(renderSprite(state.agent, 30));
  $('agentName').textContent = ch.name;
  $('agentJob').textContent = skill ? skill.label : '';
  $('agentJob').hidden = !skill;
  $('agentRole').textContent = skill ? roleOf(skill) : '하고 싶은 일을 적으면 맞는 비서가 맡습니다';
  $('agentRole').title = $('agentRole').textContent;
  $('helpToggle').hidden = !skill;
  $('heroSprite').replaceChildren(renderSprite(state.agent, 120));
  $('heroTitle').textContent = skill ? `${skill.label} 담당 ${ch.name}예요` : '무엇을 도와드릴까요?';
  $('heroSub').textContent = skill
    ? '아래 사용 방법을 보고, 채팅창에 요청을 적어 주세요.'
    : '하고 싶은 일을 적으면 맞는 비서가 알아서 맡습니다.';
  renderHeroQuick(skill);
  $('thinkingAvatar').replaceChildren(renderSprite(state.agent, 22));
  document.documentElement.style.setProperty('--agent', ch.body);
  markRoom();
  updateSheetBtn();
}

$('helpToggle').addEventListener('click', () => {
  const s = skillOf(state.agent);
  if (!s) return;
  if ($('help').hidden) showHelp(s);
  else {
    $('help').hidden = true;
    syncHero();
  }
});

// ── 결과 시트 (웹앱 비서가 저장하는 구글 시트) ─────────────────────────
state.sheetLinks = {};
async function refreshSheetLinks() {
  try {
    state.sheetLinks = (await window.office.sheetLinks()) || {};
  } catch {
    state.sheetLinks = {};
  }
  updateSheetBtn();
}
function updateSheetBtn() {
  $('sheetBtn').hidden = !(state.agent && state.sheetLinks[state.agent]);
}
// 휴대폰은 누른 순간에 새 탭을 열어야 막히지 않으므로 기다리지 않고 바로 부른다
function openSheetFor(skill) {
  const opened = window.office.openSheet(skill);
  Promise.resolve(opened).then((ok) => {
    if (ok === false) addMessage('system', '결과 시트 링크가 없습니다. PC 설정 → 연결에서 그 비서 카드의 결과 시트 링크를 넣어 주세요.');
  });
}
$('sheetBtn').addEventListener('click', () => openSheetFor(state.agent));

// ── 작성한 문서 (output 폴더) ──────────────────────────────────────
const sizeText = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
// PC는 [열기](한글로 바로), 휴대폰은 [내려받기] 링크
function docAction(name) {
  const url = window.office.docUrl(name);
  if (url) {
    const a = el('a', 'btn btn-ghost btn-small', '내려받기');
    a.href = url;
    a.setAttribute('download', name);
    return a;
  }
  const b = el('button', 'btn btn-ghost btn-small', '열기');
  b.type = 'button';
  b.addEventListener('click', async () => {
    try {
      await window.office.openDoc(name);
    } catch (err) {
      toast(cleanError(err), { tone: 'bad' });
    }
  });
  return b;
}
function addDocMessage(ev) {
  const node = el('div', 'msg msg-system doc-line');
  node.appendChild(el('span', '', `📄 문서를 만들었습니다: ${ev.name} (${sizeText(ev.size || 0)})`));
  node.appendChild(docAction(ev.name));
  $('messages').appendChild(node);
  syncHero();
  scrollDown();
}
$('openDocs').addEventListener('click', async () => {
  const list = $('docList');
  list.textContent = '';
  let docs = [];
  try {
    docs = await window.office.listDocs();
  } catch (err) {
    list.appendChild(el('li', 'muted', cleanError(err)));
  }
  if (!docs.length && !list.children.length) list.appendChild(el('li', 'muted', '아직 작성한 문서가 없습니다.'));
  for (const d of docs) {
    const li = el('li', 'doc-item');
    const meta = el('span', 'doc-meta');
    meta.appendChild(el('span', 'doc-name', d.name));
    meta.appendChild(el('span', 'muted doc-sub', `${new Date(d.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · ${sizeText(d.size)}`));
    li.append(meta, docAction(d.name));
    list.appendChild(li);
  }
  $('docs').showModal();
});
$('docsClose').addEventListener('click', () => $('docs').close());
$('docsFolder').addEventListener('click', () => window.office.openOutputFolder());

function setBusy(busy) {
  state.busy = busy;
  $('send').disabled = busy;
  $('stop').hidden = !busy;
  $('modelQuick').disabled = busy || state.aiProvider !== 'subscription'; // API 연결은 설정에서만 모델을 바꾼다
  $('thinking').hidden = !busy;
  if (busy) $('thinkingText').textContent = '생각하는 중';
  if ($('agentStatusText')) $('agentStatusText').textContent = busy ? '일하는 중' : '대기 중';
  document.body.classList.toggle('busy', busy);
}

// 예시·빠른 시작을 입력창에 넣는다. 직접 적던 글이 있으면 지우지 않고 아래에 붙인다
let lastExample = '';
function useExample(text) {
  const ta = $('input');
  const mine = ta.value.trim() && ta.value !== lastExample ? `${ta.value.trimEnd()}\n` : '';
  ta.value = mine + text;
  lastExample = mine ? '' : text;
  fitInput();
  ta.focus();
  ta.setSelectionRange(ta.value.length, ta.value.length);
}

// ── 도움말 ──────────────────────────────────────────────────────
function showHelp(skill) {
  setAgent(skill);
  renderHelp($('helpBody'), skill.help, useExample);
  if (limitedSkill(skill)) $('helpBody').prepend(el('p', 'warn-line limited-note', `⚠️ ${LIMITED_TEXT}`));
  $('help').hidden = false;
  syncHero();
  $('stage').scrollTop = 0;
}

$('helpClose').addEventListener('click', () => {
  $('help').hidden = true;
  syncHero();
});

async function loadSkills() {
  const box = $('skills');
  box.textContent = '';
  state.skills = await window.office.listSkills();
  if (!state.skills.length) box.appendChild(el('p', 'muted', '업무가 없습니다. 설정에서 비서실 폴더를 확인하세요.'));
  // 전체 대화창: 요청을 보면 맞는 비서 대화창으로 알아서 넘긴다
  const all = el('button', 'skill skill-all');
  all.type = 'button';
  all.dataset.name = '';
  all.title = '전체 대화창: 요청에 맞는 비서 대화창으로 알아서 연결합니다';
  const allIcon = el('span', 'skill-icon');
  allIcon.appendChild(renderSprite(null, 26));
  all.appendChild(allIcon);
  const allText = el('span', 'skill-text');
  allText.appendChild(el('span', 'skill-label', characterFor(null).name));
  allText.appendChild(el('span', 'skill-sub', '알아서 연결'));
  all.appendChild(allText);
  all.addEventListener('click', () => goRoom(null));
  box.appendChild(all);
  for (const s of state.skills) {
    const b = el('button', 'skill');
    b.type = 'button';
    b.dataset.name = s.name;
    b.title = `${s.label} 대화창 열기`;
    const icon = el('span', 'skill-icon');
    icon.appendChild(renderSprite(s.name, 26));
    b.appendChild(icon);
    const text = el('span', 'skill-text');
    // 캐릭터 이름이 먼저, 하는 일은 옆에 흐리게 (예: 실적이 실적 입력)
    text.appendChild(el('span', 'skill-label', characterFor(s.name).name));
    text.appendChild(el('span', 'skill-sub', s.label));
    if (limitedSkill(s)) {
      b.classList.add('limited');
      b.title = LIMITED_TEXT;
      text.appendChild(el('span', 'skill-badge', 'Claude 구독 전용'));
    }
    b.appendChild(text);
    b.addEventListener('click', () => goRoom(s.name));
    box.appendChild(b);
  }
  markRoom();
}

// ── 비서별 대화창 ─────────────────────────────────────────────────
const skillOf = (name) => state.skills.find((x) => x.name === name) || null;

function markRoom() {
  for (const b of $('skills').querySelectorAll('.skill')) {
    const on = (b.dataset.name || null) === (state.agent || null);
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  }
}

// 비서를 누르면 그 비서 대화창 (이미 그 대화창이면 사용 방법을 펼침)
async function goRoom(name) {
  if ((name || null) === (state.agent || null)) {
    const s = skillOf(name);
    if (s) showHelp(s);
    return;
  }
  if (state.busy) {
    // 진행 중에는 대화창을 바꾸지 않는다. 화면의 비서만 바꾸면 다음 요청이 엉뚱한 대화로 간다
    toast(`지금 요청이 끝나면 ${characterFor(name || null).name} 대화창으로 옮길 수 있습니다.`);
    return;
  }
  try {
    await window.office.openRoom(name || '');
    focusInput();
  } catch (err) {
    toast(cleanError(err), { tone: 'bad' });
  }
}

/** 입력창으로 초점을 옮긴다. 휴대폰은 자판이 저절로 올라와 화면을 가리므로 하지 않는다 */
function focusInput() {
  if (!window.office.isWeb) $('input').focus();
}

// 앱 본체가 대화창을 바꿨을 때 (비서를 눌렀거나, 전체에서 요청을 보고 넘겼거나, 새 대화)
function enterRoom(agent, empty) {
  state.agent = agent || null;
  const s = skillOf(agent);
  setAgent(s);
  if (empty && s) showHelp(s);
  else {
    $('help').hidden = true;
    syncHero();
  }
  markRoom();
  refreshChatList();
}

// ── 최근 대화 목록 (지금 대화창의 대화만) ───────────────────────────
function shortTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' });
}

// 오늘·어제·지난 7일·그 전으로 묶는다
function chatGroup(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '그 전';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.ceil((start - d) / 86400000);
  return days <= 0 ? '오늘' : days === 1 ? '어제' : days <= 7 ? '지난 7일' : '그 전';
}

const CHAT_SEARCH_FROM = 8; // 대화가 이만큼 쌓이면 찾기 칸을 보여 준다
$('chatSearch').addEventListener('input', () => refreshChatList());

async function refreshChatList() {
  const box = $('chatList');
  let data;
  try {
    data = await window.office.listChats();
  } catch {
    return;
  }
  box.textContent = '';
  $('chatDeleteAll').hidden = !data.keep || !data.chats.length;
  $('chatSearch').hidden = !data.keep || data.chats.length < CHAT_SEARCH_FROM;
  if ($('chatSearch').hidden) $('chatSearch').value = '';
  const query = $('chatSearch').value.trim().toLowerCase();
  if (!data.keep) {
    box.appendChild(el('p', 'muted chat-empty', data.reason === 'no-encryption' ? '이 PC에서는 암호화를 쓸 수 없어 대화를 보관하지 않습니다.' : '대화를 남기지 않는 설정입니다 (설정 → 기본 → 대화 기록).'));
    return;
  }
  if (!data.chats.length) {
    box.appendChild(el('p', 'muted chat-empty', '아직 이 대화창의 대화가 없습니다.'));
    return;
  }
  const found = data.chats.filter((c) => !query || c.title.toLowerCase().includes(query));
  if (!found.length) box.appendChild(el('p', 'muted chat-empty', '맞는 대화가 없습니다.'));
  let group = '';
  for (const c of found) {
    const g = chatGroup(c.updatedAt);
    if (g !== group) {
      group = g;
      box.appendChild(el('p', 'chat-group', g));
    }
    const row = el('div', 'chat-row');
    row.classList.toggle('current', c.id === data.currentId);
    const open = el('button', 'chat-open');
    open.type = 'button';
    open.title = c.title;
    if (c.id === data.currentId) open.setAttribute('aria-current', 'true');
    open.appendChild(el('span', 'chat-title', c.title));
    open.appendChild(el('span', 'chat-time', shortTime(c.updatedAt)));
    open.addEventListener('click', async () => {
      if (c.id === data.currentId) return;
      try {
        await window.office.openChat(c.id);
        focusInput();
      } catch (err) {
        toast(cleanError(err), { tone: 'bad' });
      }
    });
    const del = el('button', 'chat-del');
    del.appendChild(icon('trash'));
    del.type = 'button';
    del.title = '이 대화 지우기';
    del.setAttribute('aria-label', `${c.title} 대화 지우기`);
    del.addEventListener('click', async () => {
      if (!(await askConfirm({ title: '이 대화를 지울까요?', body: `'${c.title}'\n지우면 되돌릴 수 없습니다.`, ok: '지우기' }))) return;
      try {
        await window.office.deleteChat(c.id);
      } catch (err) {
        toast(cleanError(err), { tone: 'bad' });
      }
    });
    row.append(open, del);
    box.appendChild(row);
  }
}

$('chatDeleteAll').addEventListener('click', async () => {
  if (!(await askConfirm({ title: '저장한 대화를 모두 지울까요?', body: '모든 비서의 대화가 지워지고 되돌릴 수 없습니다.', ok: '모두 지우기' }))) return;
  try {
    await window.office.deleteAllChats();
  } catch (err) {
    toast(cleanError(err), { tone: 'bad' });
  }
});
if (window.office.onChatsChanged) window.office.onChatsChanged(() => refreshChatList());

// ── 사진 첨부 (포토갤러리) ───────────────────────────────────────
const MAX_ATTACH = 9;
const ATTACH_MAX_BYTES = 20 * 1024 * 1024;
const ATTACH_TYPES = ['image/jpeg', 'image/png', 'image/gif'];
state.attachments = []; // { file, url }

function renderAttachments() {
  const box = $('attachments');
  box.textContent = '';
  box.hidden = !state.attachments.length;
  state.attachments.forEach((a, i) => {
    const item = el('div', 'attach-item');
    const img = el('img');
    img.src = a.url;
    img.alt = a.file.name;
    const x = el('button', 'attach-remove', '×');
    x.type = 'button';
    x.title = '빼기';
    x.setAttribute('aria-label', `${a.file.name} 빼기`);
    x.addEventListener('click', () => {
      URL.revokeObjectURL(a.url);
      state.attachments.splice(i, 1);
      renderAttachments();
    });
    item.append(img, x);
    box.appendChild(item);
  });
  if (state.attachments.length) box.appendChild(el('span', 'attach-count', `사진 ${state.attachments.length}/${MAX_ATTACH}장`));
}

function addFiles(list) {
  const files = Array.from(list || []).filter((f) => f && f.type && f.type.startsWith('image/'));
  const bad = files.filter((f) => !ATTACH_TYPES.includes(f.type));
  const big = files.filter((f) => f.size > ATTACH_MAX_BYTES);
  const ok = files.filter((f) => ATTACH_TYPES.includes(f.type) && f.size <= ATTACH_MAX_BYTES);
  const room = MAX_ATTACH - state.attachments.length;
  if (bad.length) toast(`jpg·png·gif 사진만 첨부할 수 있습니다 (${bad.map((f) => f.name).join(', ')})`);
  if (big.length) toast('20MB가 넘는 사진은 뺐습니다.');
  if (ok.length > room) toast(`사진은 ${MAX_ATTACH}장까지입니다. ${ok.length - Math.max(0, room)}장은 넣지 않았습니다.`);
  for (const file of ok.slice(0, Math.max(0, room))) state.attachments.push({ file, url: URL.createObjectURL(file) });
  renderAttachments();
}

function clearAttachments() {
  for (const a of state.attachments) URL.revokeObjectURL(a.url);
  state.attachments = [];
  renderAttachments();
}

$('attach').addEventListener('click', () => $('attachInput').click());
$('attachInput').addEventListener('change', (e) => {
  addFiles(e.target.files);
  e.target.value = '';
});
$('input').addEventListener('paste', (e) => {
  const files = Array.from(e.clipboardData ? e.clipboardData.files : []);
  if (files.length) {
    e.preventDefault();
    addFiles(files);
  }
});
for (const target of [$('composer'), $('attachments')]) {
  target.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      $('composer').classList.add('drop');
    }
  });
  target.addEventListener('dragleave', () => $('composer').classList.remove('drop'));
  target.addEventListener('drop', (e) => {
    e.preventDefault();
    $('composer').classList.remove('drop');
    addFiles(e.dataTransfer.files);
  });
}
// 창 다른 곳에 떨어뜨려도 사진이 열리며 화면이 바뀌지 않게
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// 큰 사진은 여기서 긴 변 1920px로 줄인다. 앱 본체의 축소는 휴대폰 사진의 방향 정보를 버려 세로 사진이 눕는다
// (휴대폰 웹은 web-office.js가 같은 일을 한다)
async function uprightPhoto(file) {
  const same = async () => ({ name: file.name, type: file.type, data: new Uint8Array(await file.arrayBuffer()) });
  if (window.office.isWeb || file.type === 'image/gif') return same();
  try {
    const bmp = await createImageBitmap(file);
    const scale = 1920 / Math.max(bmp.width, bmp.height);
    if (scale >= 1) return same();
    const canvas = el('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    return blob ? { name: `${file.name.replace(/\.\w+$/, '')}.jpg`, type: 'image/jpeg', data: new Uint8Array(await blob.arrayBuffer()) } : same();
  } catch {
    return same(); // 읽을 수 없는 그림은 앱 본체가 까닭을 알려 준다
  }
}
async function attachmentPayload() {
  return Promise.all(state.attachments.map((a) => uprightPhoto(a.file)));
}

async function send(text) {
  const prompt = String(text || '').trim();
  const count = state.attachments.length;
  if ((!prompt && !count) || state.busy) return;
  $('help').hidden = true; // 요청을 보내면 도움말은 접는다 (업무 버튼으로 다시 열 수 있음)
  $('input').value = '';
  fitInput();
  setBusy(true);
  try {
    if (count) {
      const images = await attachmentPayload();
      await window.office.send(prompt || '포토갤러리에 올려줘', images);
      clearAttachments();
    } else {
      await window.office.send(prompt);
    }
  } catch (err) {
    if (!$('input').value) {
      $('input').value = prompt; // 못 보냈으면 적은 글을 돌려 둔다
      fitInput();
    }
    addMessage('error', cleanError(err));
    setBusy(false);
  }
}

// ── 비서가 한 일: 도구 사용·자동 허용을 한 묶음으로 접어 둔다 (눌러서 펼침) ──
const WORK_MARK = { run: '⏳', ok: '✓', err: '⚠️', auto: '🔓', deny: '⛔', stop: '■' };
function workBox() {
  const last = $('messages').lastElementChild;
  if (last && last.classList.contains('work')) return last;
  const box = el('details', 'work');
  box.setAttribute('aria-live', 'off'); // 한 단계마다 읽어 주면 시끄럽다
  const sum = el('summary', 'work-sum');
  sum.append(el('span', 'work-mark'), el('span', 'work-text'), icon('chevron'));
  box.append(sum, el('div', 'work-list'));
  $('messages').appendChild(box);
  syncHero();
  return box;
}
function setStep(line, kind, label) {
  line.dataset.state = kind;
  line.className = `activity act-${kind}`;
  line.textContent = `${WORK_MARK[kind]} ${label}`;
  paintWork(line.closest('.work'));
}
function addStep(kind, label) {
  const sticky = isNearBottom();
  const line = el('div', 'activity');
  workBox().querySelector('.work-list').appendChild(line);
  setStep(line, kind, label);
  scrollDown(sticky);
  return line;
}
function paintWork(box) {
  const lines = [...box.querySelectorAll('.activity')];
  const count = (kind) => lines.filter((l) => l.dataset.state === kind).length;
  const running = lines.filter((l) => l.dataset.state === 'run').pop();
  const steps = lines.filter((l) => l.dataset.state !== 'auto' && l.dataset.state !== 'deny').length;
  const notes = [[count('err'), '문제'], [count('deny'), '막음'], [count('stop'), '중단']].filter(([n]) => n).map(([n, name]) => `${name} ${n}`);
  box.classList.toggle('running', !!running);
  box.classList.toggle('has-problem', count('err') + count('deny') > 0);
  box.querySelector('.work-mark').textContent = running ? '' : count('err') || count('deny') ? '⚠️' : count('stop') ? '■' : '✓';
  box.querySelector('.work-text').textContent = running
    ? running.textContent.slice(WORK_MARK.run.length + 1)
    : [steps ? `작업 ${steps}단계` : `자동 허용 ${count('auto')}건`, ...notes].join(' · ');
}
/** 끝났는데 결과를 못 받은 일은 모래시계로 두지 않는다 */
function closeSteps() {
  for (const t of state.tools.values()) if (t.line.dataset.state === 'run') setStep(t.line, 'stop', t.label);
}

function clearChatView() {
  $('messages').textContent = '';
  state.tools.clear();
  $('help').hidden = true;
  syncHero();
}

// ── 에이전트 사건 ────────────────────────────────────────────────
window.office.onEvent((ev) => {
  if (ev.kind === 'room') {
    enterRoom(ev.agent, ev.empty);
  } else if (ev.kind === 'routed') {
    const s = skillOf(ev.agent);
    if (s) addMessage('system', `↪ 요청에 맞춰 ${characterFor(s.name).name}(${s.label}) 대화창으로 옮겼습니다.`);
  } else if (ev.kind === 'user_message') {
    $('help').hidden = true;
    addMessage('user', ev.text);
    setBusy(true);
  } else if (ev.kind === 'cleared') {
    // 다른 화면(앱 창·휴대폰)에서 새 대화를 시작함
    clearChatView();
  } else if (ev.kind === 'schedule') {
    // 예약이 시작되면 새 대화로 보여 준다
    $('help').hidden = true;
    $('messages').textContent = '';
    state.tools.clear();
    addMessage('system', `⏰ 예약 실행: ${ev.name} (${ev.when})`);
    setBusy(true);
  } else if (ev.kind === 'notice') {
    const node = addMessage('system', ev.text);
    if (ev.sheetSkill && state.sheetLinks[ev.sheetSkill]) {
      const b = el('button', 'btn btn-ghost btn-small notice-action', '📗 시트 열기');
      b.type = 'button';
      b.addEventListener('click', () => openSheetFor(ev.sheetSkill));
      node.appendChild(b);
    }
  } else if (ev.kind === 'document') {
    addDocMessage(ev);
  } else if (ev.kind === 'auto_approved' || ev.kind === 'auto_denied') {
    const isAuto = ev.kind === 'auto_approved';
    addStep(isAuto ? 'auto' : 'deny', `${isAuto ? '자동 허용' : '설정에서 막음'}: ${ev.label || ev.toolName}`);
  } else if (ev.kind === 'text') addMessage('assistant', ev.text);
  else if (ev.kind === 'tool') {
    $('thinkingText').textContent = ev.label;
    state.tools.set(ev.id, { line: addStep('run', ev.label), label: ev.label });
  } else if (ev.kind === 'tool_result') {
    const t = state.tools.get(ev.id);
    if (t) setStep(t.line, ev.isError ? 'err' : 'ok', t.label);
  } else if (ev.kind === 'done') {
    closeSteps();
    if (!ev.ok) addMessage('error', ev.text || '요청을 끝내지 못했습니다.');
  } else if (ev.kind === 'idle') {
    closeSteps();
    setBusy(false);
    // 설정을 고치거나 답변을 고르는(드래그) 중이면 초점을 뺏지 않는다
    if (document.activeElement === document.body && !String(window.getSelection())) focusInput();
  }
});

// ── 저장한 실적 (사용자가 나중에 확인·수정) ──────────────────────────
const SAVED_COLUMNS = [['at', '시각'], ['status', '결과'], ['date', '날짜'], ['participant', '대상자'], ['gender', '성별'], ['care', '보호구분'], ['work', '업무구분'], ['manager', '담당자'], ['counselingType', '상담 유형'], ['notes', '비고']];

window.office.onPerfSaved((item) => {
  state.saved.push(item);
  const ok = state.saved.filter((s) => s.status === 'saved').length;
  const unknown = state.saved.length - ok;
  $('savedCount').textContent = `오늘 저장한 실적 ${ok}건${unknown ? ` · 확인 필요 ${unknown}건` : ''}`;
  $('savedBar').hidden = false;
});

function renderSaved() {
  const table = $('savedTable');
  table.textContent = '';
  const head = el('tr');
  SAVED_COLUMNS.forEach(([, label]) => head.appendChild(el('th', '', label)));
  table.appendChild(head);
  for (const item of state.saved) {
    const tr = el('tr');
    for (const [key] of SAVED_COLUMNS) {
      let v = key === 'at' ? item.at : key === 'status' ? (item.status === 'saved' ? '저장됨' : '확인 필요') : (item.values || {})[key];
      tr.appendChild(el('td', key === 'status' && item.status !== 'saved' ? 'warn' : '', v || ''));
    }
    table.appendChild(tr);
  }
}

$('savedOpen').addEventListener('click', () => {
  renderSaved();
  $('saved').showModal();
});
$('savedClose').addEventListener('click', () => $('saved').close());
$('savedSheet').addEventListener('click', async () => {
  const ok = await window.office.openSheet('performance-entry');
  if (ok === false) toast('PC 설정 → 연결 → 실적 입력 카드에 결과 시트 링크를 먼저 넣어 주세요.');
});

// ── 승인 창 (삭제처럼 확인이 필요한 일만. 요청이 동시에 와도 하나씩) ──────
window.office.onApproval((req) => {
  state.approvals.push(req);
  if (state.approvals.length === 1 && !state.locked) showApproval(req);
  else paintApprovalFoot();
});

window.office.onApprovalCancelAll(() => {
  state.approvals = [];
  if ($('approval').open) $('approval').close();
});

function paintApprovalFoot() {
  const more = state.approvals.length - 1;
  $('approvalFoot').textContent = `${more > 0 ? `확인할 일이 ${more}건 더 있습니다. ` : ''}10분 안에 고르지 않으면 하지 않습니다.`;
}

// 도구에 넘기는 값의 이름 (모르는 이름은 그대로 보여 준다)
const INPUT_LABELS = {
  summary: '제목', title: '제목', description: '설명', location: '장소', start: '시작', end: '끝', startTime: '시작', endTime: '끝', attendees: '참석자',
  calendarId: '캘린더', eventId: '일정 번호', command: '실행할 명령', file_path: '파일', path: '파일', content: '내용', old_string: '바꿀 글', new_string: '새 글',
  spreadsheetId: '시트', range: '범위', values: '값', output_path: '저장할 파일', template: '양식', reason: '이유', timeZone: '시간대',
};
/** 실행할 내용 전체를 표로 (첫 단계 항목마다 한 줄, 빠뜨리는 값 없음). 표로 못 바꾸면 null */
function inputTable(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length) return null;
  const table = el('table', 'kv');
  for (const [key, value] of Object.entries(data)) {
    const tr = el('tr');
    const th = el('th', '', INPUT_LABELS[key] || key);
    th.title = key;
    tr.append(th, el('td', '', value && typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)));
    table.appendChild(tr);
  }
  return table;
}

function showApproval(req) {
  const body = $('approvalBody');
  body.textContent = '';
  if (req.kind === 'gallery_post') {
    $('approvalTitle').textContent = '홈페이지 포토갤러리에 등록할까요?';
    body.appendChild(el('p', 'muted', '복지관 홈페이지에 공개됩니다. 크롬 글쓰기 화면에 실제로 채운 내용입니다.'));
    const table = el('table', 'kv');
    for (const [k, v] of [['제목', req.title], ['사진', `${req.count}장`]]) {
      const tr = el('tr');
      tr.appendChild(el('th', '', k));
      tr.appendChild(el('td', '', v || ''));
      table.appendChild(tr);
    }
    body.appendChild(table);
    const thumbs = el('div', 'thumbs');
    for (const src of req.thumbs || []) {
      if (!/^data:image\//.test(src)) continue;
      const img = el('img');
      img.src = src;
      img.alt = '첨부 사진';
      thumbs.appendChild(img);
    }
    body.appendChild(thumbs);
    body.appendChild(el('pre', 'code gallery-body', req.body || ''));
    body.appendChild(el('p', 'warn-line', '⚠️ 얼굴이 나온 이용자의 초상권 동의를 확인하셨나요?'));
    $('approvalAllow').textContent = '등록';
    $('approvalDeny').textContent = '취소';
  } else if (req.kind === 'perf_save' || req.kind === 'record_save') {
    $('approvalTitle').textContent = req.title || '이 실적을 저장할까요?';
    body.appendChild(el('p', 'muted', '지금 웹앱 칸에 실제로 들어간 내용입니다.'));
    const table = el('table', 'kv');
    for (const [key, label] of Object.entries(req.labels || {})) {
      const tr = el('tr');
      tr.appendChild(el('th', '', label));
      tr.appendChild(el('td', '', (req.values && req.values[key]) || '(비움)'));
      table.appendChild(tr);
    }
    body.appendChild(table);
    if (req.screenshot) {
      const img = el('img', 'shot');
      img.alt = '웹앱 입력 화면';
      img.src = `data:image/png;base64,${req.screenshot}`;
      body.appendChild(img);
    }
    $('approvalAllow').textContent = '저장';
    $('approvalDeny').textContent = '건너뛰기';
  } else {
    $('approvalTitle').textContent = `확인: ${req.label || '이 작업'}`;
    body.appendChild(el('p', 'muted', '비서가 아래 내용 그대로 실행합니다.'));
    const table = inputTable(req.summary || '');
    const raw = el('pre', 'code', req.summary || '');
    if (table) {
      const wrap = el('div', 'approval-input');
      wrap.appendChild(table);
      const more = el('details', 'approval-raw');
      more.append(el('summary', '', `원문 보기 (${req.toolName})`), raw);
      body.append(wrap, more);
    } else body.append(el('p', '', `도구: ${req.toolName}`), raw);
    $('approvalAllow').textContent = '허용';
    $('approvalDeny').textContent = '거절';
  }
  paintApprovalFoot();
  if (!$('approval').open) $('approval').showModal();
  $('approvalDeny').focus(); // 적던 중에 창이 떠도 Enter로 허용되지 않게
}

if (window.office.onApprovalResolved) {
  window.office.onApprovalResolved(({ id }) => {
    const i = state.approvals.findIndex((r) => r.id === id);
    if (i < 0) return;
    state.approvals.splice(i, 1);
    paintApprovalFoot();
    if (i === 0) {
      if (state.approvals.length) showApproval(state.approvals[0]);
      else if ($('approval').open) $('approval').close();
    }
  });
}

function answerApproval(allow) {
  const req = state.approvals.shift();
  if (!req) return;
  window.office.respondApproval(req.id, allow);
  if (state.approvals.length) showApproval(state.approvals[0]);
  else $('approval').close();
}
$('approvalAllow').addEventListener('click', () => answerApproval(true));
$('approvalDeny').addEventListener('click', () => answerApproval(false));
$('approval').addEventListener('cancel', (e) => {
  e.preventDefault(); // Esc로 닫으면 거절로 본다
  answerApproval(false);
});

// ── 입력창·모델 ─────────────────────────────────────────────────
$('composer').addEventListener('submit', (e) => {
  e.preventDefault();
  send($('input').value);
});
$('input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send($('input').value);
  }
});
$('modelQuick').addEventListener('change', async () => {
  try {
    await window.office.saveSettings({ model: $('modelQuick').value });
  } catch (err) {
    toast(cleanError(err), { tone: 'bad' });
  }
});
$('stop').addEventListener('click', () => window.office.stop());
$('newChat').addEventListener('click', async () => {
  if (state.busy && !(await askConfirm({ title: '하던 일을 멈추고 새 대화를 시작할까요?', body: '이미 저장·제출한 것은 그대로 남고, 남은 일은 하지 않습니다.', ok: '멈추고 새 대화' }))) return;
  try {
    await window.office.newChat();
  } catch (err) {
    toast(cleanError(err), { tone: 'bad' });
  }
  focusInput();
});
$('openFolder').addEventListener('click', () => window.office.openOfficeFolder());

// ── 설정 ────────────────────────────────────────────────────────
document.querySelectorAll('#settings .tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#settings .tab').forEach((t) => {
      t.classList.toggle('active', t === tab);
      t.setAttribute('aria-selected', String(t === tab));
    });
    document.querySelectorAll('#settings .tab-panel').forEach((p) => { p.hidden = p.id !== tab.dataset.tab; });
    // 오른쪽 위 제목·한 줄 설명
    $('settingsTitle').textContent = tab.dataset.title || tab.textContent.trim();
    $('settingsDesc').textContent = tab.dataset.desc || '';
    document.querySelector('#settings .settings-panels').scrollTop = 0;
  });
});

function input(value, placeholder, cls) {
  const i = el('input', cls || '');
  i.type = 'text';
  i.value = value || '';
  i.placeholder = placeholder || '';
  return i;
}

function removeButton(row) {
  const b = el('button', 'btn btn-ghost btn-small', '삭제');
  b.type = 'button';
  b.addEventListener('click', () => row.remove());
  return b;
}

function skillSelect(value) {
  const sel = el('select');
  const none = el('option', '', '아무 업무나');
  none.value = '';
  sel.appendChild(none);
  for (const s of state.skills) {
    const o = el('option', '', s.label);
    o.value = s.name;
    sel.appendChild(o);
  }
  sel.value = value || '';
  return sel;
}

const SHEET_PLACEHOLDER = '시트 전체 주소 또는 ID'; // 시트를 받는 칸은 모두 같은 안내

function addSheetRow(s = {}) {
  const tr = el('tr');
  const access = el('select');
  [['read', '읽기'], ['write', '읽기·쓰기']].forEach(([v, label]) => {
    const o = el('option', '', label);
    o.value = v;
    access.appendChild(o);
  });
  access.value = s.access === 'write' ? 'write' : 'read';
  const link = input(s.id ? `https://docs.google.com/spreadsheets/d/${s.id}/edit` : '', SHEET_PLACEHOLDER);
  link.title = link.value; // 칸보다 긴 주소는 마우스를 올려 확인
  link.addEventListener('input', () => { link.title = link.value; });
  const open = el('button', 'btn btn-ghost btn-small', '열기');
  open.type = 'button';
  open.title = '저장하기 전에도 이 시트를 열어 확인할 수 있습니다';
  open.addEventListener('click', async () => {
    const typed = link.value.trim();
    const ok = typed ? await window.office.openSheet('', typed) : false; // 빈 칸이면 다른 시트가 열리지 않게 여기서 멈춘다
    $('settingsMsg').textContent = ok ? '' : '시트의 전체 주소나 ID를 먼저 넣어 주세요.';
  });
  const buttons = el('span', 'row');
  buttons.appendChild(open);
  buttons.appendChild(removeButton(tr));
  const cells = [input(s.name, '예: 상담일지'), link, input(s.tab, '예: 상담일지'), skillSelect(s.skill), input(s.purpose, '예: 상담 기록 원본'), access, buttons];
  cells.forEach((c) => { const td = el('td'); td.appendChild(c); tr.appendChild(td); });
  tr.dataset.kind = 'sheet';
  $('sheetRows').appendChild(tr);
}

function addTemplateRow(t = {}) {
  const tr = el('tr');
  const file = input(t.source, '찾기를 눌러 고르세요', 'file-path');
  file.readOnly = true;
  const pick = el('button', 'btn btn-ghost btn-small', '찾기');
  pick.type = 'button';
  pick.addEventListener('click', async () => {
    const p = await window.office.pickTemplate();
    if (p) file.value = p;
  });
  const fileCell = el('span', 'row');
  fileCell.appendChild(file);
  fileCell.appendChild(pick);
  const skill = el('select');
  const none = el('option', '', '아무 업무나');
  none.value = '';
  skill.appendChild(none);
  for (const s of state.skills) {
    const o = el('option', '', s.label);
    o.value = s.name;
    skill.appendChild(o);
  }
  skill.value = t.skill || '';
  const cells = [input(t.name, '예: 주간업무일지'), fileCell, skill, input(t.purpose, '예: 매주 금요일 제출'), removeButton(tr)];
  cells.forEach((c) => { const td = el('td'); td.appendChild(c); tr.appendChild(td); });
  $('templateRows').appendChild(tr);
}

// ── 연결 → 웹앱: app.json에 webapp을 적은 비서마다 카드 하나 (링크 + 연결 확인 + 비서별 추가 칸) ──
function renderWebappCards(webapps) {
  const box = $('webappCards');
  // 다시 열 때 카드를 새로 만들므로, 비서별 추가 칸을 먼저 원래 자리로 되돌린다
  document.querySelectorAll('.webapp-extra').forEach((x) => { x.hidden = true; $('tabConnect').appendChild(x); });
  box.textContent = '';
  for (const s of state.skills.filter((k) => k.webapp)) {
    const card = el('div', 'conn-card');
    card.dataset.skill = s.name;
    const head = el('div', 'conn-card-head');
    head.appendChild(el('span', 'conn-card-title', `${s.icon} ${s.label}`));
    const badge = el('span', 'conn-state');
    head.appendChild(badge);
    card.appendChild(head);
    if (s.webapp.hint) card.appendChild(el('p', 'muted conn-hint', s.webapp.hint));
    const row = el('div', 'row');
    const url = el('input', 'webapp-url');
    url.type = 'url';
    url.placeholder = 'https://script.google.com/…/exec';
    const saved = webapps[s.name] || {};
    url.value = typeof saved === 'string' ? saved : saved.url || '';
    url.setAttribute('aria-label', `${s.webapp.label} 링크`);
    const check = el('button', 'btn btn-ghost btn-small', '연결 확인');
    check.type = 'button';
    row.appendChild(el('span', 'conn-label', '웹앱'));
    row.appendChild(url);
    row.appendChild(check);
    card.appendChild(row);
    const msg = el('p', 'muted conn-msg');
    msg.setAttribute('aria-live', 'polite');
    card.appendChild(msg);
    // 결과 시트: 웹앱이 저장하는 구글 시트. 잘못 들어간 건을 사람이 고치러 갈 때 연다
    const sheetRow = el('div', 'row');
    const sheet = el('input', 'webapp-sheet');
    sheet.type = 'text'; // ID만 넣을 수도 있어 url 칸이 아니다
    sheet.placeholder = SHEET_PLACEHOLDER;
    sheet.value = (saved && saved.sheet) || '';
    sheet.setAttribute('aria-label', `${s.label} 결과 시트 전체 주소 또는 ID`);
    const openSheet = el('button', 'btn btn-ghost btn-small', '시트 열기');
    openSheet.type = 'button';
    openSheet.addEventListener('click', async () => {
      const ok = await window.office.openSheet(s.name, sheet.value.trim());
      msg.textContent = ok ? '' : '결과 시트의 전체 주소나 ID를 먼저 넣어 주세요.';
    });
    sheetRow.appendChild(el('span', 'conn-label', '결과 시트'));
    sheetRow.appendChild(sheet);
    sheetRow.appendChild(openSheet);
    card.appendChild(sheetRow);
    const extra = document.querySelector(`.webapp-extra[data-for="${s.name}"]`);
    if (extra) {
      extra.hidden = false;
      card.appendChild(extra);
    }
    // 표시: 링크 없음(경고) · 링크 있음 · 연결 확인 결과(✅ / ⚠️)
    const paint = (checked) => {
      const has = !!url.value.trim();
      let tone = has ? '' : 'warn';
      if (checked === true) tone = 'ok';
      if (checked === false) tone = 'warn';
      badge.textContent = { ok: '✅ 연결됨', warn: has ? '⚠️ 확인 필요' : '⚠️ 링크 없음' }[tone] || '링크 있음';
      badge.className = `conn-state ${tone}`.trim();
      updateConnectBadge();
    };
    url.addEventListener('input', () => { msg.textContent = ''; paint(); });
    check.addEventListener('click', async () => {
      msg.textContent = '확인하는 중… (최대 30초)';
      check.disabled = true;
      try {
        const r = await window.office.webappCheck(s.name, url.value);
        msg.textContent = r.text;
        paint(!!r.ok);
        if (Array.isArray(r.vehicles)) fillVehicleList(r.vehicles);
      } catch (err) {
        msg.textContent = cleanError(err);
      } finally {
        check.disabled = false;
      }
    });
    box.appendChild(card);
    paint();
  }
  if (!box.children.length) box.appendChild(el('p', 'muted', '웹앱을 쓰는 비서가 아직 없습니다.'));
}

function collectWebapps() {
  const out = {};
  $('webappCards').querySelectorAll('.conn-card').forEach((c) => {
    out[c.dataset.skill] = { url: c.querySelector('.webapp-url').value.trim(), sheet: c.querySelector('.webapp-sheet').value.trim() };
  });
  return out;
}

// 링크가 빈 웹앱이 있으면 왼쪽 '연결' 메뉴에 ! 표시
function updateConnectBadge() {
  $('connectBadge').hidden = !Array.from($('webappCards').querySelectorAll('.webapp-url')).some((i) => !i.value.trim());
}

function fillVehicleList(vehicles) {
  const list = $('vehicleCarList');
  list.textContent = '';
  for (const v of vehicles) {
    const o = el('option');
    o.value = v;
    list.appendChild(o);
  }
}

// 이름이나 대상(시트 주소·파일)을 하나라도 적은 줄만 저장한다 (빈 줄은 버림)
function collectRows(tbodyId, mapRow) {
  return Array.from($(tbodyId).querySelectorAll('tr')).map((tr) => mapRow(tr.querySelectorAll('input, select'))).filter(Boolean);
}

// 예약 실행 ─ 한 예약 = 카드 하나 (이름·요일·시각·모델·켜기 + 요청 문장)
const DAY_CODES = [['MON', '월'], ['TUE', '화'], ['WED', '수'], ['THU', '목'], ['FRI', '금'], ['SAT', '토'], ['SUN', '일']];
const WEEKLY_PRESET = {
  name: '주간업무일지',
  days: ['FRI'],
  time: '16:00',
  model: '',
  enabled: true,
  prompt: 'form-fill 스킬로 이번 주 주간업무일지를 써줘. 예약 실행이라 내가 내용을 주지 않으니, 구글 캘린더의 이번 주 일정으로 "이번 주 한 일"을, 다음 주 일정으로 "다음 주 계획"을 채우고, 특이사항은 비워 둬. 질문하지 말고 끝까지 진행한 뒤 저장한 파일 경로를 알려줘.',
};

function addScheduleRow(s = {}) {
  const card = el('div', 'schedule-card');
  card.dataset.id = s.id || '';
  const top = el('div', 'schedule-top');
  const name = input(s.name, '예약 이름 (예: 주간업무일지)', 'sch-name');
  const days = el('span', 'sch-days');
  for (const [code, label] of DAY_CODES) {
    const lab = el('label', 'day');
    const cb = el('input');
    cb.type = 'checkbox';
    cb.value = code;
    cb.checked = Array.isArray(s.days) && s.days.includes(code);
    lab.appendChild(cb);
    lab.appendChild(document.createTextNode(label));
    days.appendChild(lab);
  }
  const time = el('input', 'sch-time');
  time.type = 'time';
  time.value = s.time || '16:00';
  const model = el('select', 'sch-model');
  [['', '모델: 기본'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']].forEach(([v, label]) => {
    const o = el('option', '', label);
    o.value = v;
    model.appendChild(o);
  });
  model.value = s.model || '';
  const onLabel = el('label', 'day');
  const on = el('input', 'sch-on');
  on.type = 'checkbox';
  on.checked = s.enabled !== false;
  onLabel.appendChild(on);
  onLabel.appendChild(document.createTextNode('켜기'));
  const now = el('button', 'btn btn-ghost btn-small', '지금 실행');
  now.type = 'button';
  now.title = '저장된 예약을 지금 한 번 실행해 봅니다';
  now.disabled = !s.id;
  now.addEventListener('click', async () => {
    await window.office.runScheduleNow(card.dataset.id);
    $('settings').close();
  });
  const del = el('button', 'btn btn-ghost btn-small', '삭제');
  del.type = 'button';
  del.addEventListener('click', () => card.remove());
  [name, days, time, model, onLabel, now, del].forEach((n) => top.appendChild(n));
  const prompt = el('textarea', 'sch-prompt');
  prompt.rows = 3;
  prompt.placeholder = '이 시각에 보낼 요청 문장';
  prompt.value = s.prompt || '';
  card.appendChild(top);
  card.appendChild(prompt);
  $('scheduleRows').appendChild(card);
}

function collectSchedules() {
  return Array.from($('scheduleRows').querySelectorAll('.schedule-card'))
    .map((card) => ({
      id: card.dataset.id,
      name: card.querySelector('.sch-name').value,
      days: Array.from(card.querySelectorAll('.sch-days input:checked')).map((c) => c.value),
      time: card.querySelector('.sch-time').value,
      model: card.querySelector('.sch-model').value,
      enabled: card.querySelector('.sch-on').checked,
      prompt: card.querySelector('.sch-prompt').value,
    }))
    .filter((s) => s.name.trim() || s.prompt.trim());
}

// 승인 방식 ─ 일의 종류마다 자동 허용 / 확인 후 허용 / 막기
const APPROVAL_MODES = [['auto', '자동 허용'], ['ask', '확인 후 허용'], ['deny', '막기']];

function updateApprovalSummary() {
  const box = $('approvalSummary');
  if (!box) return;
  const ask = [];
  const deny = [];
  $('approvalRows').querySelectorAll('select').forEach((s) => {
    const label = s.dataset.label || s.dataset.key;
    if (s.value === 'ask') ask.push(label);
    else if (s.value === 'deny') deny.push(label);
  });
  if (!ask.length && !deny.length) {
    box.className = 'approval-summary is-auto';
    box.textContent = '🔓 모든 권한이 자동 허용 상태입니다. 비서가 따로 물어보거나 확인 창을 띄우지 않고 요청을 끝까지 바로 진행합니다.';
    return;
  }
  const parts = [];
  if (ask.length) parts.push(`확인 후 허용 ${ask.length}개(${ask.slice(0, 3).join(', ')}${ask.length > 3 ? ` 외 ${ask.length - 3}개` : ''})`);
  if (deny.length) parts.push(`막기 ${deny.length}개(${deny.slice(0, 3).join(', ')}${deny.length > 3 ? ` 외 ${deny.length - 3}개` : ''})`);
  box.className = 'approval-summary is-guarded';
  box.textContent = `✅ 권한 설정 적용 중 · ${parts.join(' / ')} — 확인은 설정된 항목에서만 받고, 나머지 자동 허용 항목은 묻지 않고 바로 진행합니다.`;
}

function renderApprovalRows(categories, approvals) {
  const body = $('approvalRows');
  body.textContent = '';
  for (const c of categories) {
    const tr = el('tr');
    tr.appendChild(el('td', '', c.label));
    tr.appendChild(el('td', 'muted', c.hint));
    const sel = el('select');
    sel.dataset.key = c.key;
    sel.dataset.label = c.label;
    for (const [v, label] of APPROVAL_MODES) {
      const o = el('option', '', label);
      o.value = v;
      sel.appendChild(o);
    }
    sel.value = approvals[c.key] || 'auto';
    sel.addEventListener('change', updateApprovalSummary);
    const td = el('td');
    td.appendChild(sel);
    tr.appendChild(td);
    body.appendChild(tr);
  }
  updateApprovalSummary();
}

function collectApprovals() {
  const out = {};
  $('approvalRows').querySelectorAll('select').forEach((s) => { out[s.dataset.key] = s.value; });
  return out;
}

const setAllApprovals = (mode) => {
  $('approvalRows').querySelectorAll('select').forEach((s) => { s.value = mode; });
  updateApprovalSummary();
};
$('approvalsAllAuto').addEventListener('click', () => setAllApprovals('auto'));
$('approvalsAllAsk').addEventListener('click', () => setAllApprovals('ask'));

$('hopeLogin').addEventListener('click', async () => {
  $('hopeLoginMsg').textContent = '여는 중…';
  try {
    await window.office.saveSettings({ hopePort: Number($('setHopePort').value) });
    $('hopeLoginMsg').textContent = (await window.office.hopeLogin()).text;
  } catch (err) {
    $('hopeLoginMsg').textContent = cleanError(err);
  }
});
// ── 포토갤러리 설정: 계정은 Windows 자격 증명 관리자에 (비밀번호는 화면으로 다시 오지 않음) ──
async function refreshGalleryAccount() {
  $('galleryPass').value = '';
  try {
    const r = await window.office.galleryAccount();
    $('galleryUser').value = r.user || '';
    $('galleryAccountState').textContent = r.user ? `저장됨: ${r.user} (비밀번호는 보이지 않습니다)` : '저장된 계정이 없습니다. 저장하지 않으면 로그인은 크롬 창에서 직접 합니다.';
  } catch (err) {
    $('galleryAccountState').textContent = cleanError(err);
  }
}
$('galleryAccountSave').addEventListener('click', async () => {
  const user = $('galleryUser').value.trim();
  const pass = $('galleryPass').value;
  if (!user || !pass) {
    $('galleryMsg').textContent = '아이디와 비밀번호를 모두 적어 주세요.';
    return;
  }
  try {
    await window.office.galleryAccountSave(user, pass);
    $('galleryMsg').textContent = '저장했습니다.';
  } catch (err) {
    $('galleryMsg').textContent = cleanError(err);
  }
  refreshGalleryAccount();
});
$('galleryAccountRemove').addEventListener('click', async () => {
  try {
    await window.office.galleryAccountRemove();
    $('galleryMsg').textContent = '지웠습니다.';
  } catch (err) {
    $('galleryMsg').textContent = cleanError(err);
  }
  refreshGalleryAccount();
});
$('galleryLogin').addEventListener('click', async () => {
  $('galleryMsg').textContent = '여는 중…';
  try {
    $('galleryMsg').textContent = (await window.office.galleryLogin()).text;
  } catch (err) {
    $('galleryMsg').textContent = cleanError(err);
  }
});
$('perfLogin').addEventListener('click', async () => {
  $('perfLoginMsg').textContent = '여는 중…';
  // 방금 고친 링크로 열 수 있게 실적 링크만 먼저 저장한다
  const card = document.querySelector('.conn-card[data-skill="performance-entry"] .webapp-url');
  try {
    await window.office.saveSettings({ webapps: { 'performance-entry': { url: card ? card.value.trim() : '' } } });
  } catch (err) {
    $('perfLoginMsg').textContent = cleanError(err);
    return;
  }
  const res = await window.office.perfLogin();
  $('perfLoginMsg').textContent = res.text;
});
$('addSchedule').addEventListener('click', () => addScheduleRow({ days: [] }));
$('addWeeklyPreset').addEventListener('click', () => addScheduleRow(WEEKLY_PRESET));
$('addSheet').addEventListener('click', () => addSheetRow());
$('addTemplate').addEventListener('click', () => addTemplateRow());
$('openOutput').addEventListener('click', () => window.office.openOutputFolder());

let settingsSnapshot = ''; // 열었을 때의 값 (저장하지 않은 변경이 있는지 본다)
async function closeSettings() {
  if (JSON.stringify(collectSettings()) !== settingsSnapshot
    && !(await askConfirm({ title: '저장하지 않고 닫을까요?', body: '바꾼 설정이 아직 저장되지 않았습니다.', ok: '저장하지 않고 닫기', cancel: '계속 고치기' }))) return;
  $('settings').close();
}

// 저장할 때 난 오류가 어느 메뉴의 것인지
const ERROR_TABS = [[/구글 시트|한글 양식|웹앱|결과 시트|링크/, 'tabConnect'], [/예약|요일|시각/, 'tabSchedule'], [/희망이음/, 'tabHope'], [/모델 이름|주소|API/, 'tabAi']];
function showSettingsTab(id) {
  const tab = document.querySelector(`#settings .tab[data-tab="${id}"]`);
  if (tab) tab.click();
}

async function openSettings(targetTab) {
  const s = await window.office.getSettings();
  $('setModel').value = s.model || '';
  $('setPerfHidden').checked = s.perfHidden !== false;
  $('setAutoUpdate').value = s.autoUpdate || 'idle';
  window.office.getUpdateState().then(paintUpdate).catch(() => {});
  $('setDeskPet').checked = s.deskPet !== false;
  $('setPetTalk').checked = !(s.petTalk && s.petTalk.enabled === false);
  $('setPetTalkFreq').value = (s.petTalk && s.petTalk.freq) || 'normal';
  $('setChatHistory').value = s.chatHistory || 'keep';
  $('setTheme').value = s.theme || 'light';
  $('setLockEnabled').checked = !!(s.lock && s.lock.enabled);
  $('setAutoStart').checked = !!s.autoStart;
  $('setAutoStart').disabled = !s.autoStartAvailable;
  $('setAutoStartHidden').checked = s.autoStartHidden !== false;
  $('autoStartNote').textContent = s.autoStartAvailable ? 'Windows 시작 프로그램에 등록합니다. 작업 관리자 → 시작 앱에서도 끌 수 있습니다.' : '자동 실행은 설치판에서만 켤 수 있습니다.';
  $('lockState').textContent = s.lock && s.lock.hasPassword ? '비밀번호가 정해져 있습니다. 바꾸려면 아래에 새로 넣으세요.' : '아직 비밀번호가 없습니다. 먼저 정해야 잠금을 켤 수 있습니다.';
  $('lockPass1').value = '';
  $('lockPass2').value = '';
  $('lockSetMsg').textContent = '';
  $('setAppName').value = (s.names && s.names.app) || '';
  await fillAiSettings(s.ai);
  $('setRemoteEnabled').checked = !!(s.remote && s.remote.enabled);
  $('setRemotePort').value = (s.remote && s.remote.port) || 8795;
  $('remoteCodeView').textContent = '';
  refreshRemote();
  renderNameRows(s.names, s.glasses);
  $('setHopePhone').value = s.hopePhone || '';
  $('setHopeProxy').value = s.hopeProxy || '';
  $('setHopePort').value = s.hopePort || 9222;
  $('hopeLoginMsg').textContent = '';
  $('setGalleryTeam').value = (s.gallery && s.gallery.team) || '행복2팀';
  $('galleryMsg').textContent = '';
  refreshGalleryAccount();
  renderApprovalRows(s.approvalCategories || [], s.approvals || {});
  $('perfLoginMsg').textContent = '';
  $('setOfficeDir').value = s.officeDir;
  $('setClaudePath').value = s.claudePath;
  renderWebappCards(s.webapps || {});
  $('setVehicleDriver').value = (s.vehicle && s.vehicle.driver) || '';
  $('setVehicleCar').value = (s.vehicle && s.vehicle.car) || '';
  $('sheetRows').textContent = '';
  (s.sheets || []).forEach(addSheetRow);
  $('templateRows').textContent = '';
  (s.templates || []).forEach(addTemplateRow);
  $('scheduleRows').textContent = '';
  (s.schedules || []).forEach(addScheduleRow);
  $('settingsMsg').textContent = '';
  $('settings').dispatchEvent(new CustomEvent('settings:open', { detail: s }));
  if (targetTab) showSettingsTab(targetTab);
  $('settings').showModal();
  settingsSnapshot = JSON.stringify(collectSettings());
}
$('openSettings').addEventListener('click', () => openSettings());
$('permPill').addEventListener('click', () => openSettings('tabApprovals'));
$('pickOfficeDir').addEventListener('click', async () => {
  const dir = await window.office.pickOfficeDir();
  if (dir) $('setOfficeDir').value = dir;
});
$('settingsCancel').addEventListener('click', closeSettings);
$('settings').addEventListener('cancel', (e) => { // Esc
  if (e.target !== $('settings')) return;
  e.preventDefault();
  closeSettings();
});
function collectSettings() {
  return {
    model: $('setModel').value,
    webapps: collectWebapps(),
    vehicle: { driver: $('setVehicleDriver').value, car: $('setVehicleCar').value },
    voice: typeof collectVoice === 'function' ? collectVoice() : undefined, // voice.js
    perfHidden: $('setPerfHidden').checked,
    autoUpdate: $('setAutoUpdate').value,
    deskPet: $('setDeskPet').checked,
    petTalk: { enabled: $('setPetTalk').checked, freq: $('setPetTalkFreq').value },
    chatHistory: $('setChatHistory').value,
    theme: $('setTheme').value,
    lock: { enabled: $('setLockEnabled').checked },
    autoStart: $('setAutoStart').checked,
    autoStartHidden: $('setAutoStartHidden').checked,
    names: collectNames(),
    glasses: collectGlasses(),
    ai: collectAi(),
    remote: { enabled: $('setRemoteEnabled').checked, port: Number($('setRemotePort').value) },
    hopePhone: $('setHopePhone').value,
    hopeProxy: $('setHopeProxy').value,
    hopePort: Number($('setHopePort').value),
    gallery: { team: $('setGalleryTeam').value },
    approvals: collectApprovals(),
    officeDir: $('setOfficeDir').value,
    claudePath: $('setClaudePath').value,
    sheets: collectRows('sheetRows', ([name, id, tab, skill, purpose, access]) => (name.value.trim() || id.value.trim()
      ? { name: name.value, id: id.value, tab: tab.value, skill: skill.value, purpose: purpose.value, access: access.value } : null)),
    templates: collectRows('templateRows', ([name, source, skill, purpose]) => (name.value.trim() || source.value.trim()
      ? { name: name.value, source: source.value, skill: skill.value, purpose: purpose.value } : null)),
    schedules: collectSchedules(),
  };
}
$('settingsSave').addEventListener('click', async () => {
  const btn = $('settingsSave');
  btn.disabled = true;
  $('settingsMsg').textContent = '저장하는 중…';
  try {
    const next = collectSettings();
    const saved = await window.office.saveSettings(next);
    settingsSnapshot = JSON.stringify(next);
    await init(); // 이름·업무 목록 등 저장한 값을 화면에 바로 반영 (확인할 점이 있어도)
    if (saved.warnings && saved.warnings.length) {
      $('settingsMsg').textContent = `저장했습니다. 확인할 점: ${saved.warnings.join(' / ')}`;
      return;
    }
    $('settings').close();
    toast('설정을 저장했습니다.', { tone: 'good', ms: 2500 });
  } catch (err) {
    const text = cleanError(err);
    const hit = ERROR_TABS.find(([re]) => re.test(text));
    if (hit) showSettingsTab(hit[1]);
    $('settingsMsg').textContent = text;
  } finally {
    btn.disabled = false;
  }
});

// ── 업데이트 ────────────────────────────────────────────────────
// ── 설정 → 기본 → 업데이트: 지금 버전·새 버전 확인·받아 둔 업데이트 설치 ──
let lastUpdateCurrent = ''; // 확인하는 동안에도 지금 버전을 보여 주려고
function paintUpdate(s) {
  const st = s || {};
  if (st.current) lastUpdateCurrent = st.current;
  const cur = st.current ? `지금 버전 ${st.current}` : '';
  const text = {
    idle: `${cur} · 아직 확인 전`,
    checking: `${cur} · 확인하는 중…`,
    none: `${cur} · 최신 버전입니다 ✅`,
    downloading: `${cur} · 새 버전 ${st.version} 받는 중… ${st.percent || 0}%`,
    ready: `${cur} · 새 버전 ${st.version}을 받아 두었습니다`,
    error: `${cur} · 확인하지 못했습니다 (인터넷 연결 확인)`,
    dev: `${cur} · 개발 실행이라 업데이트를 확인하지 않습니다`,
  }[st.status] || cur;
  $('updateStatus').textContent = text;
  $('updateNow').hidden = st.status !== 'ready';
  $('updateCheck').disabled = st.status === 'checking' || st.status === 'downloading' || st.status === 'dev';
}
window.office.onUpdateState(paintUpdate);
$('updateCheck').addEventListener('click', async () => {
  paintUpdate({ status: 'checking', current: lastUpdateCurrent });
  try {
    paintUpdate(await window.office.checkUpdate());
  } catch (err) {
    $('updateStatus').textContent = cleanError(err);
  }
});
$('updateNow').addEventListener('click', async () => {
  try {
    await window.office.installUpdate();
  } catch (err) {
    $('updateStatus').textContent = cleanError(err);
  }
});

window.office.onUpdateReady((info) => {
  $('updateText').textContent = `새 버전 ${info.version}을 받았습니다. 앱을 완전히 끄면 설치되고, 지금 바로 설치할 수도 있습니다.`;
  $('updateBar').hidden = false;
});
$('updateInstall').addEventListener('click', async () => {
  try {
    await window.office.installUpdate();
  } catch (err) {
    $('updateText').textContent = cleanError(err);
  }
});

// ── AI 연결 (설정 → AI 연결) ─────────────────────────────────────
const SUBSCRIPTION_OPTIONS = $('modelQuick').innerHTML;
state.providers = [];

// 대화창 아래 모델 칸: 구독이면 기본·Opus·Sonnet·Haiku, API면 설정한 모델 이름만
function applyModelQuick(s) {
  const ai = (s && s.ai) || { provider: 'subscription' };
  const sel = $('modelQuick');
  if (ai.provider === 'subscription') {
    sel.innerHTML = SUBSCRIPTION_OPTIONS;
    sel.disabled = false;
    sel.value = s.model || '';
    sel.title = '';
  } else {
    sel.textContent = '';
    const o = el('option', '', ai.model || '기본 모델');
    o.value = '';
    sel.appendChild(o);
    sel.disabled = true;
    sel.title = '설정 → AI 연결에서 바꿉니다';
  }
}

function providerById(id) {
  return state.providers.find((p) => p.id === id) || state.providers[0] || { id: 'subscription', kind: 'subscription', models: [] };
}

async function fillAiSettings(ai) {
  if (!state.providers.length) state.providers = await window.office.aiProviders();
  const sel = $('setAiProvider');
  sel.textContent = '';
  for (const p of state.providers) {
    const o = el('option', '', p.label);
    o.value = p.id;
    sel.appendChild(o);
  }
  const a = ai || { provider: 'subscription' };
  sel.value = a.provider || 'subscription';
  $('setAiModel').value = a.model || '';
  $('setAiFastModel').value = a.fastModel || '';
  $('setAiBaseUrl').value = a.baseUrl || '';
  $('aiKey').value = '';
  $('aiMsg').textContent = '';
  renderAiFields();
}

function renderAiFields() {
  const p = providerById($('setAiProvider').value);
  $('aiHint').textContent = p.hint || '';
  $('aiApiFields').hidden = p.kind === 'subscription';
  $('aiBaseRow').hidden = p.id !== 'custom';
  // ChatGPT·Google 로그인 방식은 키가 없다 (연결 시험만)
  const needsKey = p.needsKey !== false;
  $('aiKeyBlock').hidden = !needsKey;
  // 빠른 작업용 모델은 Claude 엔진의 API 연결에서만 쓴다
  $('setAiFastModel').closest('label').hidden = p.kind === 'codex' || p.kind === 'gemini';
  $('aiKeySave').hidden = !needsKey;
  $('aiKeyRemove').hidden = !needsKey;
  const example = p.models && p.models.length ? p.models[0] : '';
  $('setAiModel').placeholder = p.kind === 'codex' || p.kind === 'gemini' ? `비우면 기본 모델${example ? ` (예: ${example})` : ''}` : example ? `예: ${example}` : '모델 이름';
  const list = $('aiModelList');
  list.textContent = '';
  for (const m of p.models || []) {
    const o = el('option');
    o.value = m;
    list.appendChild(o);
  }
  $('aiKeyLink').hidden = !p.keyUrl;
  $('aiKeyLink').href = p.keyUrl || '#';
  $('aiModelsLink').hidden = !p.modelsUrl;
  $('aiModelsLink').href = p.modelsUrl || '#';
  refreshAiKey();
}

async function refreshAiKey() {
  const p = providerById($('setAiProvider').value);
  if (p.kind === 'subscription' || p.needsKey === false) return;
  $('aiKeyState').textContent = '확인 중…';
  try {
    const r = await window.office.aiKeyStatus(p.id);
    $('aiKeyState').textContent = r.saved ? '✅ 이 연결 방식의 키가 저장돼 있습니다 (키는 보이지 않습니다)' : '저장된 키가 없습니다.';
  } catch (err) {
    $('aiKeyState').textContent = cleanError(err);
  }
}

function collectAi() {
  return { provider: $('setAiProvider').value, model: $('setAiModel').value.trim(), fastModel: $('setAiFastModel').value.trim(), baseUrl: $('setAiBaseUrl').value.trim() };
}

$('setAiProvider').addEventListener('change', () => {
  $('aiMsg').textContent = '';
  renderAiFields();
});
$('aiKeySave').addEventListener('click', async () => {
  const key = $('aiKey').value.trim();
  if (!key) {
    $('aiMsg').textContent = 'API 키를 붙여 넣어 주세요.';
    return;
  }
  try {
    await window.office.aiKeySave($('setAiProvider').value, key);
    $('aiKey').value = '';
    $('aiMsg').textContent = '키를 저장했습니다. [연결 시험]으로 확인해 보세요.';
  } catch (err) {
    $('aiMsg').textContent = cleanError(err);
  }
  refreshAiKey();
});
$('aiKeyRemove').addEventListener('click', async () => {
  try {
    await window.office.aiKeyRemove($('setAiProvider').value);
    $('aiMsg').textContent = '키를 지웠습니다.';
  } catch (err) {
    $('aiMsg').textContent = cleanError(err);
  }
  refreshAiKey();
});
$('aiTest').addEventListener('click', async () => {
  $('aiMsg').textContent = '시험하는 중…';
  try {
    const r = await window.office.aiTest(collectAi());
    $('aiMsg').textContent = `${r.ok ? '✅' : '⚠️'} ${r.text}`;
  } catch (err) {
    $('aiMsg').textContent = cleanError(err);
  }
});

// ── 휴대폰 연결 (설정 → 휴대폰 연결) ─────────────────────────────
async function refreshRemote() {
  const box = $('remoteState');
  box.textContent = '';
  let st;
  try {
    st = await window.office.remoteStatus();
  } catch (err) {
    box.textContent = cleanError(err);
    return;
  }
  if (st.running && st.urls.length) {
    box.appendChild(el('p', '', '휴대폰 브라우저에서 이 주소를 여세요:'));
    for (const u of st.urls) box.appendChild(el('code', 'remote-url', u));
    box.appendChild(el('p', 'muted', st.secure
      ? '🔒 https로 열려 있어 휴대폰에서도 🎙️ 음성을 쓸 수 있습니다 (설정 → 음성이 켜져 있을 때).'
      : `https가 아니라 휴대폰 음성은 쓸 수 없습니다${st.tlsError ? ` (${st.tlsError})` : ''}.`));
  } else {
    box.appendChild(el('p', 'muted', st.enabled ? '켜져 있지만 열지 못했습니다. Tailscale이 켜져 있는지 확인하고 다시 저장해 주세요.' : '지금은 꺼져 있습니다.'));
  }
  const list = $('remoteDevices');
  list.textContent = '';
  if (!st.devices.length) list.appendChild(el('li', 'muted', '연결한 기기가 없습니다.'));
  for (const d of st.devices) {
    const li = el('li');
    const when = d.lastSeen ? new Date(d.lastSeen).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
    li.appendChild(el('span', '', `${d.name}${d.auto ? ' · 자동 연결' : ''}${when ? ` · 마지막 접속 ${when}` : ''}`));
    const b = el('button', 'btn btn-ghost btn-small', '끊기');
    b.type = 'button';
    b.addEventListener('click', async () => {
      await window.office.remoteRemoveDevice(d.id);
      refreshRemote();
    });
    li.appendChild(b);
    list.appendChild(li);
  }
}
$('remoteCode').addEventListener('click', async () => {
  try {
    const r = await window.office.remoteNewCode();
    const until = new Date(r.expires).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    $('remoteCodeView').textContent = `${r.code.slice(0, 3)} ${r.code.slice(3)}`;
    $('remoteCodeView').appendChild(el('small', '', `${until}까지`));
    refreshRemote();
  } catch (err) {
    $('remoteCodeView').textContent = cleanError(err);
  }
});
$('remoteRemoveAll').addEventListener('click', async () => {
  await window.office.remoteRemoveAll();
  refreshRemote();
});

// ── 화면 테마 (박주임 Clay Kit 낮·밤) ───────────────────────────────
function applyTheme(mode) {
  state.themeMode = mode === 'night' ? 'night' : 'light';
  document.body.classList.toggle('night-mode', state.themeMode === 'night');
  const btn = $('themeToggle');
  if (btn) {
    btn.replaceChildren(icon(state.themeMode === 'night' ? 'sun' : 'moon'));
    btn.title = state.themeMode === 'night' ? '낮 화면(밝은 점토)으로 바꾸기' : '밤 화면(따뜻한 스탠드 조명)으로 바꾸기';
  }
}
if (window.office.onThemeChanged) window.office.onThemeChanged((mode) => applyTheme(mode));
$('themeToggle').addEventListener('click', async () => {
  const next = state.themeMode === 'night' ? 'light' : 'night';
  applyTheme(next);
  if (!window.office.isWeb) {
    try {
      await window.office.saveSettings({ theme: next });
    } catch {
      // 저장 실패해도 현재 화면 표시 유지
    }
  }
});

// ── 상단 권한 상태 표시 ─────────────────────────────────────────
function updatePermPill(approvals) {
  const pill = $('permPill');
  if (!pill || !approvals || window.office.isWeb) return;
  const vals = Object.values(approvals);
  const askCount = vals.filter((v) => v === 'ask').length;
  const denyCount = vals.filter((v) => v === 'deny').length;
  pill.hidden = false;
  if (!askCount && !denyCount) {
    pill.className = 'perm-pill only-pc is-auto';
    pill.textContent = '🔓 자동 진행';
    pill.title = '모든 권한 자동 허용 중 · 눌러서 승인 방식 변경';
  } else {
    const bits = [];
    if (askCount) bits.push(`확인 ${askCount}`);
    if (denyCount) bits.push(`막기 ${denyCount}`);
    pill.className = 'perm-pill only-pc is-guarded';
    pill.textContent = `🛡️ ${bits.join(' · ')}`;
    pill.title = '권한 설정 적용 중 · 눌러서 승인 방식 변경';
  }
}

// ── 캐릭터·이름 (설정 → 캐릭터·이름) ─────────────────────────────
const DEFAULT_APP_NAME = '사례관리 비서실';

function refreshMessageAvatars() {
  $('messages').querySelectorAll('.msg-avatar').forEach((avatar) => {
    const agent = avatar.dataset.agent || null;
    avatar.replaceChildren(renderSprite(agent, 30));
  });
}

function applyNames(s) {
  const names = (s && s.names) || {};
  setCharacterNames(names.agents || {});
  setCharacterGlasses((s && s.glasses) || {});
  const appName = names.app || DEFAULT_APP_NAME;
  document.title = appName;
  $('titlebarText').textContent = appName;
  // 왼쪽 위: 기본 비서 캐릭터 옆에 그 이름, 아래 작은 줄에 앱 이름
  $('brandName').textContent = characterFor(null).name;
  $('brandApp').textContent = appName;
  refreshMessageAvatars();
}

function glassesSelect(value, ariaLabel) {
  const sel = el('select', 'glasses-select');
  sel.setAttribute('aria-label', ariaLabel);
  for (const g of GLASSES_OPTIONS) {
    const o = el('option', '', g.label);
    o.value = g.id;
    sel.appendChild(o);
  }
  sel.value = value || '';
  return sel;
}

function renderNameRows(names, glasses) {
  const bulk = $('allGlassesStyle');
  if (bulk && !bulk.options.length) {
    for (const g of GLASSES_OPTIONS.filter((x) => x.id)) {
      const o = el('option', '', g.label);
      o.value = g.id;
      bulk.appendChild(o);
    }
  }
  const body = $('nameRows');
  body.textContent = '';
  const agents = (names && names.agents) || {};
  const gmap = (glasses && typeof glasses === 'object') ? glasses : {};
  const rows = [{ name: 'default', label: '기본 비서 (비서를 고르지 않았을 때)' }, ...state.skills];
  for (const r of rows) {
    const tr = el('tr');
    const skill = r.name === 'default' ? null : r.name;
    const face = el('td', 'name-face');
    const currentGlasses = gmap[r.name] || '';
    face.appendChild(renderSprite(skill, 38, { glasses: currentGlasses }));
    tr.appendChild(face);
    tr.appendChild(el('td', '', r.label));
    const td = el('td');
    const nameInput = el('input');
    nameInput.type = 'text';
    nameInput.maxLength = 12;
    nameInput.dataset.key = r.name;
    nameInput.placeholder = defaultCharacterName(skill);
    nameInput.value = agents[r.name] || '';
    td.appendChild(nameInput);
    tr.appendChild(td);
    const gtd = el('td', 'name-glasses');
    const gsel = glassesSelect(currentGlasses, `${r.label} 안경`);
    gsel.dataset.glassesKey = r.name;
    gsel.addEventListener('change', () => {
      face.replaceChildren(renderSprite(skill, 38, { glasses: gsel.value }));
    });
    gtd.appendChild(gsel);
    tr.appendChild(gtd);
    body.appendChild(tr);
  }
}

function setAllRowGlasses(style) {
  $('nameRows').querySelectorAll('select[data-glasses-key]').forEach((sel) => {
    sel.value = style;
    sel.dispatchEvent(new Event('change'));
  });
}
$('applyAllGlasses').addEventListener('click', () => setAllRowGlasses($('allGlassesStyle').value));
$('clearAllGlasses').addEventListener('click', () => setAllRowGlasses(''));

function collectNames() {
  const agents = {};
  for (const input of $('nameRows').querySelectorAll('input[data-key]')) {
    const v = input.value.trim();
    if (v) agents[input.dataset.key] = v;
  }
  return { app: $('setAppName').value.trim(), agents };
}

function collectGlasses() {
  const out = {};
  for (const sel of $('nameRows').querySelectorAll('select[data-glasses-key]')) {
    if (sel.value) out[sel.dataset.glassesKey] = sel.value;
  }
  return out;
}

if (window.office.onAppearanceChanged) {
  window.office.onAppearanceChanged((next) => {
    applyNames(next || {});
    $('brandSprite').replaceChildren(renderSprite(null, 34));
    loadSkills().then(() => setAgent(skillOf(state.agent))).catch(() => {});
  });
}

// ── 시작 ────────────────────────────────────────────────────────
// Claude 구독이 아닌 연결에서는 구글 캘린더·시트가 필요한 비서(일정·상담일지)가 동작하지 않는다
state.aiProvider = 'subscription';
const limitedSkill = (s) => s && s.requires === 'claude-subscription' && state.aiProvider !== 'subscription';
const LIMITED_TEXT = '이 비서는 구글 캘린더·시트(claude.ai 커넥터)를 써서 지금은 Claude 구독 연결에서만 동작합니다. 설정 → AI 연결에서 "Claude 구독"으로 바꾸면 쓸 수 있습니다.';

$('noticeSettings').addEventListener('click', () => openSettings('tabBasic'));
async function init() {
  const st = await window.office.status();
  const notes = [];
  if (!st.ok) notes.push(`비서실 폴더를 찾을 수 없습니다: ${st.officeDir} (설정에서 바꿔 주세요)`);
  if (st.node === false) notes.push('Node.js가 없어 개인정보 보호 검사와 날짜 계산이 동작하지 않습니다. nodejs.org에서 설치한 뒤 다시 켜 주세요.');
  if (!st.claude) notes.push('Claude Code를 찾을 수 없습니다. 설치·로그인 후 다시 켜 주세요.');
  $('notice').hidden = !notes.length;
  $('noticeText').textContent = notes.join('\n');
  $('appVersion').textContent = st.version ? `버전 ${st.version}` : '';
  const s = await window.office.getSettings();
  applyModelQuick(s);
  applyNames(s);
  applyTheme(s.themeMode);
  updatePermPill(s.approvals);
  state.aiProvider = (s.ai && s.ai.provider) || 'subscription';
  await loadSkills();
  refreshSheetLinks();
  $('brandSprite').replaceChildren(renderSprite(null, 34));
  let room = { agent: state.agent };
  try {
    room = await window.office.listChats();
  } catch {
    // 예전 앱 본체
  }
  state.agent = room.agent || null;
  setAgent(skillOf(state.agent));
  markRoom();
  refreshChatList();
  syncHero();
}
// ── 잠금 화면 ──────────────────────────────────────────────────
state.locked = false;
let initDone = false;

// 잠긴 동안 뒤쪽 화면은 누르거나 Tab으로 옮겨 갈 수 없게 한다
function setBehindLock(on) {
  for (const n of document.querySelectorAll('.sidebar, main.chat, .app-tabs')) n.inert = on;
}

function showLock(info) {
  state.locked = true;
  // 열려 있던 창은 모두 닫는다. dialog는 늘 맨 위 층이라 그대로 두면 잠금 화면 위로 실적 표·문서 이름이 보인다
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  setBehindLock(true);
  if (typeof cancelVoice === 'function') cancelVoice(); // 듣고 있던 마이크도 끈다 (voice.js)
  if (info && info.glasses) setCharacterGlasses(info.glasses);
  $('lockSprite').replaceChildren(renderSprite(null, 72));
  if (info && info.appName) $('lockTitle').textContent = info.appName;
  if (info && info.themeMode) applyTheme(info.themeMode);
  $('lockInput').value = '';
  $('lockMsg').textContent = '';
  $('lockScreen').hidden = false;
  setTimeout(() => $('lockInput').focus(), 50);
}

$('lockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await window.office.lockUnlock($('lockInput').value).catch((err) => ({ ok: false, text: cleanError(err) }));
  if (!r.ok) {
    $('lockMsg').textContent = r.text || '열지 못했습니다';
    $('lockInput').select();
    return;
  }
  state.locked = false;
  setBehindLock(false);
  $('lockScreen').hidden = true;
  $('lockInput').value = '';
  if (!initDone) await startApp();
  else await init(); // 잠긴 동안 바뀐 것(대화·설정)을 다시 읽음
  refreshVoice(); // 잠긴 채 켜지면 음성 상태를 읽지 못했으므로 다시 (voice.js)
  if (state.approvals.length) showApproval(state.approvals[0]);
  $('input').focus();
});

if (window.office.onLocked) window.office.onLocked(() => showLock());

$('lockSave').addEventListener('click', async () => {
  const a = $('lockPass1').value;
  const b = $('lockPass2').value;
  if (a !== b) {
    $('lockSetMsg').textContent = '두 칸의 비밀번호가 다릅니다.';
    return;
  }
  try {
    await window.office.lockSet(a);
    $('lockPass1').value = '';
    $('lockPass2').value = '';
    $('lockState').textContent = '비밀번호가 정해져 있습니다. 바꾸려면 아래에 새로 넣으세요.';
    $('lockSetMsg').textContent = '저장했습니다. 위 "비밀번호 묻기"를 켜고 [저장]을 누르세요.';
  } catch (err) {
    $('lockSetMsg').textContent = cleanError(err);
  }
});

async function startApp() {
  let info = { locked: false };
  try {
    if (window.office.lockStatus) info = await window.office.lockStatus();
  } catch {
    // 예전 앱 본체
  }
  if (info.locked) {
    showLock(info);
    return;
  }
  initDone = true;
  await init();
}
startApp();
