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
  listSkills: () => ipcRenderer.invoke('skills:list'),
  send: (text) => ipcRenderer.invoke('chat:send', String(text)),
  newChat: () => ipcRenderer.invoke('chat:new'),
  stop: () => ipcRenderer.invoke('chat:stop'),
  respondApproval: (id, allow) => ipcRenderer.invoke('approval:respond', { id: String(id), allow: allow === true }),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  openOfficeFolder: () => ipcRenderer.invoke('office:open'),
  pickOfficeDir: () => ipcRenderer.invoke('office:pick'),
  pickTemplate: () => ipcRenderer.invoke('template:pick'),
  openOutputFolder: () => ipcRenderer.invoke('output:open'),
  runScheduleNow: (id) => ipcRenderer.invoke('schedule:run-now', String(id)),
  perfLogin: () => ipcRenderer.invoke('perf:login'),
  hopeLogin: () => ipcRenderer.invoke('hope:login'),
  onUpdateReady: (cb) => subscribe('update:ready', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  agentChanged: (name) => ipcRenderer.send('agent:changed', name ? String(name) : ''),
  onEvent: (cb) => subscribe('agent:event', cb),
  onApproval: (cb) => subscribe('approval:request', cb),
  onApprovalCancelAll: (cb) => subscribe('approval:cancel-all', cb),
  onPerfSaved: (cb) => subscribe('perf:saved', cb),
  openSheet: () => ipcRenderer.invoke('sheet:open'),
});
