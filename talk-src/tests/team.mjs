// 커넥터(MCP) 연결과 팀 대화를 로컬 서버에서 검사한다. 실제 AI는 부르지 않는다.
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,readFileSync} from 'node:fs'
import {openTalk} from '../.build/service.mjs'
const tmp=join(tmpdir(),'office-talk-tests');mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'team-')),prompts=[]
let now=Date.now(),url,disconnect
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const fixed={endpoint:'https://pc.test.ts.net:10000',connect({origin,onReady,onClose}){
  url=origin;disconnect=onClose
  const timer=setTimeout(onReady,5)
  return {close:async()=>clearTimeout(timer)}
}}
const local=path=>path.replace(fixed.endpoint,url)
const open=()=>openTalk({folder,port:0,screen:t=>/비밀번호/.test(t)?'보내지 않음':'',gatewayOptions:{fixed,delay:()=>20,clock:()=>now},runner:async(_p,code,_c,prompt)=>{prompts.push(prompt);return code+' 의견'}})
let talk=await open()
const api=(a,p)=>talk.request(a,p)
const online=async()=>{for(let i=0;i<80&&(await api('assistant-status')).phase!=='online';i++)await wait(100);assert.equal((await api('assistant-status')).phase,'online')}
const post=async(path,body,headers={})=>{const r=await fetch(local(path),{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},body:JSON.stringify(body)});const t=await r.text();return {status:r.status,body:t?JSON.parse(t):null}}
const rpc=(path,method,params,id=1)=>post(path,{jsonrpc:'2.0',id,method,params})
const tool=async(path,name,args={})=>{const r=await rpc(path,'tools/call',{name,arguments:args});const text=r.body.result.content[0].text;return {error:r.body.result.isError,text,items:text.startsWith('{')?JSON.parse(text).items:[]}}
const idle=async()=>{for(let i=0;i<100&&talk.busy();i++)await wait(30)}
try{
  await api('assistant-start');await online()
  const mcp=await api('assistant-invite',{kind:'duet',name:'듀엣',method:'connector'})
  assert.match(mcp,/\/mcp\/[\w-]{32}$/)
  const secret=mcp.split('/').pop()
  assert(!JSON.stringify(await api('state')).includes(secret))
  const missed=await rpc(mcp.slice(0,-4)+'AAAA','initialize',{});assert.equal(missed.status,404);assert.match(missed.body.message,/MCP 경로는 정상[\s\S]*Bearer/)
  assert.match((await rpc(url+'/mcp/{{KEY}}','initialize',{})).body.message,/대체 문자열/)
  const waitingInvite=(await api('assistant-status')).invite;assert.equal(waitingInvite.connector,true);assert.equal(waitingInvite.knock,true)
  // 중계가 잠깐 끊겼다 이어져도 기다리던 키는 살아 있다
  disconnect()
  for(let i=0;i<80&&(await api('assistant-status')).phase!=='online';i++)await wait(100)
  assert.equal((await api('assistant-status')).invite?.connector,true,'다시 이어지면서 초대가 사라졌습니다.')
  // 앱이 동시에 두 번 들어와도 한 번만 등록된다
  const [hello]=await Promise.all([rpc(mcp,'initialize',{protocolVersion:'2025-06-18'}),rpc(mcp,'tools/list')])
  assert.equal(hello.status,200);assert.equal(hello.body.result.protocolVersion,'2025-06-18');assert.match(hello.body.result.instructions,/check_inbox[\s\S]*비서톡 화면만/)
  assert.equal((await post(mcp,{jsonrpc:'2.0',method:'notifications/initialized'})).status,202)
  assert.deepEqual((await rpc(mcp,'tools/list')).body.result.tools.map(t=>t.name),['check_inbox','get_file','get_upload_link','send_reply'])
  assert.equal((await fetch(local(mcp))).status,405)
  assert.equal((await rpc(url+'/mcp','ping',{})).status,401)
  assert.deepEqual((await post(url+'/mcp',{jsonrpc:'2.0',id:3,method:'ping'},{authorization:'Bearer '+secret})).body.result,{})
  assert.equal((await rpc(mcp,'resources/list')).body.error.code,-32601)
  assert.equal((await post(mcp,[])).body.error.code,-32600)
  const people=(await api('state')).people,duets=people.filter(p=>p.name==='듀엣')
  assert.equal(duets.length,1);assert.equal(duets[0].ready,true);assert.equal(duets[0].code,'duet')
  const code=(await api('assistant-invite',{kind:'pickle',name:'피클'})).match(/코드 ([\w-]{32}) /)[1]
  const join1=await post(url+'/join',{code});const {id:pickle}=await api('assistant-approve',{code:join1.body.verify})
  const inbox=async()=>(await (await fetch(url+'/inbox',{headers:{authorization:'Bearer '+join1.body.token}})).json()).items
  console.log('통과 · 커넥터 주소로 연결, 도구 목록, 틀린 주소 거절, 기존 문구 방식과 함께 사용')

  const duet=duets[0].id,codex=people.find(p=>p.code==='codex').id,park=(await api('state')).park
  const members=[{id:codex,role:'아이디어 내기'},{id:duet,role:'검토하기'},{id:pickle,role:''}]
  for(const bad of [{name:'팀',members:members.slice(0,1)},{name:' ',members},{name:'팀',members:[members[0],{id:park,role:''}]},{name:'팀',members:[members[0],{id:duet,role:'<b>'}]}])await assert.rejects(api('team-create',bad))
  const team=await api('team-create',{name:'기획팀',members,share:true}),approved=[codex,duet,pickle]
  await api('send',{id:team,text:'행사 이름을 정하자',approved});await idle()
  assert.match(prompts.at(-1),/팀 이름: 기획팀[\s\S]*역할: 아이디어 내기/)
  const [q]=(await tool(mcp,'check_inbox')).items
  assert.equal(q.text,'행사 이름을 정하자');assert.equal(q.team.name,'기획팀');assert.equal(q.team.role,'검토하기')
  assert.equal(q.recent,undefined);assert.deepEqual(q.later.map(r=>[r.name,r.text]),[['Codex','codex 의견']]);assert(q.team.members.includes('피클'))
  assert.equal((await tool(mcp,'send_reply',{id:q.id,text:'듀엣 검토'})).error,false)
  assert.equal((await tool(mcp,'send_reply',{id:'msg_x',text:'x'})).error,true)
  const [p]=await inbox();assert.deepEqual(p.later.map(r=>r.text),['codex 의견','듀엣 검토']);assert.equal(p.team.role,'자유롭게 의견 내기')
  // 한 명에게만 보낸 말과 개인정보로 보이는 답은 다른 팀원에게 가지 않는다
  await api('send',{id:team,text:'피클에게만 하는 말',target:pickle,approved});await idle()
  await api('send',{id:team,text:'다음 안건',approved});await idle()
  const next=(await tool(mcp,'check_inbox')).items;assert.deepEqual(next.map(m=>m.text),['다음 안건']);assert(!JSON.stringify(next).includes('피클에게만'))
  await tool(mcp,'send_reply',{id:next[0].id,text:'비밀번호는 시험'})
  assert(!JSON.stringify(await inbox()).includes('비밀번호는'))
  await api('send',{id:team,text:'이어서 정리해 줘',target:codex,approved});await idle()
  assert.match(prompts.at(-1),/이어서 정리해 줘/);assert.match(prompts.at(-1),/듀엣 검토/);assert(!prompts.at(-1).includes('비밀번호는'),'비서 답장 속 개인정보가 다른 AI로 나갔습니다.')
  // 대화 모드: 기다리는 동안 보낸 질문은 바로 받고, 없으면 정한 시간 뒤 빈손으로 돌아온다
  await tool(mcp,'send_reply',{id:(await tool(mcp,'check_inbox')).items[0]?.id||'',text:'정리'})
  let t0=Date.now();assert.equal((await tool(mcp,'check_inbox',{wait_seconds:2})).items.length,0);assert(Date.now()-t0>1800&&Date.now()-t0<6000)
  const solo=await api('start',{members:[duet]}),hold=tool(mcp,'check_inbox',{wait_seconds:25});await wait(900)
  assert.equal((await api('state')).people.find(p=>p.id===duet).listening,true)
  t0=Date.now();await api('send',{id:solo,text:'바로 답해 줘',approved});const [fast]=(await hold).items;assert.equal(fast.text,'바로 답해 줘');assert(Date.now()-t0<2500,'새 질문을 바로 받지 못했습니다.')
  assert.deepEqual((await api('state')).rooms.find(r=>r.id===solo).waiting.map(w=>w.id),[duet])
  await tool(mcp,'send_reply',{id:fast.id,text:'네'});assert.deepEqual((await api('state')).rooms.find(r=>r.id===solo).waiting,[])
  // 다시 켜진 비서가 1:1 질문에만 답하고 끝내지 않게, 단체방에 남은 질문을 매번 알려 준다
  const plain=await api('start',{members:[duet,pickle],title:'둘이 함께'})
  await api('send',{id:plain,text:'단체방 질문',approved});await api('send',{id:solo,text:'1:1 질문',approved})
  const both=JSON.parse((await tool(mcp,'check_inbox')).text)
  assert.deepEqual(both.items.map(m=>[m.text,m.room]),[['단체방 질문','단체방'],['1:1 질문','1:1 방']]);assert.match(both.note,/2개[\s\S]*단체방/)
  assert.match((await tool(mcp,'send_reply',{id:both.items[1].id,text:'네'})).text,/보냈습니다[\s\S]*1개[\s\S]*단체방/)
  assert.equal((await tool(mcp,'send_reply',{id:both.items[0].id,text:'할 수 없어요'})).text,'답장을 보냈습니다.')
  const byHttp=await inbox();let rest=byHttp.length;assert(rest>0)
  for(const m of byHttp){const r=await post(url+'/reply',{id:m.id,text:'네'},{authorization:'Bearer '+join1.body.token});assert.equal(r.body.left,--rest);assert.equal(!!r.body.note,rest>0)}
  console.log('통과 · 1:1과 단체방 구분, 답하지 않은 질문 알림')
  t0=Date.now();const long=fetch(url+'/inbox?wait=3',{headers:{authorization:'Bearer '+join1.body.token}});assert.equal((await long).status,200)
  console.log('통과 · 대화 모드로 새 질문 바로 받기, 기다리는 비서 표시')
  await api('team-update',{id:team,members:members.map(m=>({...m,role:'정리하기'})),share:false})
  await api('send',{id:team,text:'나누지 않는 질문',approved});await idle()
  const last=(await tool(mcp,'check_inbox')).items.at(-1);assert.equal(last.team.role,'정리하기')
  // 함께 보기를 끄면 내 말과 자기 답만 이어 주고, 다른 팀원의 답은 보여 주지 않는다
  assert(last.recent.some(r=>r.text==='다음 안건'));assert(last.recent.every(r=>r.name==='사용자'||r.name.endsWith('(나)')),JSON.stringify(last.recent));assert.equal(last.later,undefined)
  assert(prompts.at(-1).includes('codex 의견')&&!prompts.at(-1).includes('듀엣 검토'))
  await assert.rejects(api('team-update',{id:team,members:members.slice(1),share:true}))
  console.log('통과 · 팀 역할, 앞선 답 공유, 한 명에게 한 말 숨김, 공유 끄기')

  // 뮤즈처럼 주소와 Bearer 키를 따로 쓰는 비서가 앱이 다시 켜져도 두 방의 미답변을 모두 받는다.
  const museUrl=await api('assistant-invite',{kind:'muse',name:'뮤즈',method:'connector'})
  const museCall=async(name,args={})=>{
    const r=await post(url+'/mcp',{jsonrpc:'2.0',id:5,method:'tools/call',params:{name,arguments:args}},{authorization:'Bearer '+museUrl.split('/').pop()})
    assert.equal(r.status,200)
    assert.equal(r.body.result.isError,false)
    return r.body.result.content[0].text
  }
  assert.equal(await museCall('check_inbox'),'새 질문이 없습니다.')
  const muse=(await api('state')).people.find(p=>p.code==='muse')
  const direct=await api('start',{members:[muse.id]}),group=await api('start',{members:[muse.id,pickle],title:'재시작 검사'})
  await api('send',{id:group,text:'재시작 전 질문',target:muse.id,approved:[muse.id]})
  talk.close();talk=await open();talk.resume();await online()
  const back=(await api('state')).people.find(p=>p.id===muse.id)
  assert(back.ready&&back.seen&&!back.listening,'수신함 확인 시각을 잃었거나 대화 모드가 잘못 복원됐습니다.')
  await api('send',{id:direct,text:'재시작 후 질문',approved:[muse.id]})
  const missedItems=JSON.parse(await museCall('check_inbox')).items
  assert.deepEqual(missedItems.map(m=>[m.room,m.chat,m.text]),[['단체방',group,'재시작 전 질문'],['1:1 방',direct,'재시작 후 질문']])
  for(const item of missedItems)await museCall('send_reply',{id:item.id,text:'확인 완료'})
  assert.equal(await museCall('check_inbox'),'새 질문이 없습니다.')
  for(const id of [direct,group])assert.equal((await api('history',{id})).items.at(-1).sender_id,muse.id)
  console.log('통과 · 기존 뮤즈 키로 재시작 전 단체방과 재시작 후 1:1 질문 처리')
  assert.equal((await tool(mcp,'check_inbox')).items.length,1)
  assert.equal((await api('state')).rooms.find(r=>r.id===team).team.roles[duet],'정리하기')
  await api('assistant-revoke',{id:duet});assert.equal((await rpc(mcp,'ping',{})).status,404)
  const late=await api('assistant-invite',{kind:'dots',name:'닷츠',method:'connector'});now+=31*60*1000
  assert.equal((await rpc(late,'initialize',{})).status,404)
  for(const f of ['talk.sqlite','talk.sqlite-wal'])try{assert(!readFileSync(join(folder,f)).includes(secret),'열쇠 원문이 저장됐습니다.')}catch(e){if(e.code!=='ENOENT')throw e}
  console.log('통과 · 다시 켜도 커넥터와 팀 유지, 해제하면 즉시 차단, 30분 뒤 만료, 열쇠 원문 미저장')
}finally{talk.close()}
process.exit(0)
