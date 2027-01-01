// 비서톡의 Tailscale 주소만 등록한다. 공개는 비서톡에서 연결을 켰을 때 시작한다.
'use strict'
const {join}=require('node:path')
async function main(){
  if(process.argv.length>2)throw Error('인수 없이 실행하세요. 연결을 중지하려면 비서톡에서 연결 끄기를 누르세요.')
  const {registerFunnel}=await import('../funnel-client.mjs')
  const data=await registerFunnel(join(process.env.APPDATA,'사례관리 비서실','비서톡'))
  console.log('등록한 주소: '+data.endpoint+'\n비서실을 다시 켜면 적용됩니다.')
}
main().catch(err=>{console.error(err.message.split('\n')[0]);process.exitCode=1})
