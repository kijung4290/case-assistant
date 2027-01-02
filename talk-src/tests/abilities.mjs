// 같은 방의 두 비서가 서로 다른 도구를 보고한다. 외부 앱이나 실제 사용자 자료는 쓰지 않는다.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openTalk } from '../.build/service.mjs'
import { parseAbilities,normalize } from '../abilities.mjs'

let base,talk
const folder=mkdtempSync(join(tmpdir(),'abilities-'))
const fixed={endpoint:'https://pc.test.ts.net:10000',connect({origin,onReady}){
  base=origin;onReady();return {close:async()=>{}}
}}
const api=(op,data)=>talk.request(op,data)
async function open(){
  talk=await openTalk({folder,screen:s=>s.includes('비밀')?'차단':'',gatewayOptions:{fixed}})
  await api('assistant-start')
}
async function call(route,key,body,status=200){
  const r=await fetch(base+route,{method:body?'POST':'GET',headers:key?{authorization:'Bearer '+key}:{},body:JSON.stringify(body)})
  assert.equal(r.status,status)
  return r.json()
}
const person=async id=>(await api('state')).people.find(p=>p.id===id)
try{
  await open()
  const invite=await api('assistant-invite',{kind:'pickle',name:'피클'})
  const {token,verify}=await call('/join',null,{code:invite.match(/코드 ([\w-]{32}) /)[1]})
  const {id:a}=await api('assistant-approve',{code:verify})
  const url=await api('assistant-invite',{kind:'muse',name:'뮤즈',method:'connector'})
  const rpc=async(method,params)=>(await call('/mcp',url.split('/').pop(),{jsonrpc:'2.0',id:1,method,params})).result
  const tool=(name,args)=>rpc('tools/call',{name,arguments:args})
  assert((await rpc('tools/list')).tools.find(t=>t.name==='send_reply').inputSchema.properties.capabilities)
  const b=(await api('state')).people.find(p=>p.code==='muse').id
  const id=await api('start',{members:[a,b],title:'점검'}),approved=[a,b]
  const send=(target,task,text='확인',extra={})=>api('send',{id,approved,target,text,task,...extra})
  const readA=async()=>(await call('/inbox',token)).items
  const readB=async()=>JSON.parse((await tool('check_inbox')).content[0].text).items
  const answer=(q,text,capabilities)=>call('/reply',token,{id:q.id,text,capabilities})
  const ask={kind:'discover'},task={kind:'use',tools:['GitHub','PPT 만들기'],fresh:true}
  await assert.rejects(send(undefined,ask),/한 명/)
  await assert.rejects(send(a,ask,'',{approved:[]}),/먼저 확인/)
  await assert.rejects(send(a,task,'비밀'),/차단/)
  await send(a,undefined,'이전 대화')
  const [prev]=await readA()
  assert.equal(prev.report_capabilities,true)
  await answer(prev,'앞 답장')
  await send(a,ask)
  const [q]=await readA()
  assert(!q.recent&&!q.later&&!q.files&&!q.team)
  assert.match(q.text,/커넥터: /)
  await send(b,ask)
  const [m]=await readB()
  assert(!JSON.stringify(m).includes('이전 대화'))
  await call('/reply',token,{id:m.id,text:'가짜',capabilities:{connectors:['가짜'],features:[]}},404)
  assert.equal((await person(a)).abilities,null)
  await answer(q,'커넥터: GitHub, Google Drive, GitHub\n기능: PPT 만들기, 웹 검색')
  const info=(await person(a)).abilities
  assert.deepEqual(info.connectors,['GitHub','Google Drive'])
  assert.deepEqual(info.features,['PPT 만들기','웹 검색'])
  assert.deepEqual(parseAbilities(null,'- **커넥터**: GitHub, <잘못된 이름>\n- 자체 기능: 없음',()=>''),{connectors:['GitHub'],features:[]})
  const other={connectors:['Notion','외부 서비스'],features:['표 분석']}
  assert.equal((await tool('send_reply',{id:m.id,text:'목록입니다.',capabilities:other})).isError,false)
  assert.deepEqual((await person(b)).abilities.features,other.features)
  await answer(q,'중복',other)
  assert.deepEqual((await person(a)).abilities,info)
  await assert.rejects(send(b,task),/다시 선택/)
  await assert.rejects(send(a,task,'확인',{replyTo:prev.id}),/인용/)
  await send(a,task,'공개 변경 사항으로 발표자료 만들기')
  const [job]=await readA()
  assert.deepEqual(job.task,task)
  assert(!job.recent&&!job.later&&!job.report_capabilities)
  assert.match(job.text,/GitHub, PPT 만들기[\s\S]*실제로 호출/)
  assert.equal((await tool('check_inbox')).content[0].text,'새 질문이 없습니다.')
  const result=await call('/reply',token,{id:job.id,text:'완료',files:[{name:'공개.pptx',text:'# 변경 사항\n## 첫째\n- 변경'}]})
  assert.equal(result.left,0)
  const last=(await api('history',{id})).items.at(-1)
  assert.equal(last.files[0].name,'공개.pptx')
  const use={kind:'use',tools:other.connectors,fresh:false}
  await send(b,use)
  const [more]=await readB()
  assert.deepEqual(more.task,use)
  assert(!JSON.stringify(more).includes('공개.pptx'))
  assert(!more.recent)
  await tool('send_reply',{id:more.id,text:'확인했어요.'})
  await send(a,ask)
  await send(a,ask)
  const [old,latest]=await readA()
  await answer(latest,'커넥터: 신규\n기능: 없음')
  await answer(old,'커넥터: 과거\n기능: 없음')
  await send(a,ask)
  await answer((await readA())[0],'커넥터: <script>\n기능: 잘못된 값')
  assert.deepEqual((await person(a)).abilities.connectors,['신규'])
  for(const v of ['*','<b>','user@test.net','x'.repeat(48),'https://bad','비밀'])assert.equal(parseAbilities({connectors:[v],features:[]},'',s=>s==='비밀'),null)
  const limited={connectors:['없음 (예약 실행에서는 개인 커넥터 사용 제한)'],features:['일반 대화']}
  assert.deepEqual(normalize(limited),{connectors:[],features:['일반 대화'],limited:true})
  assert.deepEqual(parseAbilities(limited,'',()=>false),normalize(limited))
  // 개인 대화로 부르는 요청은 예약 확인에서 건너뛰고 지정한 비서에게만 한 건씩 전달한다.
  await send(a,{...ask,direct:true})
  await send(b,{...ask,direct:true})
  const pending=(await api('history',{id})).items.slice(-2)
  assert(pending.every(q=>q.direct&&q.pending))
  const [qa,qb]=pending
  assert.deepEqual(await readA(),[])
  assert.equal((await tool('check_inbox')).content[0].text,'새 질문이 없습니다.')
  assert.equal((await tool('check_inbox',{request_id:qa.id})).content[0].text,'새 질문이 없습니다.')
  const direct=id=>call('/inbox?request_id='+id,token)
  assert.deepEqual((await direct(qb.id)).items,[])
  assert.equal((await direct(qa.id)).items[0].task.direct,true)
  assert.deepEqual((await api('state')).rooms.find(r=>r.id===id).waiting,[])
  await answer(qa,'커넥터: GitHub\n기능: PPT 만들기')
  assert.deepEqual((await direct(qa.id)).items,[])
  assert.deepEqual((await person(a)).abilities.connectors,['신규'])
  assert.deepEqual((await person(a)).directAbilities.connectors,['GitHub'])
  const single=JSON.parse((await tool('check_inbox',{request_id:qb.id})).content[0].text)
  assert.deepEqual(single.items.map(q=>q.id),[qb.id])
  await tool('send_reply',{id:qb.id,text:'커넥터: Notion\n기능: 표 분석'})
  await send(a,{...task,direct:true,fresh:false},'개인 대화 요청')
  const directJob=(await api('history',{id})).items.at(-1)
  await send(a,undefined,'다른 일')
  const common=await readA()
  assert.equal(common.length,1)
  assert(!JSON.stringify(common).includes('개인 대화 요청'))
  await answer(common[0],'네')
  const [only]=(await direct(directJob.id)).items
  assert(only.task.direct&&only.task.fresh&&!only.recent&&!only.later)
  await answer(only,'개인 대화 결과')
  await send(a,undefined,'추가 질문')
  assert(!JSON.stringify(await readA()).includes('개인 대화 결과'))
  talk.close();await open()
  assert.deepEqual((await person(a)).abilities.connectors,['신규'])
  await api('delete-room',{id})
  await api('assistant-reset',{id:a})
  assert.equal((await person(a)).abilities,null)
  assert.equal((await person(a)).directAbilities,null)
  await call('/inbox',token,undefined,401)
  await api('assistant-revoke',{id:b})
  assert.equal((await person(b)).abilities,null)
  console.log('통과 · 비서별 목록, HTTP와 MCP, 여러 기능, 앞 대화 제외, 권한과 재연결')
}finally{talk.close()}
