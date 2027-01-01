// 화면에 열어 주는 기능은 이것뿐이다 (contextIsolation + sandbox).
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('office', {
  status: () => ipcRenderer.invoke('app:status'),
  // 잠금: 켤 때·바탕화면 캐릭터에서 열 때 비밀번호
  lockStatus: () => ipcRenderer.invoke('lock:status'),
  lockUnlock: (password) => ipcRenderer.invoke('lock:unlock', String(password)),
  lockSet: (password) => ipcRenderer.invoke('lock:set', String(password)),
  lockClear: () => ipcRenderer.invoke('lock:clear'),
  onLocked: (cb) => subscribe('lock:locked', cb),
  onThemeChanged: (cb) => subscribe('theme:changed', cb),
  // 위쪽 탭: 비서실 · 비서톡
  showTab: (name) => ipcRenderer.invoke('tab:show', name === 'talk' ? 'talk' : 'office'),
  onTabState: (cb) => subscribe('tab:state', cb),
  onAppearanceChanged: (cb) => subscribe('appearance:changed', cb),
  listSkills: () => ipcRenderer.invoke('skills:list'),
  // images(선택): [{ name, type, data: Uint8Array }] — 포토갤러리용 사진 첨부. 기존 send(text)는 그대로 동작
  send: (text, images) => ipcRenderer.invoke('chat:send', String(text), Array.isArray(images)
    ? images.slice(0, 9).map((i) => ({ name: String(i.name || ''), type: String(i.type || ''), data: i.data instanceof Uint8Array ? i.data : new Uint8Array(0) }))
    : undefined),
  newChat: () => ipcRenderer.invoke('chat:new'),
  // 비서별 대화창·대화 기록
  listChats: () => ipcRenderer.invoke('chats:list'),
  openRoom: (agent) => ipcRenderer.invoke('chats:room', agent ? String(agent) : ''),
  openChat: (id) => ipcRenderer.invoke('chats:open', String(id)),
  deleteChat: (id) => ipcRenderer.invoke('chats:delete', String(id)),
  deleteAllChats: () => ipcRenderer.invoke('chats:delete-all'),
  onChatsChanged: (cb) => subscribe('chats:changed', cb),
  stop: () => ipcRenderer.invoke('chat:stop'),
  respondApproval: (id, allow) => ipcRenderer.invoke('approval:respond', { id: String(id), allow: allow === true }),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  openOfficeFolder: () => ipcRenderer.invoke('office:open'),
  pickOfficeDir: () => ipcRenderer.invoke('office:pick'),
  pickTemplate: () => ipcRenderer.invoke('template:pick'),
  openOutputFolder: () => ipcRenderer.invoke('output:open'),
  listDocs: () => ipcRenderer.invoke('docs:list'),
  openDoc: (name) => ipcRenderer.invoke('docs:open', name),
  docUrl: () => '', // PC는 내려받지 않고 바로 연다
  sheetLinks: () => ipcRenderer.invoke('sheet:links'),
  runScheduleNow: (id) => ipcRenderer.invoke('schedule:run-now', String(id)),
  perfLogin: () => ipcRenderer.invoke('perf:login'),
  webappCheck: (skill, url) => ipcRenderer.invoke('webapp:check', skill, url),
  hopeLogin: () => ipcRenderer.invoke('hope:login'),
  galleryLogin: () => ipcRenderer.invoke('gallery:login'),
  galleryAccount: () => ipcRenderer.invoke('gallery:account'),
  galleryAccountSave: (user, password) => ipcRenderer.invoke('gallery:account-save', String(user), String(password)),
  galleryAccountRemove: () => ipcRenderer.invoke('gallery:account-remove'),
  onUpdateReady: (cb) => subscribe('update:ready', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  // 음성 모드: 녹음은 화면에서, ElevenLabs 요청(키)은 앱 본체에서
  voiceStatus: () => ipcRenderer.invoke('voice:status'),
  voiceTranscribe: (bytes, mime) => ipcRenderer.invoke('voice:transcribe', bytes, mime),
  voiceSpeak: (text) => ipcRenderer.invoke('voice:speak', text),
  voiceTest: (draft) => ipcRenderer.invoke('voice:test', draft),
  voiceVoices: () => ipcRenderer.invoke('voice:voices'),
  voiceKeyStatus: () => ipcRenderer.invoke('voice:key-status'),
  voiceKeySave: (key) => ipcRenderer.invoke('voice:key-save', key),
  voiceKeyRemove: () => ipcRenderer.invoke('voice:key-remove'),
  onVoiceHotkey: (cb) => subscribe('voice:hotkey', cb),
  getUpdateState: () => ipcRenderer.invoke('update:state'),
  onUpdateState: (cb) => subscribe('update:state', cb),
  agentChanged: (name) => ipcRenderer.send('agent:changed', name ? String(name) : ''),
  onEvent: (cb) => subscribe('agent:event', cb),
  onApproval: (cb) => subscribe('approval:request', cb),
  onApprovalCancelAll: (cb) => subscribe('approval:cancel-all', cb),
  onApprovalResolved: (cb) => subscribe('approval:resolved', cb),
  // AI 연결 (키는 저장·삭제만, 화면으로 돌아오지 않는다)
  aiProviders: () => ipcRenderer.invoke('ai:providers'),
  aiKeyStatus: (provider) => ipcRenderer.invoke('ai:key-status', String(provider)),
  aiKeySave: (provider, key) => ipcRenderer.invoke('ai:key-save', String(provider), String(key)),
  aiKeyRemove: (provider) => ipcRenderer.invoke('ai:key-remove', String(provider)),
  aiTest: (draft) => ipcRenderer.invoke('ai:test', draft),
  // 휴대폰 웹 화면 (Tailscale)
  remoteStatus: () => ipcRenderer.invoke('remote:status'),
  remoteNewCode: () => ipcRenderer.invoke('remote:new-code'),
  remoteRemoveDevice: (id) => ipcRenderer.invoke('remote:remove-device', String(id)),
  remoteRemoveAll: () => ipcRenderer.invoke('remote:remove-all'),
  onPerfSaved: (cb) => subscribe('perf:saved', cb),
  openSheet: (skill, url) => ipcRenderer.invoke('sheet:open', skill, url),
});
