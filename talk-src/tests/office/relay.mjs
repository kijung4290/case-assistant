// 실제 중계 주소로 검사한다. 이 PC의 비서실이 고정 연결을 쓰는 동안에는 실행하지 않는다(중계는 한 대만 받아 실제 연결이 끊긴다).
import assert from 'node:assert/strict';import {mkdirSync,copyFileSync} from 'node:fs';import {join} from 'node:path';import {open,at,guard} from './lib.mjs'
guard(85000);let {app,pc,dir,errors,talkPage,log}=await open()
const real=join(process.env.APPDATA,'사례관리 비서실/비서톡/relay.json');mkdirSync(join(dir,'비서톡'),{recursive:true});copyFileSync(real,join(dir,'비서톡/relay.json'))
const call=(url,name,args={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:name==='initialize'?name:'tools/call',params:name==='initialize'?{}:{name,arguments:args}}),signal:AbortSignal.timeout(15000)}).then(async r=>({status:r.status,body:await r.json().catch(()=>null)}))
const quit=()=>Promise.race([app.close(),new Promise(r=>setTimeout(r,6000))])
try{
  await pc.locator('#tabTalk').click();let talk=await talkPage();await at(talk,'agents').click();await at(talk,'assist-list').click()
  await at(talk,'assistant-start').click();await at(talk,'assistant-invite').waitFor();log('전용 고정 주소 연결')
  const url=(await talk.evaluate(()=>window.talk.request('assistant-status'))).value.fixed;assert.equal(url,true)
  // 사용자의 클립보드를 건드리지 않고 주소를 받는다
  const mcp=await app.evaluate(async({clipboard},a)=>{let v='';const w=clipboard.writeText;clipboard.writeText=s=>{v=s};globalThis.__take=()=>v;globalThis.__restore=()=>{clipboard.writeText=w}},0).then(async()=>{await at(talk,'pick-duet').click();await at(talk,'assistant-invite').click();await at(talk,'assistant-cancel').waitFor();return app.evaluate(()=>{const v=globalThis.__take();globalThis.__restore();return v})})
  assert.match(mcp,/^https:\/\/office-talk-bridge\.[a-z0-9-]+\.workers\.dev\/mcp\/[\w-]{32}$/)
  const hi=await call(mcp,'initialize');assert.equal(hi.status,200);assert.equal(hi.body.result.serverInfo.title,'비서톡')
  await talk.locator('.paired',{hasText:'클로드 듀엣'}).waitFor();log('인터넷 커넥터 주소로 듀엣 자리 연결')
  await at(talk,'visit-0').click();await at(talk,'message').fill('연결 시험');await at(talk,'send').click();await at(talk,'approve').click()
  await talk.locator('article.mine').first().waitFor();const box=await call(mcp,'check_inbox');const [q]=JSON.parse(box.body.result.content[0].text).items;assert.equal(q.text,'연결 시험')
  await call(mcp,'send_reply',{id:q.id,text:'시험 답장'});await talk.locator('article:not(.mine)',{hasText:'시험 답장'}).waitFor();log('질문과 답장')
  await quit();assert.equal((await call(mcp,'check_inbox')).status,503)
  ;({app,pc,errors,log}=await open({},dir))
  let back;for(let i=0;i<40&&back?.status!==200;i++){back=await call(mcp,'check_inbox').catch(()=>null);await new Promise(r=>setTimeout(r,700))}
  assert.equal(back.status,200);assert.equal(await pc.locator('#tabOffice').getAttribute('aria-selected'),'true');assert.deepEqual(errors,[])
  log('통과 · 다시 켠 뒤 비서톡 탭을 열지 않아도 저절로 이어짐')
}catch(e){console.log('오류 기록',errors);throw e}finally{await quit()}
process.exit(0)
