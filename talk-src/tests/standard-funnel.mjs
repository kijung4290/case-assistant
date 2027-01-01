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
console.log('통과 · 비서톡 전용 기기·계정·고정 포트 확인, 타 서비스 및 기본 기기 보호')
