// 화면 검사용 창. 비서실 없이 비서톡 화면만 띄우고, 가짜 고정 주소를 써서 밖으로 나가지 않는다.
import {app,BrowserWindow,ipcMain,clipboard,session} from 'electron'
import {join} from 'node:path'
import {openTalk} from '../../.build/service.mjs'
const talk=join(import.meta.dirname,'../../../app/talk')
app.setPath('userData',process.env.TALK_TEST_DIR)
// 다른 창에 가려져도 계속 그려야 누르기 검사가 멈추지 않는다
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion')
app.on('window-all-closed',()=>app.quit())
app.whenReady().then(async()=>{
  const allow=p=>p==='clipboard-sanitized-write'
  session.defaultSession.setPermissionRequestHandler((_w,p,done)=>done(allow(p)));session.defaultSession.setPermissionCheckHandler((_w,p)=>allow(p))
  let win,last=''
  const fixed={endpoint:'https://example.test',connect({origin,onReady}){process.env.TALK_FAKE_ORIGIN=origin;setTimeout(onReady,50);return {close:async()=>{}}}}
  const host=await openTalk({folder:join(app.getPath('userData'),'기록'),port:0,gatewayOptions:{fixed,device:()=>process.env.TALK_FAKE_DEVICE||''},changed:()=>win?.webContents.send('talk:changed')})
  globalThis.talkChanged=()=>win?.webContents.send('talk:changed')
  ipcMain.handle('talk:request',async(_e,action,params)=>{
    try{
      if(action==='update-status')return {value:{phase:'portable',version:'0.0.0'}}
      if(action==='assistant-key'){clipboard.writeText(/\/mcp\/([\w-]{32})$/.exec(last)[1]);return {value:true}}
      const value=await host.request(action,params)
      if(action==='assistant-invite'){last=value;clipboard.writeText(value);return {value:true}}
      return {value:value??null}
    }catch(e){return {error:e.message}}
  })
  win=new BrowserWindow({width:1210,height:820,webPreferences:{preload:join(talk,'preload.cjs'),sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  await win.loadFile(join(talk,'dist/index.html'))
  app.on('will-quit',()=>host.close())
})
