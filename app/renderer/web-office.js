// 휴대폰 웹 화면용 window.office (앱 창의 preload.cjs와 같은 이름).
// 앱 창은 Electron 통로로, 웹은 같은 PC의 앱 본체에 fetch·SSE로 묻는다. 화면 코드(app.js)는 그대로 쓴다.
// 설정·폴더·파일처럼 PC에서만 할 일은 웹에서 부르지 않는다.
'use strict';

(function () {
  document.documentElement.classList.add('web');
  const listeners = {}; // channel → [cb]
  const on = (channel) => (cb) => {
    (listeners[channel] = listeners[channel] || []).push(cb);
    return () => { listeners[channel] = (listeners[channel] || []).filter((x) => x !== cb); };
  };
  const emit = (channel, payload) => (listeners[channel] || []).forEach((cb) => cb(payload));

  async function call(method, args) {
    const res = await fetch('/api/call', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-office': '1' },
      body: JSON.stringify({ method, args: args || {} }),
      credentials: 'same-origin',
    });
    if (res.status === 401) {
      location.reload(); // 연결이 끊겼으면 코드 화면으로
      throw new Error('다시 연결해 주세요');
    }
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || '요청이 실패했습니다');
    return body.result;
  }

  const onlyOnPc = () => Promise.reject(new Error('이 기능은 PC 앱에서만 쓸 수 있습니다'));

  // 휴대폰 사진은 크니 보내기 전에 긴 변 1920px JPEG로 줄인다 (GIF는 그대로)
  async function shrink(img) {
    const blob = new Blob([img.data], { type: img.type || 'image/jpeg' });
    if (img.type === 'image/gif' || !window.createImageBitmap) return { name: img.name, type: img.type, blob };
    try {
      const bmp = await createImageBitmap(blob);
      const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const out = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
      return { name: img.name.replace(/\.\w+$/, '') + '.jpg', type: 'image/jpeg', blob: out || blob };
    } catch {
      return { name: img.name, type: img.type, blob };
    }
  }
  const toBase64 = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(new Error('사진을 읽지 못했습니다'));
    r.readAsDataURL(blob);
  });

  let settingsCache = {};

  window.office = {
    isWeb: true,
    status: () => call('status'),
    lockStatus: () => Promise.resolve({ locked: false }),
    lockUnlock: () => Promise.resolve({ ok: true }),
    lockSet: () => onlyOnPc(),
    lockClear: () => onlyOnPc(),
    onLocked: () => () => {},
    onThemeChanged: on('theme:changed'),
    onAppearanceChanged: on('appearance:changed'),
    listSkills: () => call('listSkills'),
    getSettings: async () => {
      settingsCache = await call('getSettings');
      return settingsCache;
    },
    // 웹에서 바꿀 수 있는 설정은 모델 하나뿐
    saveSettings: (s) => (s && Object.keys(s).length === 1 && 'model' in s ? call('setModel', { model: s.model }) : onlyOnPc()),
    send: async (text, images) => {
      const list = [];
      for (const img of Array.isArray(images) ? images.slice(0, 9) : []) {
        const small = await shrink(img);
        list.push({ name: small.name, type: small.type, base64: await toBase64(small.blob) });
      }
      return call('send', { text: String(text), images: list });
    },
    newChat: () => call('newChat'),
    listChats: () => call('listChats'),
    openRoom: (agent) => call('openRoom', { agent: agent || '' }),
    openChat: (id) => call('openChat', { id: String(id) }),
    deleteChat: (id) => call('deleteChat', { id: String(id) }),
    deleteAllChats: () => call('deleteAllChats'),
    onChatsChanged: on('chats:changed'),
    stop: () => call('stop'),
    respondApproval: (id, allow) => call('respondApproval', { id: String(id), allow: allow === true }),
    agentChanged: () => {},
    // 휴대폰은 누른 순간에 새 탭을 열어야 막히지 않으므로, 미리 받아 둔 링크로 바로 연다
    openSheet: (skill) => {
      const links = settingsCache.sheetLinks || {};
      const url = links[skill || 'performance-entry'] || (!skill || skill === 'performance-entry' ? settingsCache.perfSheetUrl : '');
      if (!url) return Promise.resolve(false);
      window.open(url, '_blank', 'noopener');
      return Promise.resolve(true);
    },
    sheetLinks: async () => {
      settingsCache = await call('getSettings');
      return Object.fromEntries(Object.keys(settingsCache.sheetLinks || {}).map((k) => [k, true]));
    },
    // 작성한 문서: 목록은 PC에서 받고, 파일은 /api/file로 내려받는다 (쿠키로 확인)
    listDocs: () => call('listDocs'),
    openDoc: onlyOnPc,
    docUrl: (name) => `/api/file?name=${encodeURIComponent(String(name || ''))}`,
    onEvent: on('agent:event'),
    onApproval: on('approval:request'),
    onApprovalCancelAll: on('approval:cancel-all'),
    onApprovalResolved: on('approval:resolved'),
    onPerfSaved: on('perf:saved'),
    onUpdateReady: on('update:ready'),
    installUpdate: onlyOnPc,
    checkUpdate: onlyOnPc,
    // 음성 모드: 휴대폰은 녹음·재생만, 받아 적기·읽기(ElevenLabs 키)는 PC가 한다.
    // 마이크는 https에서만 되므로 http로 열렸으면 꺼진 것으로 본다 (버튼 숨김)
    voiceStatus: async () => {
      if (!window.isSecureContext || !navigator.mediaDevices) return { enabled: false, hasKey: false, allowed: { ok: false } };
      return { ...(await call('voiceStatus')), mobile: true };
    },
    voiceTranscribe: async (bytes, mime) => call('voiceTranscribe', { base64: await toBase64(new Blob([bytes])), mime: String(mime || '') }),
    voiceSpeak: async (text) => {
      const b64 = await call('voiceSpeak', { text: String(text || '') });
      if (!b64) return null;
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
      return out;
    },
    voiceTest: onlyOnPc,
    voiceVoices: onlyOnPc,
    voiceKeyStatus: async () => ({ saved: false }),
    voiceKeySave: onlyOnPc,
    voiceKeyRemove: onlyOnPc,
    onVoiceHotkey: () => () => {},
    getUpdateState: async () => ({ status: 'dev' }),
    onUpdateState: on('update:state'),
    openOfficeFolder: onlyOnPc,
    pickOfficeDir: onlyOnPc,
    pickTemplate: onlyOnPc,
    openOutputFolder: onlyOnPc,
    runScheduleNow: onlyOnPc,
    perfLogin: onlyOnPc,
    webappCheck: onlyOnPc,
    hopeLogin: onlyOnPc,
    galleryLogin: onlyOnPc,
    galleryAccount: onlyOnPc,
    galleryAccountSave: onlyOnPc,
    galleryAccountRemove: onlyOnPc,
    aiProviders: () => Promise.resolve([]),
    aiKeyStatus: onlyOnPc,
    aiKeySave: onlyOnPc,
    aiKeyRemove: onlyOnPc,
    aiTest: onlyOnPc,
    remoteStatus: onlyOnPc,
    remoteNewCode: onlyOnPc,
    remoteRemoveDevice: onlyOnPc,
    remoteRemoveAll: onlyOnPc,
  };

  // 지금 대화를 처음부터 다시 그린다 (처음 열 때, 연결이 끊겼다 다시 붙을 때)
  async function replay() {
    const res = await fetch('/api/history', { credentials: 'same-origin' });
    if (res.status === 401) return location.reload();
    if (!res.ok) throw new Error('대화를 받지 못했습니다'); // 보던 대화를 지우지 않는다
    const h = await res.json();
    emit('approval:cancel-all');
    emit('agent:event', { kind: 'cleared' });
    emit('agent:event', { kind: 'room', agent: h.agent || null, empty: !(h.events || []).length });
    for (const ev of h.events || []) emit('agent:event', ev);
    for (const req of h.approvals || []) emit('approval:request', req);
    if (!h.busy) emit('agent:event', { kind: 'idle' });
  }

  let source;
  let timer;
  function connect() {
    clearTimeout(timer);
    if (source) source.close();
    const es = source = new EventSource('/api/events');
    let first = true;
    es.onopen = () => {
      document.documentElement.classList.remove('offline');
      if (first) {
        first = false;
        replay().catch(() => { if (es === source) timer = setTimeout(connect, 3000); });
      }
    };
    es.onmessage = (e) => {
      try {
        const { channel, payload } = JSON.parse(e.data);
        emit(channel, payload);
      } catch {
        // 무시
      }
    };
    es.onerror = () => {
      document.documentElement.classList.add('offline');
      first = true; // 다시 붙으면 처음부터 다시 그림
      // PC에서 이 기기를 끊었으면(401) 코드 화면으로, 아니면 다시 붙는다
      fetch('/api/history', { credentials: 'same-origin' }).then((r) => {
        if (es !== source) return;
        if (r.status === 401) {
          es.close();
          location.reload();
        } else if (es.readyState === EventSource.CLOSED) {
          timer = setTimeout(connect, 3000);
        }
      }).catch(() => {
        if (es === source && es.readyState === EventSource.CLOSED) timer = setTimeout(connect, 5000);
      });
    };
  }
  // 화면을 껐다 켜면 끊긴 줄 모르는 연결이 남을 수 있어, 오래 숨었다 돌아오면 바로 새로 잇는다
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (source && hiddenAt && Date.now() - hiddenAt > 30000) connect();
  });
  // 휴대폰 폭: 비서 목록은 처음에 닫아 두고, 비서를 고르거나 바깥을 누르면 닫는다
  const narrow = () => window.matchMedia('(max-width: 760px)').matches;
  try {
    if (narrow() && localStorage.getItem('sidebarOpen') === null) localStorage.setItem('sidebarOpen', '0');
  } catch {
    // 저장소를 못 써도 동작에는 문제없음
  }
  document.addEventListener('click', (e) => {
    if (!narrow() || document.body.classList.contains('nav-collapsed')) return;
    const inSidebar = e.target.closest && e.target.closest('.sidebar');
    const onToggle = e.target.closest && e.target.closest('#toggleSidebar');
    const pickedSkill = e.target.closest && e.target.closest('#skills button, #chatList .chat-open, #newChat, #openDocs');
    if ((!inSidebar && !onToggle) || pickedSkill) document.getElementById('toggleSidebar').click();
  }, true);

  // 휴대폰에는 키보드 안내(Enter·Shift+Enter)가 맞지 않아 짧게
  window.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('input');
    if (input) input.placeholder = '요청을 적어 주세요';
  });

  // app.js가 듣기 시작한 뒤에 연결한다
  window.addEventListener('load', connect);
}());
