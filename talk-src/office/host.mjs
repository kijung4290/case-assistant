import { clipboard, dialog, shell } from 'electron'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { openTalk } from '../service.mjs'
import { allowed } from '../allowed.mjs'
import { relay } from '../relay-client.mjs'
import { funnel } from '../funnel-client.mjs'

// 사례관리 비서실 안에서 쓰는 비서톡 본체. 개인용 비서톡과 대화·연결·포트를 나누어 쓴다.
const tunnel={url:'https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-windows-amd64.exe',hash:'6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'}
const known=message=>/^[^A-Za-z]*[가-힣]|^(?:AI 서비스|PC)/.test(message)?message:'작업을 마치지 못했어요. 저장 폴더와 권한을 확인해 주세요.'

export async function openHost({profile,version,parent,emit,screen,fixed=null,fetchImpl=fetch}){
  if(typeof screen!=='function')throw Error('개인정보 검사를 준비하지 못했어요.')
  const folder=join(profile,'기록'),program=join(profile,'도구','cloudflared.exe')
  let lastKey='',closed=false
  async function connector(){
    const good=data=>createHash('sha256').update(data).digest('hex')===tunnel.hash
    if(good(await readFile(program).catch(()=>'')))return program
    let bytes
    try{
      const response=await fetchImpl(tunnel.url,{signal:AbortSignal.timeout(180000)})
      if(!response.ok)throw Error()
      bytes=Buffer.from(await response.arrayBuffer())
    }catch{throw Error('비서 연결에 쓰는 Cloudflare 프로그램을 받지 못했어요. 인터넷 연결을 확인해 주세요.')}
    if(!good(bytes))throw Error('받은 연결 프로그램이 원본과 달라 사용하지 않았어요.')
    await mkdir(join(profile,'도구'),{recursive:true})
    await writeFile(program+'.tmp',bytes);await rename(program+'.tmp',program)
    return program
  }
  const talk=await openTalk({folder,port:19437,screen,gatewayOptions:{binary:program,...(fixed?{fixed:fixed.key?relay(fixed.endpoint,fixed.key):funnel(fixed.endpoint,{previous:fixed.previous})}:{})},changed:()=>{if(!closed)emit()}})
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
    if(action==='assistant-start'&&!fixed)await connector()
    if(web){
      if(!allowed.has(action))throw Error('PC에서만 할 수 있는 작업이에요.')
      return talk.request(action,params)
    }
    if(action==='folder'){
      if(await shell.openPath(folder))throw Error('저장 폴더를 열지 못했어요.')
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
