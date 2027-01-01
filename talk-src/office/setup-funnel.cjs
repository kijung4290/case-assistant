// 비서톡 고정 주소를 이 PC의 Tailscale Funnel(10000번)로 등록한다. 비서실이 켜져 있어도 된다.
// node office/setup-funnel.cjs          → 등록. 비서실을 다시 켜면 그때 인터넷 주소가 열린다
// node office/setup-funnel.cjs --undo   → 등록하기 전 주소로 되돌린다
'use strict'
const {execFileSync}=require('node:child_process')
const {join}=require('node:path')
const {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync}=require('node:fs')
const program='C:\\Program Files\\Tailscale\\tailscale.exe'
const run=(...args)=>JSON.parse(execFileSync(existsSync(program)?program:'tailscale',args,{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024})||'{}')
const folder=join(process.env.APPDATA,'사례관리 비서실','비서톡'),file=join(folder,'relay.json')
const old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{}
function save(data){
  mkdirSync(folder,{recursive:true})
  writeFileSync(file+'.tmp',JSON.stringify(data));renameSync(file+'.tmp',file)
  console.log('등록한 주소: '+data.endpoint+'\n비서실을 다시 켜면 적용됩니다.')
}
try{
  if(process.argv.includes('--undo')){
    if(!old.previous)throw Error('되돌릴 이전 주소가 없습니다.')
    save({endpoint:old.previous,previous:old.endpoint})
  }else{
    const me=run('status','--json')
    if(me.BackendState!=='Running')throw Error('Tailscale을 먼저 켜 주세요.')
    const ports=Object.keys(me.Self.CapMap||{}).map(c=>/funnel-ports\?ports=([\d,-]+)/.exec(c)?.[1]).find(Boolean)||''
    if(!ports.split(',').includes('10000'))throw Error('이 계정은 Funnel 10000번을 쓸 수 없습니다. Tailscale 관리 화면에서 Funnel을 허용해 주세요.')
    const host=me.Self.DNSName.replace(/\.$/,'')+':10000',endpoint='https://'+host
    const now=run('funnel','status','--json')
    if(now.TCP?.['10000']&&now.Web?.[host]?.Handlers?.['/']?.Proxy!=='http://127.0.0.1:19438')throw Error('10000번을 이미 다른 프로그램이 쓰고 있습니다.')
    if(old.endpoint===endpoint)console.log('이미 등록되어 있습니다: '+endpoint)
    else save({endpoint,...(old.endpoint&&{previous:old.endpoint})})
  }
}catch(e){console.error(e.message.split('\n')[0]);process.exit(1)}
