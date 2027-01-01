// 비서톡 전용 고정 중계(office-talk-bridge)를 이 PC에 등록한다. 비서실이 켜져 있어도 된다.
// 1) node office/setup-relay.cjs            → 장치 키를 만들어 자격 증명 관리자에 두고 PC_HASH를 출력
// 2) relay/를 영문 경로에 복사해 이름 office-talk-bridge, 비밀값 PC_HASH로 배포
// 3) node office/setup-relay.cjs <주소>     → 주소 등록. 비서실을 다시 켜면 적용된다
'use strict'
const {randomBytes,createHash}=require('node:crypto')
const {join}=require('node:path')
const {mkdirSync,writeFileSync,renameSync}=require('node:fs')
const {readCredential,saveCredential}=require('../../app/electron/credential-store.cjs')
const RESOURCE='사례관리비서실-비서톡중계'
async function main(){
  const endpoint=process.argv[2]
  if(endpoint&&!/^https:\/\/office-talk-bridge\.[a-z0-9-]+\.workers\.dev$/.test(endpoint))throw Error('주소를 확인하세요.')
  let key=(await readCredential(RESOURCE))?.password
  if(!/^[\w-]{43}$/.test(key||'')){
    if(endpoint)throw Error('장치 키가 없습니다. 주소 없이 먼저 실행하세요.')
    key=randomBytes(32).toString('base64url')
    await saveCredential(RESOURCE,'device',key)
  }
  if(endpoint){
    const folder=join(process.env.APPDATA,'사례관리 비서실','비서톡'),file=join(folder,'relay.json')
    mkdirSync(folder,{recursive:true})
    writeFileSync(file+'.tmp',JSON.stringify({endpoint}));renameSync(file+'.tmp',file)
  }
  console.log('PC_HASH='+createHash('sha256').update(key).digest('hex'))
}
main().catch(e=>{console.error(e.message);process.exit(1)})
