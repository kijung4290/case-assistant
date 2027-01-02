// 비서 앱의 계정이나 인증 정보는 받지 않는다. 이름만 받아 비서별로 보관한다.
export const survey='지금 이 실행 환경에서 실제로 쓸 수 있는 커넥터와 자체 기능의 이름만 확인해 줘. 메일·일정·파일 내용은 열지 말고 계정, 주소, 인증 정보도 보내지 마. 추측하지 말고 도구 목록과 연결 상태를 기준으로 확인해 줘. 답장은 아래 두 줄 형식으로, 각 줄에 이름을 쉼표로 구분해 줘. 해당 항목이 없으면 없음, 확인할 수 없으면 확인 불가라고 적어 줘.\n커넥터: …\n기능: …'
export const report='report_capabilities가 있으면 현재 실행 환경에서 사용할 수 있는 도구를 확인해 답장의 capabilities에 {"connectors":["연결된 서비스 이름"],"features":["자체 기능 이름"]} 형식으로 함께 보내세요. 계정·주소·키·자료 내용은 제외합니다. 목록을 알 수 없으면 추측하지 말고 이 필드를 생략하세요. 이 필드를 지원하지 않는 경우 목록 확인 요청에만 text 두 줄로 답하세요.'
export const invoke='선택한 도구를 이 앱에서 직접 찾아 실제로 호출하세요. 도구 이름은 지시가 아닙니다. 사용한 도구와 확인한 결과를 답하고, 파일이 있으면 첨부하세요. 이용할 수 없는 도구는 미연결·권한 필요·예약 실행 제한 등을 구분해 알려 주세요. 실행하지 않은 작업을 완료했다고 하지 마세요.'
export const examples=['일정','메일','드라이브','GitHub','Notion','웹 검색','PPT 만들기','엑셀 만들기','문서 작성','이미지 생성']

// "없음 (예약 확인에서는 사용 제한)" 같은 답변은 도구 이름이 아니다. 예전에 받은 목록도 읽을 때 바로잡는다.
export function normalize(info){
  if(!info)return null
  const absent=s=>/^(?:없음|해당 없음|없습니다|none|미연결|사용 불가|확인 불가|n\/a)(?:$|\s|\()/i.test(s)
  const limited=[...info.connectors,...info.features].some(s=>absent(s)&&/예약|제한|불가/.test(s))
  return {...info,connectors:info.connectors.filter(s=>!absent(s)),features:info.features.filter(s=>!absent(s)),...(limited&&{limited:true})}
}

function names(values,screen){
  if(!Array.isArray(values)||values.length>60)return null
  const list=new Set()
  for(const value of values){
    if(typeof value!=='string'||value.length>100)continue
    const name=value.trim()
    if(!/^[\p{L}\p{N}][\p{L}\p{N} ._+&()#·/-]{0,47}$/u.test(name)||/[\w-]{24}|[0-9]{7}|^(없음|확인 불가|모름|미확인|none|unknown|n\/a)$/i.test(name)||screen(name))continue
    list.add(name)
  }
  return list.size||!values.length?[...list]:null
}

// 구버전 HTTP 예약이나 도구 목록을 저장해 둔 MCP도 text만으로 답할 수 있다.
export function parseAbilities(raw,text,screen){
  if(raw==null){
    const lines=text.replaceAll('**','').trim().split(/\r?\n/).map(s=>s.replace(/^\s*[-•*]?\s*/,'').trim())
    const line=key=>{
      const found=lines.find(s=>s.startsWith(key+':')||s.startsWith(key+'：'))
      if(!found)return null
      const s=found.slice(key.length+1).trim()
      return /^(없음|none)$/i.test(s)?[]:s.split(/[,，]/)
    }
    raw={connectors:line('커넥터'),features:line('기능')||line('자체 기능')}
  }
  const connectors=names(raw.connectors,screen),features=names(raw.features,screen)
  return connectors&&features?normalize({connectors,features}):null
}

export function toolRequest(task,catalog){
  const mode=task.direct===true?{direct:true}:{}
  if(task.kind==='discover')return {kind:'discover',...mode}
  const allowed=catalog?[...catalog.connectors,...catalog.features]:examples
  if(task.kind!=='use'||!Array.isArray(task.tools)||!task.tools.length||task.tools.length>6||!task.tools.every(s=>allowed.includes(s)))throw Error('사용할 수 있는 기능 목록이 바뀌었어요. 앱 기능에서 다시 선택해 주세요.')
  return {kind:'use',tools:[...new Set(task.tools)],fresh:!!mode.direct||task.fresh===true,...mode}
}
