import {execFile} from 'node:child_process'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {join} from 'node:path'

// 고정 주소를 Tailscale Funnel로 연다. 인터넷 → Tailscale → 이 PC의 비서톡(127.0.0.1)으로 바로 들어온다.
// 443과 8443은 다른 프로그램이 쓰는 일이 많아 10000번만 쓰고, 이 번호의 설정만 바꾼다.
export const funnelAddress=/^https:\/\/(?:[a-z0-9-]+\.)+ts\.net:10000$/
// 설정은 Tailscale에 저장돼 재부팅 뒤에도 남는다. PC 쪽 포트가 매번 바뀌면 남의 프로그램을 열어 줄 수 있어 고정한다.
const port=19438
const program='C:\\Program Files\\Tailscale\\tailscale.exe'
const command=args=>new Promise((resolve,reject)=>{
  const child=execFile(existsSync(program)?program:'tailscale',args,{windowsHide:true,timeout:30000,maxBuffer:4*1024*1024},(err,out)=>err?reject(err):resolve(out))
  child.stdin?.end()
})

// 첫 연결 버튼과 수동 등록 명령은 같은 검사를 거친다. 여기서는 주소만 저장한다.
export async function registerFunnel(profile,run=command){
  const file=join(profile,'relay.json')
  const old=await readFile(file,'utf8').then(JSON.parse).catch(err=>{
    if(err.code==='ENOENT')return {}
    throw Error('비서톡 연결 설정을 읽지 못했습니다.')
  })
  const status=await run(['status','--json']).catch(()=>{throw Error('Tailscale을 설치하고 로그인한 뒤 다시 시도하세요.')})
  const me=JSON.parse(status)
  if(me.BackendState!=='Running'||!me.Self?.Online)throw Error('Tailscale을 먼저 켜 주세요.')
  const enabled=Object.keys(me.Self.CapMap||{}).some(k=>/funnel-ports\?ports=([\d,-]+)/.exec(k)?.[1].split(',').includes('10000'))
  if(!enabled)throw Error('Tailscale 관리 화면에서 Funnel 10000번을 허용해 주세요.')
  const host=me.Self.DNSName.replace(/\.$/,'')+':10000',endpoint='https://'+host
  if(!funnelAddress.test(endpoint))throw Error('Tailscale 기기 이름을 확인하세요.')
  const now=JSON.parse(await run(['funnel','status','--json'])||'{}')
  if(now.TCP?.['10000']&&now.Web?.[host]?.Handlers?.['/']?.Proxy!=='http://127.0.0.1:'+port)throw Error('10000번을 이미 다른 프로그램이 사용 중입니다.')
  if(old.endpoint===endpoint)return old
  // 이름만 바뀐 같은 네트워크라면 피클 전용 기기 등록은 그대로 쓴다. 실제 일치는 전용 기기 도구가 다시 확인한다.
  const network=s=>typeof s==='string'?s.slice(s.indexOf('.')):''
  const data={endpoint,...(typeof old.endpoint==='string'&&{previous:old.endpoint}),...(typeof old.pickleDevice==='string'&&network(old.endpoint)===network(endpoint)&&{pickleDevice:old.pickleDevice})}
  await mkdir(profile,{recursive:true})
  await writeFile(file+'.tmp',JSON.stringify(data))
  await rename(file+'.tmp',file)
  return data
}

export function funnel(endpoint,{previous,pickleDevice,run=command,every=60000}={}){
  if(!funnelAddress.test(endpoint))throw Error('Tailscale 주소를 확인하세요.')
  const host=new URL(endpoint).host
  // 켜기와 끄기가 겹치면 늦게 끝난 쪽이 이기므로 차례대로 한다.
  let line=Promise.resolve()
  const queue=job=>{const next=line.then(job);line=next.catch(()=>{});return next}
  const settings=async()=>{
    const all=JSON.parse(await run(['funnel','status','--json'])||'{}')
    return {used:!!all.TCP?.['10000'],target:all.Web?.[host]?.Handlers?.['/']?.Proxy,open:all.AllowFunnel?.[host]===true}
  }
  // 사용자가 끄면 주소를 닫는다. Tailscale이 끊겨 있어 닫지 못했으면 다시 켜지거나 닫힐 때까지 계속 시도한다.
  let wanted=false,last='http://127.0.0.1:'+port,again
  const shut=()=>{
    clearTimeout(again)
    return queue(async()=>{
      if(wanted)return
      try{
        if((await settings()).target===last)await run(['funnel','--https=10000','off'])
      }catch{again=setTimeout(shut,every);again.unref?.()}
    })
  }
  let pickleAddress
  function inviteAddress(kind){
    if(kind!=='pickle'||!pickleDevice)return endpoint
    if(!pickleAddress)throw Error('피클 전용 Tailscale 기기의 연결을 확인한 뒤 잠시 후 다시 시도하세요.')
    return pickleAddress
  }
  const running=async()=>{
    const s=JSON.parse(await run(['status','--json']))
    // 다음 초대를 다른 기기로 보내지 않도록 등록한 기기 ID와 같은 네트워크의 이름을 함께 확인한다.
    const expected='office-talk.'+s.CurrentTailnet?.MagicDNSSuffix
    const peer=pickleDevice&&Object.values(s.Peer||{}).find(p=>p.ID===pickleDevice&&p.Online===true)
    pickleAddress=peer&&peer.DNSName===expected+'.'&&host.endsWith('.'+s.CurrentTailnet.MagicDNSSuffix+':10000')?'https://'+expected:null
    return s.BackendState==='Running'&&s.Self?.Online!==false&&s.Self?.DNSName?.replace(/\.$/,'')===host.split(':')[0]
  }
  return {endpoint,previous,port,via:'tailscale',inviteAddress,shut,connect({origin,onReady,onClose}){
    let closed=false,timer
    wanted=true;last=origin
    const end=()=>{if(closed)return;closed=true;clearTimeout(timer);onClose()}
    const good=async()=>{
      if(!await running())return false
      const now=await settings()
      return now.open&&now.target===origin
    }
    const watch=()=>{timer=setTimeout(async()=>{
      const ok=await good().catch(()=>false)
      if(closed)return
      if(ok)watch();else end()
    },every)}
    void queue(async()=>{
      if(closed)return
      if(!await running())throw Error('Tailscale이 꺼져 있습니다.')
      const now=await settings()
      if(now.used&&now.target!==origin)throw Error('10000번을 다른 프로그램이 쓰고 있습니다.')
      if(closed)return
      if(!now.open||now.target!==origin)await run(['funnel','--bg','--yes','--https=10000',origin])
      if(!await good())throw Error('주소가 열리지 않았습니다.')
    }).then(()=>{if(closed)return;onReady();if(!closed)watch()},err=>{
      if(!closed)console.error('비서톡 Tailscale 연결:',err.message.split('\n')[0])
      end()
    })
    // 사용자가 연결을 끄면 인터넷 주소도 닫는다. 앱만 끝낼 때(keep)는 다음 실행을 위해 설정을 남긴다.
    return {close(keep=false){
      closed=true
      clearTimeout(timer)
      if(keep)return queue(async()=>{})
      wanted=false
      return shut()
    }}
  }}
}
