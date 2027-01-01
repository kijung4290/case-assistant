import { app, clipboard, dialog, shell } from 'electron'
import { extname, join } from 'node:path'
import { copyFile, writeFile } from 'node:fs/promises'
import { openable } from '../files.mjs'
import { openTalk } from '../service.mjs'
import { allowed } from '../allowed.mjs'
import { funnel,registerFunnel } from '../funnel-client.mjs'

// 사례관리 비서실 안에서 쓰는 비서톡 본체. 개인용 비서톡과 대화·연결·포트를 나누어 쓴다.
const known=message=>/^[^A-Za-z]*[가-힣]|^(?:AI 서비스|PC|Tailscale|10000번)/.test(message)?message:'작업을 마치지 못했어요. 저장 폴더와 권한을 확인해 주세요.'

export async function openHost({profile,version,parent,emit,screen,fixed=null,device}){
  if(typeof screen!=='function')throw Error('개인정보 검사를 준비하지 못했어요.')
  const folder=join(profile,'기록')
  let lastKey='',closed=false
  const gatewayOptions={
    fixed:fixed?funnel(fixed.endpoint,fixed):null,
    device,
    configure:async()=>{
      const data=await registerFunnel(profile)
      return funnel(data.endpoint,data)
    }
  }
  const talk=await openTalk({folder,port:19437,screen,gatewayOptions,changed:()=>{if(!closed)emit()}})
  function forgetKey(){
    if(lastKey&&clipboard.readText()===lastKey)clipboard.clear()
    lastKey=''
  }
  function keep(text,ms){
    lastKey=text
    clipboard.writeText(text)
    setTimeout(()=>{if(lastKey===text)forgetKey()},ms).unref()
  }
  async function act(action,params,web){
    if(action==='update-status')return {phase:'portable',version}
    if(web&&action==='assistant-start'&&!gatewayOptions.fixed)throw Error('첫 연결은 PC의 비서톡에서 설정하세요.')
    if(web){
      if(!allowed.has(action))throw Error('PC에서만 할 수 있는 작업이에요.')
      return talk.request(action,params)
    }
    if(action==='folder'){
      if(await shell.openPath(folder))throw Error('저장 폴더를 열지 못했어요.')
      return true
    }
    if(action==='open-link'){
      const url=URL.parse(String(params.url||''))
      if(url?.protocol!=='https:'||url.username||url.password)throw Error('열 수 있는 주소는 https뿐이에요.')
      await shell.openExternal(url.href)
      return true
    }
    if(action==='file-open'){
      const file=talk.file(params.file)
      if(!openable(file.name))throw Error('이 형식은 안전을 위해 바로 열지 않아요. 저장한 뒤 여세요.')
      if(await shell.openPath(file.path))throw Error('파일을 열 프로그램을 찾지 못했어요. 저장한 뒤 여세요.')
      return true
    }
    if(action==='file-save'){
      const file=talk.file(params.file),type=extname(file.name).slice(1)
      const result=await dialog.showSaveDialog(parent(),{title:'파일 저장',defaultPath:join(app.getPath('downloads'),file.name),filters:[{name:type.toUpperCase()+' 파일',extensions:[type]}]})
      if(result.canceled)return false
      await copyFile(file.path,result.filePath)
      return true
    }
    if(action==='export'){
      const result=await dialog.showSaveDialog(parent(),{title:'대화 저장',defaultPath:'비서톡 대화.txt',filters:[{name:'텍스트',extensions:['txt']}]})
      if(result.canceled)return false
      await writeFile(result.filePath,'\uFEFF'+await talk.request(action,params),'utf8')
      return true
    }
    if(action==='assistant-invite'){keep(await talk.request(action,params),600000);return true}
    if(action==='assistant-key'){
      const key=/\/mcp\/([\w-]{32})$/.exec(lastKey)?.[1]
      if(!key)throw Error('키를 다시 보여 줄 수 없어요. 초대를 취소하고 주소를 새로 복사해 주세요.')
      clipboard.writeText(key)
      setTimeout(()=>{if(clipboard.readText()===key)clipboard.clear()},600000).unref()
      return true
    }
    if(['assistant-stop','assistant-cancel','assistant-approve'].includes(action))forgetKey()
    if(action==='register'){
      const {id,key}=await talk.request(action,params)
      keep(key,60000)
      return id
    }
    return talk.request(action,params)
  }
  return {
    async request(action,params,{web=false}={}){
      try{return {value:(await act(String(action),params&&typeof params==='object'?params:{},web))??null}}
      catch(e){return {error:known(e.message)}}
    },
    async unread(){return (await talk.request('state')).rooms.reduce((n,r)=>n+(r.hidden||r.observer?0:r.unread),0)},
    busy:()=>talk.busy(),
    resume:()=>talk.resume(),
    close(){if(closed)return;closed=true;forgetKey();talk.close()}
  }
}
