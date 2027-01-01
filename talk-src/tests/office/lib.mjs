import {createRequire} from 'node:module';import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os'
// 설치된 비서실과 겹치지 않게 시험용 설정 폴더로 실제 앱을 띄운다
const here=import.meta.dirname,need=createRequire(join(here,'../../../app/package.json')),pw=need('playwright-core')
export const shots=join(tmpdir(),'office-talk-tests');mkdirSync(shots,{recursive:true})
export const {chromium,devices}=pw
export async function open(settings={},again){
  const dir=again||mkdtempSync(join(tmpdir(),'office-talk-'))
  if(!again)writeFileSync(join(dir,'settings.json'),JSON.stringify({deskPet:false,theme:'light',remote:{enabled:false,port:18795,devices:[]},...settings}))
  const exe=need('electron')
  const app=await pw._electron.launch({executablePath:exe,args:[process.env.OFFICE_TEST_APP||here],env:{...process.env,OFFICE_TEST_DIR:dir},timeout:45000})
  const pc=await app.firstWindow();pc.setDefaultTimeout(15000)
  const errors=[];pc.on('pageerror',e=>errors.push('비서실 '+e.message))
  const t0=Date.now()
  const talkPage=async()=>{for(let i=0;i<60;i++){const p=app.context().pages().find(p=>p.url().includes('/talk/dist/index.html'));if(p){p.setDefaultTimeout(12000);return p}await new Promise(r=>setTimeout(r,250))}throw Error('비서톡 화면을 찾지 못함')}
  const shown=()=>app.evaluate(({BrowserWindow})=>{const w=BrowserWindow.getAllWindows().find(w=>w.contentView.children.length>0);return w?w.contentView.children.filter(v=>v.webContents&&v.webContents!==w.webContents).map(v=>({visible:v.getVisible(),...v.getBounds()})):[]})
  return {app,pc,dir,errors,talkPage,shown,log:m=>console.log(((Date.now()-t0)/1000).toFixed(1)+'초',m)}
}
export const at=(p,k)=>p.locator('[data-guide="'+k+'"]:visible').first()
export const guard=ms=>setTimeout(()=>{console.log('시간 초과');process.exit(1)},ms).unref()
