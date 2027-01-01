import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {openTalk} from '../.build/service.mjs'
const tmp=join(tmpdir(),'office-talk-tests')
mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'assistants-'))
// --network는 실제 임시 주소를 연다. TALK_CLOUDFLARED에 cloudflared.exe 경로를 지정한다.
const remote=process.argv.includes('--network')
const fixed=process.argv.includes('--fixed')
let worker
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let url,now=Date.now()
const options={binary:process.env.TALK_CLOUDFLARED,clock:()=>now}
if(fixed){
  const {relay}=await import('../relay-client.mjs')
    const {Miniflare,convertV4MiniflareOptions}=await import('miniflare')
    const {randomBytes,createHash}=await import('node:crypto')
    const key=randomBytes(32).toString('base64url')
    worker=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:join(import.meta.dirname,'../relay/worker.mjs'),compatibilityDate:'2026-10-08',
      durableObjects:{BRIDGE:{className:'TalkBridge',useSQLite:true}},bindings:{PC_HASH:createHash('sha256').update(key).digest('hex')}}))
    url=(await worker.ready).origin
    options.fixed=relay(url,key)
}else if(!remote){
  options.tunnel=({origin,onReady})=>{
    url=origin
    const signal=new AbortController()
    void onReady('https://agent-talk-test.trycloudflare.com',signal.signal)
    return {close:async()=>signal.abort()}
  }
  options.pingEndpoint=async()=>new Response('{"service":"agent-talk"}')
}
let talk=await openTalk({folder,gatewayOptions:options,runner:async()=>{assert.fail('비서 앱이 CLI를 실행했습니다.')}})
const api=(name,p)=>talk.request(name,p)
async function start(){
  await api('assistant-start')
  for(let i=0;i<160;i++){
    const {phase}=await api('assistant-status')
    if(phase==='online')return
    if(phase==='failed')break
    await wait(500)
  }
  assert.fail('외부 연결 실패')
}
const request=async (route,token,payload,status=200)=>{
  const response=await fetch(url+'/'+route,{method:payload?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(18000)})
  assert.equal(response.status,status,route+' 응답 오류')
  if(route==='guide')return response.text()
  return response.json()
}
async function pair(kind,name,id){
  const prompt=await api('assistant-invite',{kind,name,id})
  if(remote)url=prompt.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)[0]
  const code=prompt.match(/코드 ([\w-]{32}) /)[1]
  const {token,verify}=await request('join',null,{code})
  await request('join',null,{code},401)
  await request('inbox',token,null,202)
  await assert.rejects(api('assistant-approve',{code:'000000'}))
  const result=await api('assistant-approve',{code:verify})
  assert(!JSON.stringify(await api('state')).includes(token))
  return {...result,token}
}
try{
  await start()
  const a=await pair('pickle','피클')
  const b=await pair('muse','뮤즈')
  assert.match(await request('guide'),/비서톡/)
  // 비서가 브라우저 방식으로 보내거나 주소를 조금 다르게 적어도 막지 않는다 (뮤즈 403)
  for(const [path,init] of [['/guide?from=muse',{}],['/guide/',{}],['/',{}],['/guide',{headers:{origin:'https://example.com',cookie:'a=b'}}],['/guide',{method:'HEAD'}],['/join',{method:'OPTIONS'}]]){
    const r=await fetch(url+path,init);assert(r.ok,path+' '+r.status);assert.equal(r.headers.get('access-control-allow-origin'),'*')
  }
  const plain=await fetch(url+'/inbox?x=1',{headers:{authorization:'Bearer '+a.token,origin:'https://example.com'}});assert.equal(plain.status,200)
  const wrong=await fetch(url+'/join',{method:'POST',body:'{"code":"x"}'});assert.equal(wrong.status,401);assert.match((await wrong.json()).message,/새 연결 문구/)
  assert.match((await (await fetch(url+'/nothing')).json()).message,/GET \/guide/)
  await request('api/v1/principals',a.token,null,404)
  await request('inbox',null,null,401)
  const group=await api('start',{members:[a.id,b.id],title:'예시 대화'})
  await assert.rejects(api('send',{id:group,text:'승인 전'}))
  const send=(id,text,target)=>api('send',{id,text,target,approved:[a.id,b.id]})
  await send(a.thread,'개별 질문')
  await send(group,'지정 질문',a.id)
  await send(group,'모두에게')
  const mine=await request('inbox',a.token)
  const other=await request('inbox',b.token)
  assert.deepEqual(mine.items.map(m=>m.text),['개별 질문','지정 질문','모두에게'])
  assert.deepEqual(other.items.map(m=>m.text),['모두에게'])
  const reply={id:mine.items[0].id,text:'예시 답변'}
  await request('reply',b.token,reply,404)
  await request('reply',a.token,reply)
  await request('reply',a.token,reply)
  const {items}=await api('history',{id:a.thread})
  assert.equal(items.length,2)
  assert.equal(items[0].pending,0)
  assert.equal(items[1].content,'예시 답변')
  assert.equal((await request('inbox',a.token)).items.length,2)
  await request('reply',b.token,{id:other.items[0].id,text:'그룹 답변'})
  assert.equal((await api('history',{id:group})).items.at(-1).sender_id,b.id)
  await api('assistant-revoke',{id:b.id})
  await request('inbox',b.token,null,401)
  console.log('통과 · 일회용 초대, 승인, 수신 분리, 대화방 답장, 중복 방지, 폐기')
  await api('assistant-stop')
  await assert.rejects(send(a.thread,'끊은 뒤'))
  if(!remote){
    talk.close()
    talk=await openTalk({folder,gatewayOptions:options})
    talk.resume()
    assert.equal((await api('assistant-status')).phase,'off','끈 연결이 저절로 켜졌습니다.')
    await start()
    if(fixed){
      talk.close()
      talk=await openTalk({folder,gatewayOptions:options})
      talk.resume()
      for(let i=0;i<60&&(await api('assistant-status')).phase!=='online';i++)await wait(250)
      assert.equal((await api('assistant-status')).phase,'online','켜 둔 연결이 저절로 이어지지 않았습니다.')
      const restored=(await api('state')).people.find(p=>p.id===a.id)
      assert(restored.seen&&restored.replied&&!restored.listening)
      assert.equal((await request('inbox',a.token)).items.length,2)
      await request('inbox',b.token,null,401)
      await api('assistant-reset',{id:a.id})
      await request('inbox',a.token,null,401)
      console.log('통과 · 고정 주소에서 이전 승인 자동 복원, 끄면 유지, 키 폐기')
    }
    const re=await pair('pickle','피클',a.id)
    assert.equal(re.thread,a.thread)
    const fresh=(await api('state')).people.find(p=>p.id===a.id)
    assert(!fresh.seen&&!fresh.replied,'새 연결에 이전 키의 확인 기록이 남았습니다.')
    await request('inbox',a.token,null,401)
    assert.equal((await request('inbox',re.token)).items.length,0)
    assert.equal((await api('history',{id:a.thread})).items.length,2)
    await api('assistant-invite',{kind:'other',name:'기타'})
    now+=610000
    assert.equal((await api('assistant-status')).invite,null)
    console.log('통과 · 초대 만료, 재연결, 이전 대화 유지 및 과거 기록 분리')
  }
 }finally{
  talk.close()
  await worker?.dispose()
}
