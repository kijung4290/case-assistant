// Tailscale 고정 주소를 가짜 tailscale로 검사한다. 실제 설정은 건드리지 않고 밖으로도 나가지 않는다.
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync} from 'node:fs'
import {connect as dial} from 'node:net'
import {openTalk} from '../.build/service.mjs'
import {funnel,funnelAddress,registerFunnel} from '../funnel-client.mjs'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(f,why)=>{for(let i=0;i<300;i++){if(await f())return;await wait(20)}assert.fail(why)}
const host='pc.test.ts.net:10000',endpoint='https://'+host,others={'pc.test.ts.net:8443':{Handlers:{'/':{Proxy:'http://127.0.0.1:8799'}}}}
const pc={up:true,calls:[],config:{TCP:{8443:{HTTPS:true}},Web:{...others},AllowFunnel:{'pc.test.ts.net:8443':true}}}
const run=async args=>{
  if(args[0]==='status')return JSON.stringify({BackendState:pc.up?'Running':'Stopped',Self:{Online:pc.up,DNSName:'pc.test.ts.net.',CapMap:{'funnel-ports?ports=443,8443,10000':[]}},CurrentTailnet:{MagicDNSSuffix:'test.ts.net'},Peer:{example:{ID:'dev1',Online:true,DNSName:'office-talk.test.ts.net.'}}})
  if(pc.broken)throw Error('Tailscale에 연결하지 못함')
  if(args[1]==='status')return JSON.stringify(pc.config)
  pc.calls.push(args.join(' '));await wait(30)
  assert(args.includes('--https=10000'),'다른 번호의 설정을 건드렸습니다: '+args)
  if(args.at(-1)==='off'){delete pc.config.TCP[10000];delete pc.config.Web[host];delete pc.config.AllowFunnel[host]}
  else{pc.config.TCP[10000]={HTTPS:true};pc.config.Web[host]={Handlers:{'/':{Proxy:args.at(-1)}}};pc.config.AllowFunnel[host]=true}
  return ''
}
for(const bad of ['http://pc.test.ts.net:10000','https://pc.test.ts.net','https://pc.test.ts.net:8443','https://pc.test.ts.net.evil.com:10000','https://ts.net.evil:10000'])assert(!funnelAddress.test(bad),bad)
const tmp=join(tmpdir(),'office-talk-tests');mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'funnel-'))
// 검사끼리, 또 켜져 있는 비서실과 포트가 겹치지 않게 빈 포트를 쓴다.
const open=(fixed)=>openTalk({folder,port:0,screen:()=>'',gatewayOptions:{fixed:{...fixed,port:0},delay:()=>40},runner:async()=>assert.fail('비서 앱이 CLI를 실행했습니다.')})
let talk
const api=(a,p)=>talk.request(a,p),phase=async()=>(await api('assistant-status')).phase
const local=()=>pc.config.Web[host].Handlers['/'].Proxy
const call=async(key,name,args={},path='/mcp')=>{
  const r=await fetch(local()+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})})
  return {status:r.status,text:r.status===200?(await r.json()).result.content[0].text:''}
}
try{
  const profile=mkdtempSync(join(tmp,'first-'))
  assert.deepEqual(await registerFunnel(profile,run),{endpoint})
  const occupied=async args=>args[0]==='status'?run(args):JSON.stringify({TCP:{10000:{HTTPS:true}}})
  await assert.rejects(registerFunnel(profile,occupied),/다른 프로그램/)
  await assert.rejects(registerFunnel(profile,async()=>JSON.stringify({BackendState:'Stopped'})),/먼저 켜/)
  assert.deepEqual(pc.calls,[])
  // PC 이름만 바뀌면 새 주소로 옮기고 피클 전용 기기는 남긴다. 다른 네트워크면 남기지 않는다
  const moved=mkdtempSync(join(tmp,'moved-')),relay=join(moved,'relay.json')
  writeFileSync(relay,JSON.stringify({endpoint:'https://old-name.test.ts.net:10000',pickleDevice:'dev1'}))
  assert.deepEqual(await registerFunnel(moved,run),{endpoint,previous:'https://old-name.test.ts.net:10000',pickleDevice:'dev1'})
  assert.equal(JSON.parse(readFileSync(relay,'utf8')).endpoint,endpoint)
  writeFileSync(relay,JSON.stringify({endpoint:'https://pc.other.ts.net:10000',pickleDevice:'dev1'}))
  assert.equal((await registerFunnel(moved,run)).pickleDevice,undefined)
  // 예전 주소에서 승인한 비서
  let origin
  const old={endpoint:'https://previous.example.test',connect({origin:o,onReady}){origin=o;setTimeout(onReady,5);return {close:async()=>{}}}}
  talk=await open(old);await api('assistant-start');await until(async()=>await phase()==='online','예전 중계 준비 실패')
  assert.equal((await api('assistant-status')).via,'tailscale')
  const key=(await api('assistant-invite',{kind:'muse',name:'뮤즈',method:'connector'})).split('/').pop()
  assert.equal((await fetch(origin+'/mcp/'+key,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'ping'})})).status,200)
  const muse=(await api('state')).people.find(p=>p.code==='muse').id,room=await api('start',{members:[muse]})
  await api('send',{id:room,text:'옮기기 전 질문',approved:[muse]})
  talk.close()

  // 주소를 옮겨도 같은 키와 밀린 질문이 그대로 이어진다
  pc.up=false
  talk=await open(funnel(endpoint,{previous:old.endpoint,pickleDevice:'dev1',run,every:60}));talk.resume();await wait(200)
  assert.equal(await phase(),'starting');assert.deepEqual(pc.calls,[],'Tailscale이 꺼져 있는데 주소를 열었습니다.')
  pc.up=true
  await until(async()=>await phase()==='online','Tailscale이 늦게 켜진 뒤 이어지지 않았습니다.')
  assert.equal((await api('assistant-status')).via,'tailscale')
  assert.match(local(),/^http:\/\/127\.0\.0\.1:\d+$/)
  assert.match((await call(key,'check_inbox')).text,/옮기기 전 질문/)
  console.log('통과 · 예전 키와 밀린 질문을 그대로 이어받고, Tailscale이 늦게 켜져도 연결')

  const prompt=await api('assistant-invite',{kind:'pickle',name:'피클'})
  assert(prompt.includes('https://office-talk.test.ts.net/guide'))
  assert(!prompt.includes(':10000'))
  await api('assistant-cancel')
  const mcp=await api('assistant-invite',{kind:'muse',name:'뮤즈2',method:'connector'})
  assert(mcp.startsWith(endpoint+'/mcp/'))
  await api('assistant-cancel')
  assert.throws(()=>funnel(endpoint,{pickleDevice:'wrong',run}).inviteAddress('pickle'),/전용/)
  const bearer={authorization:'Bearer '+key}
  const id=(await (await fetch(local()+'/inbox',{headers:bearer})).json()).items[0].id
  assert.equal((await fetch(local()+'/reply',{method:'POST',headers:bearer,body:JSON.stringify({id,text:'이전 키로 답장'})})).status,200)
  assert((await api('history',{id:room})).items.some(m=>m.content==='이전 키로 답장'))
  console.log('통과 · 기기별 초대 주소, 이전 키로 답장, 잘못된 전용 기기 거절')

  const probe=await fetch(local()+'/mcp',{headers:{accept:'text/event-stream'}});assert.equal(probe.status,405);assert.equal(probe.headers.get('allow'),'POST')
  const shape=await fetch(local()+'/mcp/{{KEY}}',{method:'POST',body:'{}'});assert.equal(shape.status,404);assert.match((await shape.json()).message,/대체 문자열/)
  assert.equal((await call('x'.repeat(32),'check_inbox')).status,404)
  assert.equal((await fetch(local()+'/inbox')).status,401)
  // 본문을 보내지 않고 붙잡는 연결이 몰려도 연결된 비서는 바로 쓴다
  const port=Number(new URL(local()).port),stuck=Array.from({length:30},()=>{const s=dial(port,'127.0.0.1');s.on('error',()=>{});s.write('POST /join HTTP/1.1\r\nHost: x\r\nContent-Length: 100\r\n\r\n');return s})
  await wait(200)
  assert.equal((await fetch(local()+'/inbox',{headers:bearer,signal:AbortSignal.timeout(1500)})).status,200,'붙잡는 연결 때문에 비서가 막혔습니다.')
  stuck.forEach(s=>s.destroy())
  assert.equal(await fetch(local()+'/reply',{method:'POST',headers:bearer,body:'x'.repeat(13*1024*1024)}).then(r=>r.status,()=>413),413)
  assert.equal((await fetch(local()+'/'+'/'.repeat(5000))).status,404)
  let blocked=0
  for(let i=0;i<200;i++)if((await fetch(local()+'/wp-login.php')).status===429)blocked++
  assert(blocked>0,'훑는 요청을 제한하지 않았습니다.')
  assert.equal((await fetch(local()+'/health')).status,200,'훑는 요청 때문에 전용 주소의 상태 확인까지 막혔습니다.')
  assert.equal((await call(key,'check_inbox')).status,200,'훑는 요청 때문에 연결된 비서까지 막혔습니다.')
  console.log('통과 · 키 없는 요청 거절, 훑는 요청이 몰려도 연결된 비서는 사용')

  // 누가 설정을 지워도 다시 열고, 앱만 끝내면 남기고, 사용자가 끄면 닫는다
  delete pc.config.AllowFunnel[host]
  await until(()=>pc.config.AllowFunnel[host]===true,'지워진 주소를 다시 열지 않았습니다.');await until(async()=>await phase()==='online','다시 이어지지 않았습니다.')
  talk.close();await wait(150);assert.equal(pc.config.AllowFunnel[host],true,'앱을 끝낼 때 설정이 지워졌습니다.')
  delete pc.config.TCP[10000];delete pc.config.Web[host];delete pc.config.AllowFunnel[host]
  talk=await open(funnel(endpoint,{run,every:60}));talk.resume();await until(async()=>await phase()==='online','다시 켠 뒤 이어지지 않았습니다.')
  await api('assistant-stop');await until(()=>!pc.config.AllowFunnel[host],'연결을 꺼도 인터넷 주소가 열려 있습니다.')
  await api('assistant-start');await api('assistant-stop');await wait(250);assert(!pc.config.AllowFunnel[host],'켜자마자 끄면 주소가 열린 채 남습니다.')
  console.log('통과 · 지워진 주소 복구, 앱 종료 때 유지, 사용자가 끄면 닫기')

  // Tailscale이 끊긴 동안 꺼도, 다시 켜지면 공개 설정을 닫는다
  await api('assistant-start');await until(async()=>await phase()==='online','다시 켜지지 않았습니다.')
  pc.up=false;const broken=pc.broken=true;await until(async()=>await phase()==='starting','끊김을 알아채지 못했습니다.')
  await api('assistant-stop');await wait(150);assert.equal(pc.config.AllowFunnel[host],true);assert(broken)
  pc.up=true;pc.broken=false;await until(()=>!pc.config.AllowFunnel[host],'끊긴 동안 끄면 인터넷 주소가 열린 채 남습니다.')
  // 그대로 앱까지 꺼졌다면 다음에 켤 때 닫는다
  talk.close();pc.config.TCP[10000]={HTTPS:true};pc.config.Web[host]={Handlers:{'/':{Proxy:'http://127.0.0.1:19438'}}};pc.config.AllowFunnel[host]=true
  talk=await open(funnel(endpoint,{run,every:60}));talk.resume();await until(()=>!pc.config.AllowFunnel[host],'꺼 둔 연결의 공개 설정을 시작할 때 닫지 않았습니다.')
  console.log('통과 · 끊긴 동안 꺼도 주소를 닫음')

  // 다른 프로그램이 쓰는 10000번은 덮어쓰지도, 끄지도 않는다
  pc.config.TCP[10000]={HTTPS:true};pc.config.Web[host]={Handlers:{'/':{Proxy:'http://127.0.0.1:5000'}}};pc.calls.length=0
  await api('assistant-start');await wait(200);assert.notEqual(await phase(),'online');await api('assistant-stop');await wait(100)
  assert.equal(local(),'http://127.0.0.1:5000');assert.deepEqual(pc.calls,[])
  assert.deepEqual(pc.config.Web['pc.test.ts.net:8443'],others['pc.test.ts.net:8443'])
  console.log('통과 · 다른 프로그램의 주소는 그대로 둠')
}finally{talk?.close()}
process.exit(0)
