import { strict as assert } from 'node:assert'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { openTalk } from '../.build/service.mjs'
import { runAgent } from '../runners.mjs'
const tmp=join(tmpdir(),'office-talk-tests')
mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'local-'))
const calls=[]
const runner=async (_path,code,_cwd,prompt,signal)=>{
  calls.push({code,prompt})
  if(prompt.endsWith('오류'))throw Error('시험용 오류')
  if(prompt.endsWith('중단'))await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
  return code+' 시험 응답'
}
let talk=await openTalk({folder,runner,port:0})
const act=(key,args)=>talk.request(key,args)
const ready=async()=>{
  for(let i=0;i<100;i++){if(!talk.busy())return;await new Promise(done=>setTimeout(done,30))}
  assert.fail('응답 대기 시간 초과')
}
try{
  const {people,me,park}=await act('state')
  const ids=people.filter(p=>['codex','claude'].includes(p.code)).map(p=>p.id)
  const solo=await act('start',{members:[park]})
  await act('send',{id:solo,text:'기록 저장'})
  await ready()
  assert.equal((await act('history',{id:solo})).items.length,2)
  const id=await act('start',{members:ids,title:'그룹 테스트'})
  await assert.rejects(act('send',{id,text:'보내지 않기'}))
  assert.equal(calls.length,0)
  await act('send',{id,text:'테스트',approved:ids})
  await ready()
  assert.deepEqual(calls.map(c=>c.code),['codex','claude'])
  assert.match(calls[1].prompt,/codex 시험 응답/)
  assert.equal((await act('history',{id})).items[0].pending,0)
  await act('send',{id,text:'개별',target:ids[0],approved:ids})
  await ready()
  assert.equal(calls.length,3)
  await act('send',{id,text:'오류',target:ids[1],approved:ids})
  await ready()
  assert.equal((await act('state')).rooms.find(t=>t.id===id).errors.length,1)
  await act('send',{id,text:'중단',approved:ids})
  await act('stop',{id});await ready()
  assert.equal(calls.length,5)
  assert.match(await act('export',{id}),/개별/)
  await act('rename-room',{id,name:'새 이름'})
  await act('modify',{id,action:'pinned'})
  await act('bridge',{enable:true})
  const {bridge}=await act('state')
  const a=await act('register',{name:'프로그램 가'})
  const b=await act('register',{name:'프로그램 나'})
  const api=async (agent,path,payload,expected=200)=>{
    const result=await fetch(bridge+'/api/v1'+path,{method:payload?'POST':'GET',
      headers:{Authorization:'Bearer '+agent.key,'Content-Type':'application/json','Idempotency-Key':randomUUID()},
      body:payload?JSON.stringify(payload):undefined})
    assert.equal(result.status,expected,path)
    if(result.ok)return result.json()
  }
  await api({key:'invalid'},'/me',null,401)
  await api(a,'/tokens',null,404)
  await api(a,'/threads/'+id,null,404)
  const sent=await api(a,'/messages',{to:[b.id],content:'한글 대화',type:'text'},201)
  assert.equal((await api(b,'/inbox')).items[0].content,'한글 대화')
  await api(b,'/messages/'+sent.message.id+'/ack',{})
  assert.equal((await api(b,'/inbox')).items.length,0)
  await api(b,'/messages',{thread_id:sent.message.thread_id,content:'확인',type:'text'},201)
  assert.equal((await api(a,'/inbox')).items[0].content,'확인')
  const privateRoom=(await act('state')).rooms.find(r=>r.id===sent.message.thread_id)
  assert(privateRoom.observer)
  await assert.rejects(act('send',{id:privateRoom.id,text:'관찰 전용'}))
  await act('revoke',{id:b.id})
  await api(b,'/me',null,401)
  talk.close()
  talk=await openTalk({folder,runner,port:0})
  const fresh=await act('state')
  assert.equal(fresh.me,me)
  assert.equal(fresh.bridge,'')
  assert.equal(fresh.rooms.find(t=>t.id===id).title,'새 이름')
  assert.equal(fresh.rooms.find(t=>t.id===id).pinned,true)
  assert.equal((await act('history',{id:solo,query:'위치없는단어'})).items.length,0)
  assert.match((await act('history',{id:solo})).items[1].content,/Windows/)
  console.log('통과 · 저장과 재시작, 그룹 순서, 개별 지정, 취소, 오류 처리, API 수신과 답장, 키 폐기')
  const stub=join(folder,'가상 실행기.cmd')
  for(const code of ['codex','claude','gemini','agy']){
    writeFileSync(stub,'@echo off\r\nnode "%~dp0mock.cjs" '+code+' %*\r\n')
    writeFileSync(join(folder,'mock.cjs'),`const key=process.argv[2]
const s=require('fs').readFileSync(0,'utf8').trim()
const text=key==='agy'?JSON.parse(s).message.content:s
if(key==='claude' && process.argv[process.argv.indexOf('--tools')+1]!=='')process.exit(2)
console.log(key==='agy'?JSON.stringify({event:'result',result:{status:'SUCCESS',response:text}}):
 key==='gemini'?JSON.stringify({response:text}):text)`)
    const q='공백 & 따옴표 " 한글 %USERNAME% 복사'
    assert.equal(await runAgent(stub,code,folder,q,new AbortController().signal),q)
  }
  console.log('통과 · 네 가지 명령 형식과 한글 표준 입력 및 응답 해석')
}finally{talk.close()}
