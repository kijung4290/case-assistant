// 비서톡 10000번을 쓸 수 없는 앱을 위해 같은 PC에 독립된 Tailscale 기기를 둔다.
// 비서실이 창 없이 켜고 지킨다(app/electron/talk-device.cjs). 사람이 직접 켜는 것은 --login 등록 때뿐이다.
// 기본 기기에서는 상태만 읽는다. 개인용 443번과 다른 기기의 설정은 바꾸지 않는다.
'use strict'
const {execFileSync,spawn}=require('node:child_process')
const {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync}=require('node:fs')
const {join}=require('node:path')
const {createServer}=require('node:net')
const {setTimeout:wait}=require('node:timers/promises')
const origin='http://127.0.0.1:19438'
const dns=state=>state.Self?.DNSName?.replace(/\.$/,'')
const online=state=>state.BackendState==='Running'&&state.Self?.Online===true

// 기존 PC의 주소·포트·연결 대상과 별도 기기의 소속을 전부 대조한 뒤에만 연다.
function ready(endpoint,pc,config,device,extra,watching=false){
  if(!online(pc)||!online(device)||!pc.Self.ID||!device.Self.ID||pc.Self.ID===device.Self.ID)return false
  const suffix=pc.CurrentTailnet?.MagicDNSSuffix
  if(!suffix||!suffix.endsWith('.ts.net')||device.CurrentTailnet?.MagicDNSSuffix!==suffix)return false
  if(dns(device)!=='office-talk.'+suffix||dns(pc)===dns(device))return false
  const host=dns(pc)+':10000'
  if(endpoint!=='https://'+host||!config.TCP?.['10000']?.HTTPS||config.AllowFunnel?.[host]!==true)return false
  if(config.Web?.[host]?.Handlers?.['/']?.Proxy!==origin)return false
  // 별도 기기도 원래부터 쓰이던 주소가 있으면 덮어쓰지 않는다.
  const ownHost=dns(device)+':443'
  if(extra.TCP?.['443']||extra.Web?.[ownHost]||extra.AllowFunnel?.[ownHost])return false
  const sessions=Object.values(extra.Foreground||{}).filter(s=>s.TCP?.['443']||s.Web?.[ownHost]||s.AllowFunnel?.[ownHost])
  if(!watching)return sessions.length===0
  const active=sessions[0]
  return sessions.length===1&&active.TCP?.['443']?.HTTPS===true&&active.AllowFunnel?.[ownHost]===true&&
    active.Web?.[ownHost]?.Handlers?.['/']?.Proxy===origin
}

// 로그인 직후처럼 PC가 느리면 주소가 열리기까지 오래 걸린다. 조건은 맞고 아직 안 열린 것뿐이면 끄지 않고 기다린다.
function decide(alive,age,check){
  if(!alive)return check(false)?'open':'stop'
  if(check(true))return 'online'
  return age<30000&&check(false)?'wait':'stop'
}

// 한 번 늦거나 읽지 못한 것만으로 열린 주소를 닫지 않는다. 조건이 어긋난 것이 확실하면 바로 닫는다.
const giveUp=(firm,misses)=>firm||misses>=3

async function main(){
  if(process.platform!=='win32')throw Error('Windows에서만 실행할 수 있습니다.')
  const path=join(process.env.ProgramFiles,'Tailscale'),folder=join(process.env.LOCALAPPDATA,'OfficeTalkFunnel')
  const file=join(folder,'tailscaled.state'),cli=join(path,'tailscale.exe')
  const sid=execFileSync(join(process.env.SystemRoot,'System32','whoami.exe'),['/user','/fo','csv','/nh'],{windowsHide:true,encoding:'utf8'}).match(/S-1-[0-9-]+/)?.[0]
  if(!sid)throw Error('Windows 사용자를 확인할 수 없습니다.')
  const socket='--socket=\\\\.\\pipe\\office-talk-funnel-'+sid
  const read=(own,...args)=>JSON.parse(execFileSync(cli,[...(own?[socket]:[]),...args,'--json'],{
    encoding:'utf8',windowsHide:true,timeout:8000,maxBuffer:4194304,stdio:['ignore','pipe','pipe']
  })||'{}')
  const device=()=>read(true,'status')
  const login=process.argv.includes('--login')
  if(!login&&!existsSync(file))throw Error('먼저 --login으로 비서톡 전용 기기를 등록하세요.')
  mkdirSync(folder,{recursive:true})
  let daemon,listener,opened=0
  const alive=p=>p&&p.exitCode===null&&!p.signalCode&&!p.killed
  async function connect(){
    try{return device()}catch{}
    if(!alive(daemon)){
      daemon=spawn(join(path,'tailscaled.exe'),['--windows-mode=dev','--tun=userspace-networking',socket,
        '--statedir='+folder,'--state='+file,'--no-logs-no-support','--port=0'],{
        cwd:folder,windowsHide:true,stdio:'ignore',detached:true
      })
      daemon.on('error',()=>{daemon=null})
      daemon.unref()
    }
    await wait(2500)
    return device()
  }
  if(login){
    const state=await connect()
    if(state.BackendState==='NeedsLogin'){
      execFileSync(cli,[socket,'up','--hostname=office-talk','--accept-dns=false','--accept-routes=false','--unattended','--timeout=12m'],{stdio:'inherit',windowsHide:true})
    }
    const own=device(),pc=read(false,'status')
    const relay=join(process.env.APPDATA,'사례관리 비서실','비서톡','relay.json')
    if(!existsSync(relay))throw Error('먼저 비서톡에서 Tailscale 고정 연결을 켜세요.')
    const config=JSON.parse(readFileSync(relay,'utf8'))
    if(!ready(config.endpoint,pc,read(false,'funnel','status'),own,{}))throw Error('기본 PC와 전용 기기의 이름, 네트워크와 비서톡 연결 상태를 확인하세요.')
    if(config.pickleDevice!==own.Self.ID){
      writeFileSync(relay+'.tmp',JSON.stringify({...config,pickleDevice:own.Self.ID}))
      renameSync(relay+'.tmp',relay)
    }
    console.log('피클 전용 기기를 등록했습니다. 비서실을 다시 켜면 초대 문구에 전용 주소가 들어갑니다.')
    return
  }
  // 비서실이 켠 경우 바뀐 상태를 알리고, 비서실이 끝나면 함께 끝낸다.
  let last=''
  const report=(state,reason='')=>{
    if(last===state+reason)return
    last=state+reason
    if(process.connected)process.send({state,reason})
    else console.log((state==='online'?'연결됨':'잇는 중')+(reason&&' · '+reason))
  }
  process.on('disconnect',()=>process.exit(0))
  // 두 번 켜도 같은 기기를 두 번 감시하지 않는다.
  const lock=createServer(c=>c.destroy())
  const acquired=await new Promise((resolve,reject)=>{
    lock.once('error',err=>err.code==='EADDRINUSE'?resolve(false):reject(err))
    lock.listen(socket.slice('--socket='.length)+'-watch',()=>resolve(true))
  })
  if(!acquired){
    if(process.connected)process.send({state:'other'},()=>process.exit(0))
    else console.log('이미 비서톡 전용 연결 도구가 실행 중입니다.')
    return
  }
  console.log('비서톡 전용 연결을 확인합니다. 끝내려면 Ctrl+C를 누르세요.')
  const stop=()=>{if(alive(listener))listener.kill();listener=null}
  process.on('exit',stop)
  process.on('SIGINT',()=>process.exit(0))
  process.on('SIGTERM',()=>process.exit(0))
  // --bg 없이 열어 감시를 끝내면 공개 설정이 남지 않게 한다.
  let misses=0
  for(;;){
    let step='비서톡이 아직 준비되지 않음',soon=false,firm=false
    try{
      const health=await fetch(origin+'/health',{redirect:'error',signal:AbortSignal.timeout(2500)})
      if(!health.ok||(await health.json()).service!=='agent-talk')throw Error()
      step='전용 기기의 상태를 읽지 못함'
      const {endpoint,pickleDevice}=JSON.parse(readFileSync(join(process.env.APPDATA,'사례관리 비서실','비서톡','relay.json'),'utf8'))
      const own=await connect()
      if(own.BackendState==='NeedsLogin'){step='전용 기기의 로그인이 만료됨. --login으로 다시 등록해야 함';firm=true;throw Error()}
      if(pickleDevice&&pickleDevice!==own.Self.ID){step='등록한 전용 기기와 다름';firm=true;throw Error()}
      const extra=read(true,'funnel','status')
      step='Tailscale 연결이나 비서톡 고정 주소가 준비되지 않음'
      const pc=read(false,'status'),config=read(false,'funnel','status')
      const now=decide(!!alive(listener),Date.now()-opened,watching=>ready(endpoint,pc,config,own,extra,watching))
      if(now==='stop'){firm=true;throw Error()}
      misses=0
      if(now==='online')report('online')
      else soon=true
      if(now==='open'){
        report('starting','주소를 여는 중')
        opened=Date.now()
        listener=spawn(cli,[socket,'funnel','--yes','--https=443',origin],{windowsHide:true,stdio:'ignore'})
        listener.on('error',()=>{listener=null})
      }
    }catch{
      misses++
      if(alive(listener)&&!giveUp(firm,misses))soon=true
      else{stop();misses=0;report('starting',step)}
    }
    // 주소를 여는 동안은 자주 확인해 연결됨을 늦지 않게 알린다.
    await wait(soon?3000:15000)
  }
}
module.exports={ready,decide,giveUp}
if(require.main===module)main().catch(err=>{console.error('비서톡 전용 주소:',err.message.split('\n')[0]);process.exitCode=1})
