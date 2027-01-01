// 고정 연결이 여러 번 끊겨도 포기하지 않고 이어지는지 본다.
import {strict as assert} from 'node:assert'
import {assistantGateway} from '../assistant-gateway.mjs'
let tries=0,closeNow,saves=[{id:'a',hash:'x'}]
const fixed={endpoint:'https://example.test',connect({onReady,onClose}){
  tries++
  closeNow=onClose
  if(tries===1||tries===3)throw Error('중계가 아직 준비되지 않음')
  if(tries===2||tries===13)setTimeout(onReady,1)
  else setTimeout(onClose,1)
  return {close:async()=>{}}
}}
const g=assistantGateway({folder:'.',changed(){},provision(){},deliver(){},inbox(){},fixed,saved:()=>saves,remember(){},forget(){},delay:n=>{assert(n<=6);return 2}})
const until=async f=>{for(let i=0;i<400&&!f();i++)await new Promise(r=>setTimeout(r,5));assert(f())}
await g.start();await until(()=>g.status().phase==='online')
assert(g.find('a'))
closeNow();assert.equal(g.status().phase,'starting');assert(!g.find('a'))
await until(()=>g.status().trouble);await until(()=>g.status().phase==='online')
assert.equal(tries,13);assert(g.find('a'));assert.equal(g.status().trouble,false)
g.stop(true)
const before=tries;closeNow();await new Promise(r=>setTimeout(r,40));assert.equal(tries,before,'끈 뒤에도 다시 연결합니다.')
console.log('통과 · 첫 실행 오류와 10번 연속 실패 뒤에도 다시 연결, 끄면 중단')
process.exit(0)
