// 대화방 이름 바꾸기와 지우기. 다른 방·비서 연결에 영향이 없고 파일에도 남지 않는지 본다.
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {openTalk} from '../.build/service.mjs'
const tmp=join(tmpdir(),'office-talk-tests');mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'rooms-')),wait=ms=>new Promise(r=>setTimeout(r,ms));let url
const fixed={endpoint:'https://example.test',connect({origin,onReady}){url=origin;setTimeout(onReady,10);return {close:async()=>{}}}}
const open=()=>openTalk({folder,port:0,gatewayOptions:{fixed},runner:async(_p,code,_c,prompt,signal)=>{if(prompt.endsWith('오래'))await new Promise(r=>signal.addEventListener('abort',r,{once:true}));return code+' 의견'}})
let talk=await open();const api=(a,p)=>talk.request(a,p),state=()=>api('state'),room=async id=>(await state()).rooms.find(r=>r.id===id)
const idle=async()=>{for(let i=0;i<100&&talk.busy();i++)await wait(20);assert(!talk.busy())}
try{
  await api('assistant-start');while((await api('assistant-status')).phase!=='online')await wait(20)
  const code=(await api('assistant-invite',{kind:'pickle',name:'피클'})).match(/코드 ([\w-]{32}) /)[1]
  const join1=await (await fetch(url+'/join',{method:'POST',body:JSON.stringify({code})})).json(),{id:pickle,thread}=await api('assistant-approve',{code:join1.verify})
  const inbox=async()=>(await (await fetch(url+'/inbox',{headers:{authorization:'Bearer '+join1.token}})).json()).items
  const s=await state(),by=c=>s.people.find(p=>p.code===c).id,codex=by('codex'),approved=[codex,by('claude'),pickle]
  const group=await api('team-create',{name:'지울 팀',members:[{id:codex,role:'검토하기'},{id:pickle,role:''}],share:true}),other=await api('start',{members:[codex,by('claude')],title:'남길 방'})
  await api('send',{id:group,text:'지워질글자팀',approved});await api('send',{id:other,text:'남을글자',approved});await idle()
  await api('send',{id:thread,text:'지워질글자일대일',approved})
  // 이름
  await api('rename-room',{id:thread,name:'업무 피클'});assert.equal((await room(thread)).alias,'업무 피클');assert.equal((await state()).people.find(p=>p.id===pickle).name,'피클')
  await api('rename-room',{id:thread,name:' '});assert.equal((await room(thread)).alias,'')
  await api('rename-room',{id:group,name:'새 팀 이름'});assert.equal((await room(group)).title,'새 팀 이름')
  await assert.rejects(api('rename-room',{id:group,name:' '}));await assert.rejects(api('rename-room',{id:group,name:'가'.repeat(61)}));await assert.rejects(api('rename',{id:group,name:'x'}))
  // 지우기
  const old=await inbox();assert.equal(old.length,2)
  assert.equal((await api('delete-room',{id:group})).cleared,false);assert.equal(await room(group),undefined)
  assert.deepEqual((await inbox()).map(m=>m.text),['지워질글자일대일'])
  const late=await fetch(url+'/reply',{method:'POST',headers:{authorization:'Bearer '+join1.token},body:JSON.stringify({id:old[0].id,text:'늦은 답'})});assert.equal(late.status,404)
  await api('delete-room',{id:thread});assert.equal((await inbox()).length,0)
  await assert.rejects(api('delete-room',{id:group}),/이미 지운/);await assert.rejects(api('delete-room',{id:"thr_x' OR 1=1"}))
  const again=await api('start',{members:[pickle]});await api('send',{id:again,text:'다시 보낸 질문',approved});assert.deepEqual((await inbox()).map(m=>m.text),['다시 보낸 질문'],'지운 뒤 새 질문을 받지 못합니다.')
  assert.equal((await api('history',{id:other})).items[0].content,'남을글자')
  // 답변 중에 지우기, 기본 상대 방은 비우고 숨기기
  const solo=await api('start',{members:[codex]});await api('send',{id:solo,text:'지워질글자 오래',approved});assert(talk.busy())
  assert.equal((await api('delete-room',{id:solo})).cleared,true);await idle()
  let r=await room(solo);assert.equal(r.hidden,true);assert.deepEqual(r.errors,[]);assert.equal(r.last,'');assert.equal((await api('history',{id:solo})).items.length,0)
  const park=s.rooms.find(x=>x.peers[0]===s.park).id;await api('send',{id:park,text:'지워질글자도우미'});await idle();await api('delete-room',{id:park});r=await room(park);assert.equal(r.hidden,false);assert.equal(r.last,'')
  talk.close();talk=await open();const after=await state();assert(!after.rooms.some(x=>x.id===group));assert.equal((await api('history',{id:again})).items.length,1);assert.equal(after.rooms.filter(x=>x.id===solo)[0].hidden,true)
  for(const f of readdirSync(folder).filter(f=>/^talk\.sqlite/.test(f)))assert(!readFileSync(join(folder,f)).includes('지워질글자'),f+'에 지운 글이 남았습니다.')
  console.log('통과 · 모든 방 이름 바꾸기, 완전 삭제와 파일 잔여 확인, 다른 방·비서 연결 유지, 답변 중 삭제')
}finally{talk.close()}
process.exit(0)
