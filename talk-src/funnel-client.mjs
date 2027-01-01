import {execFile} from 'node:child_process'
import {existsSync} from 'node:fs'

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

export function funnel(endpoint,{previous,run=command,every=60000}={}){
  if(!funnelAddress.test(endpoint))throw Error('Tailscale 주소를 확인하세요.')
  const host=new URL(endpoint).host
  // 켜기와 끄기가 겹치면 늦게 끝난 쪽이 이기므로 차례대로 한다.
  let line=Promise.resolve()
  const queue=job=>{const next=line.then(job);line=next.catch(()=>{});return next}
  const settings=async()=>{
    const all=JSON.parse(await run(['funnel','status','--json'])||'{}')
    return {used:!!all.TCP?.['10000'],target:all.Web?.[host]?.Handlers?.['/']?.Proxy,open:all.AllowFunnel?.[host]===true}
  }
  const running=async()=>{
    const s=JSON.parse(await run(['status','--json']))
    return s.BackendState==='Running'&&s.Self?.Online!==false&&s.Self?.DNSName?.replace(/\.$/,'')===host.split(':')[0]
  }
  return {endpoint,previous,port,via:'tailscale',connect({origin,onReady,onClose}){
    let closed=false,mine=false,timer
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
      mine=true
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
      return queue(async()=>{if(mine&&!keep&&(await settings()).target===origin)await run(['funnel','--https=10000','off'])})
    }}
  }}
}
