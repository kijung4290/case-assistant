// 비서톡 화면에 열어 주는 기능은 이것뿐이다. 비서실의 설정·대화·파일 기능은 들어 있지 않다.
const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('talk',{
  request:(action,params)=>ipcRenderer.invoke('talk:request',action,params),
  onUpdate(){},onPhone(){},
  onTheme:callback=>ipcRenderer.on('talk:theme',(_event,night)=>callback(night===true)),
  onChange:callback=>ipcRenderer.on('talk:changed',()=>callback())
})
