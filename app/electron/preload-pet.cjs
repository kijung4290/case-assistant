// 바탕화면 캐릭터 창에 열어 주는 기능 (contextIsolation + sandbox)
'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  onState: (cb) => ipcRenderer.on('pet:state', (_e, s) => cb(s)),
  setIgnore: (v) => ipcRenderer.send('pet:ignore', v === true),
  drag: (phase) => ipcRenderer.send('pet:drag', phase === 'start' ? 'start' : 'end'),
  open: () => ipcRenderer.send('pet:open'),
  menu: () => ipcRenderer.send('pet:menu'),
});
