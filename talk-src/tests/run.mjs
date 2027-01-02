// npm test: 본체 검사. 이름을 주면 그 검사만(예: npm test files). npm run test:ui: 화면 검사까지(창이 뜨므로 하나씩 돌린다).
// 비서실 앱의 Electron을 쓰므로 먼저 ../app에서 npm install을 해 둔다.
import {build} from 'esbuild'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {cp,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
const root=join(import.meta.dirname,'..'),out=join(root,'.build');process.chdir(root)
const electron=createRequire(join(root,'../app/package.json'))('electron')
await mkdir(out,{recursive:true})
await build({entryPoints:['service.mjs'],bundle:true,platform:'node',format:'esm',target:'node24',define:{__OFFICE__:'true'},outfile:join(out,'service.mjs')})
await cp('engine/migrations',join(out,'migrations'),{recursive:true})
const run=(name,args,env={},limit=90000)=>new Promise(done=>{
  const t=Date.now(),child=spawn(args[0],args.slice(1),{env:{...process.env,...env},windowsHide:true});let text=''
  child.stdout.on('data',d=>text+=d);child.stderr.on('data',d=>text+=d)
  const timer=setTimeout(()=>{text+='\n시간 초과';child.kill()},limit)
  child.on('close',code=>{clearTimeout(timer);const ok=code===0;console.log((ok?'통과 ':'실패 ')+name+' · '+((Date.now()-t)/1000).toFixed(0)+'초');if(!ok)console.log(text.split('\n').filter(l=>!/Warning/.test(l)).slice(-25).join('\n'));done(ok)})
})
const node={ELECTRON_RUN_AS_NODE:'1'},core=[['대화와 저장','chat.mjs'],['대화방 이름·지우기','rooms.mjs'],['끊김 복구','reconnect.mjs'],['Tailscale 고정 주소','funnel.mjs'],['Tailscale 첫 연결','assistants.mjs'],['비서 고정 연결','assistants.mjs','--fixed'],['커넥터와 팀','team.mjs']]
const results=[]
core.push(['비서별 커넥터와 기능','abilities.mjs'])
core.push(['Tailscale 전용 기기','standard-funnel.mjs'],['파일 첨부와 결과 파일','files.mjs'])
// 메모리가 적은 PC에서도 시간 초과가 나지 않게 셋씩 돌린다
const only=process.argv.slice(2).filter(a=>!a.startsWith('--')),chosen=core.filter(([,file])=>!only.length||only.some(n=>file.includes(n)))
for(let i=0;i<chosen.length;i+=3)results.push(...await Promise.all(chosen.slice(i,i+3).map(([name,file,...a])=>run(name,[electron,join('tests',file),...a],node))))
if(process.argv.includes('--ui'))for(const [name,file] of [['팀과 커넥터 화면','team-ui.mjs'],['비서실 안의 비서톡','office/pc.mjs'],['휴대폰의 비서톡','office/phone.mjs'],['화면에서 파일 주고받기','office/files.mjs']].filter(([,file])=>!only.length||only.some(n=>file.includes(n))))results.push(await run(name,[process.execPath,join('tests',file)]))
console.log(results.every(Boolean)?'모두 통과':'실패한 검사가 있습니다');process.exit(results.every(Boolean)?0:1)
