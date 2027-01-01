// 기본 기기의 비공개 443번을 열지 않고, 비서톡이 준비된 경우만 허용하는지 검사한다.
import {strict as assert} from 'node:assert'
import tool from '../office/standard-funnel.cjs'
const suffix='example.ts.net'
const state=id=>({BackendState:'Running',CurrentTailnet:{MagicDNSSuffix:suffix},Self:{ID:id,DNSName:id+'.'+suffix+'.',Online:true}})
const pc=state('pc'),device=state('office-talk')
const host='pc.example.ts.net:10000',address='https://'+host
const cfg={TCP:{443:{HTTPS:true},10000:{HTTPS:true}},AllowFunnel:{[host]:true},
  Web:{[host]:{Handlers:{'/':{Proxy:'http://127.0.0.1:19438'}}},'pc.example.ts.net:443':{Handlers:{'/':{Proxy:'http://127.0.0.1:7788'}}}}}
const check=(a=address,b=pc,c=cfg,d=device,e={})=>tool.ready(a,b,c,d,e)
assert.equal(check(),true)
assert.equal(check('https://pc.example.ts.net'),false)
assert.equal(check(address,pc,cfg,pc),false)
assert.equal(check(address,pc,cfg,{...device,Self:{...device.Self,ID:pc.Self.ID}}),false)
assert.equal(check(address,pc,cfg,{...device,CurrentTailnet:{MagicDNSSuffix:'other.ts.net'}}),false)
assert.equal(check(address,pc,cfg,state('unexpected')),false)
assert.equal(check(address,pc,cfg,{...device,BackendState:'NeedsLogin'}),false)
assert.equal(check(address,pc,{...cfg,AllowFunnel:{}}),false)
assert.equal(check(address,pc,{...cfg,Web:{[host]:cfg.Web['pc.example.ts.net:443']}}),false)
assert.equal(check(address,pc,cfg,device,{TCP:{443:{HTTPS:true}}}),false)
assert.equal(check(address,pc,cfg,device,{Web:{'office-talk.example.ts.net:443':{}}}),false)
const own='office-talk.example.ts.net:443'
const foreground={Foreground:{session:{TCP:{443:{HTTPS:true}},Web:{[own]:cfg.Web[host]},AllowFunnel:{[own]:true}}}}
assert.equal(check(address,pc,cfg,device,foreground),false)
assert.equal(tool.ready(address,pc,cfg,device,foreground,true),true)
assert.equal(tool.ready(address,pc,cfg,device,{},true),false)
foreground.Foreground.session.Web[own]=cfg.Web['pc.example.ts.net:443']
assert.equal(tool.ready(address,pc,cfg,device,foreground,true),false)
// 느린 PC에서 열리는 중인 주소를 끄지 않는다. 조건이 어긋나거나 너무 오래 걸리면 끈다.
const session={Foreground:{session:{TCP:{443:{HTTPS:true}},Web:{[own]:cfg.Web[host]},AllowFunnel:{[own]:true}}}}
const decide=(alive,age,extra,c=cfg)=>tool.decide(alive,age,watching=>tool.ready(address,pc,c,device,extra,watching))
assert.equal(decide(false,0,{}),'open')
assert.equal(decide(false,0,session),'stop')
assert.equal(decide(true,3000,{}),'wait')
assert.equal(decide(true,29000,{}),'wait')
assert.equal(decide(true,31000,{}),'stop')
assert.equal(decide(true,3000,session),'online')
assert.equal(decide(true,9e6,session),'online')
assert.equal(decide(true,3000,{},{...cfg,AllowFunnel:{}}),'stop')
assert.equal(decide(true,3000,foreground),'stop')
// 상태를 한두 번 못 읽은 것으로는 닫지 않고, 조건이 어긋나면 바로 닫는다
assert.deepEqual([tool.giveUp(false,1),tool.giveUp(false,2),tool.giveUp(false,3),tool.giveUp(true,1)],[false,false,true,true])
console.log('통과 · 비서톡 전용 기기·계정·고정 포트 확인, 타 서비스 및 기본 기기 보호')
