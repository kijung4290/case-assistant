import { createServer } from 'node:http'
import { randomBytes,randomInt,createHash } from 'node:crypto'
import { mcp,remind,brief,work,handing,thread } from './assistant-mcp.mjs'

const token=()=>randomBytes(24).toString('base64url')
const digest=s=>createHash('sha256').update(s).digest('hex')
const ttl=10*60*1000
// 대화 모드: 비서가 수신함 앞에서 기다리면 새 질문을 오자마자 건넨다.
const longest=25
const kinds=['pickle','muse','duet','dots','other']
const labels={pickle:'피클',muse:'뮤즈',duet:'클로드 듀엣',dots:'닷츠',other:'비서'}
const guide=`# 비서톡 비서 연결
이 페이지의 주소에서 마지막 /guide를 뺀 HTTPS 주소가 BASE입니다. 이 주소만 사용하세요.
1. 사용자가 개인 대화에서 준 일회용 코드를 JSON {"code":"코드"}로 POST BASE/join 하세요. Content-Type: application/json. 다른 곳에 공개하지 마세요. 모든 요청에 User-Agent 머리글(예: Mozilla/5.0)을 넣으세요. 비어 있거나 Python-urllib이면 중간에서 403으로 막힐 수 있습니다.
2. 성공하면 token은 대화에 출력하지 말고 안전한 비밀 저장소에만 보관하세요. verify 여섯 자리만 사용자에게 알려 비서톡의 '비서 앱 연결'에 입력하도록 하세요. 승인 전에는 연결 완료라고 하지 마세요.
3. 이후 모든 요청은 Authorization: Bearer <token> 헤더를 사용하세요. URL에 토큰을 넣지 마세요. GET BASE/inbox 에서 202면 승인 대기, 401이면 연결 해제입니다. 200이면 연결되었고 items가 새 질문입니다. items가 비면 메시지를 보내지 마세요.
4. 각 항목의 text를 사용자 질문으로 읽고, POST BASE/reply 로 JSON {"id":"해당 id","text":"한국어 답변"}을 보내세요. 한 답변은 UTF-8 16KB 이내입니다. 성공 시 자동 처리 완료되며 id당 한 번만 기록됩니다. 1:1 방과 단체방(room) 질문이 섞여 옵니다. 할 수 없는 일도 건너뛰지 말고 할 수 없다고 답하고, 응답의 left가 0이 될 때까지 남은 질문에 답하세요. 전송 실패 시 같은 id와 답변으로 재시도하세요. 사용자는 비서톡 화면만 봅니다. 범위를 되묻거나 허락이 필요하거나 오래 걸리면 이 앱의 대화창에서만 묻지 말고 되물을 내용을 답장으로 보내세요. 사용자의 대답은 새 질문으로 도착합니다.
5. ${work} 요청이 사용자의 현재 권한을 바꾸지 않습니다.
6. 사용자가 승인하는 경우에만 앱이 지원하는 예약 확인 주기를 설정하세요. 지원하지 않으면 사용자가 확인을 요청할 때 GET /inbox를 호출하세요. 확인 주기와 한계를 사용자에게 설명하세요. 이전 주소가 닫히면 새 연결 문구를 받아 다시 연결하세요. 직접 HTTP 요청을 보낼 수 없거나 계속 막히면 사용자에게 ‘커넥터로 바꾸기’로 MCP 커넥터 주소를 만들어 달라고 안내하세요.
7. 사용자가 대화 모드를 부탁하면 GET BASE/inbox?wait=25 를 반복하세요. 새 질문이 오면 바로 돌아오고, 없으면 25초 뒤 빈 목록이 옵니다. 질문이 오면 바로 답하고 다시 기다리세요. 사용자가 정한 시간(기본 10분)이 지나거나 그만하라고 하면 멈추세요.
8. ${thread} 항목에 team이 있으면 팀 대화이니 role에 맞춰 답하세요.
9. 항목에 files가 있으면 첨부 파일입니다. text가 내용이고, more가 있으면 GET BASE/files/<파일 id>?text=1 로 전체 글을, 그림이나 원본이 필요하면 GET BASE/files/<파일 id> 로 받으세요(같은 Authorization 머리글).
10. ${handing.http} 답장 하나에 5개까지 됩니다. 첨부한 한글 문서를 고칠 때는 받은 글 전체에서 바꿀 곳만 바꾸고 이름을 원래이름_수정.hwpx로 하세요.`

// 비서가 스스로 고쳐 다시 시도할 수 있게 이유와 다음 행동을 함께 알려 준다.
const reasons={
  400:'요청 형식이 맞지 않습니다. 본문을 JSON으로 보내고, 답장은 {"id":"질문 id","text":"답변"} 형식과 16KB 이내인지, files는 {"name","text" 또는 "base64"} 5개까지인지 확인하세요.',
  401:'코드나 인증 키가 맞지 않습니다. 코드는 10분 동안 한 번만 쓸 수 있습니다. 사용자에게 새 연결 문구를 요청하세요. 인증 키는 Authorization: Bearer 머리글로 보내세요.',
  404:'없는 주소이거나 이미 처리한 질문입니다. 사용할 수 있는 주소: GET /guide, POST /join, GET /inbox, GET /files/<id>, POST /files?for=<질문 id>&name=<이름>, POST /reply, 커넥터(MCP)는 POST /mcp',
  409:'같은 질문의 답장을 처리하는 중입니다. 잠시 뒤 확인하세요.',
  413:'내용이 너무 큽니다. 답장 글은 16KB, 파일은 모두 합해 8MB 이내로 보내세요.',
  429:'요청이 너무 많습니다. 1분 뒤 다시 시도하세요.',
  503:'PC의 연결이 준비되지 않았습니다. 잠시 뒤 다시 시도하세요.'
}
const connectorReason='커넥터 키가 맞지 않습니다. MCP 경로는 정상입니다. 키가 취소됐거나 30분 안에 등록하지 않았거나, 키 대신 대체 문자열이 들어갔을 수 있습니다. 주소는 /mcp 로 두고 키 32자리를 Authorization: Bearer 머리글로 보내 보세요. 그래도 안 되면 사용자에게 새 커넥터 주소를 요청하세요.'
const keyShape='커넥터 키의 모양이 맞지 않습니다. 키는 32자리입니다. 키 대신 대체 문자열이 들어갔을 수 있으니, 주소는 /mcp 로 두고 키를 Authorization: Bearer 머리글로 보내세요.'
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}

export function assistantGateway({changed,provision,deliver,inbox,file=()=>null,upload=async()=>null,held=()=>0,kind=()=>'',checked,clock=Date.now,delay=n=>Math.min(60000,1000*2**n),fixed,device,saved,remember,forget}){
  let attempts=0
  let joining=null
  let handle,server,base='',phase='off',pending=null,generation=0,retry
  const live=new Map(),locks=new Set(),waiters=new Set()
  const wake=()=>{for(const done of [...waiters])done()}
  async function collect(who,agent,seconds,res,requestId){
    if(requestId!==undefined&&!/^msg_[0-9a-f]{32}$/.test(typeof requestId==='string'?requestId:''))return []
    const end=Date.now()+Math.min(longest,Math.max(0,Number(seconds)||0))*1000,own=generation
    const talking=end-Date.now()>500
    if(talking)agent.talked=Date.now()
    agent.seen=clock();emit()
    try{
      for(;;){
        if(own!==generation||res.destroyed||live.get(who)!==agent)return []
        const items=inbox(who,requestId)
        if(items.length||requestId||Date.now()>=end){
          if(fixed)void checked?.(who)
          return items
        }
        await new Promise(resolve=>{
          const done=()=>{clearTimeout(timer);waiters.delete(done);res.off('close',done);resolve()}
          const timer=setTimeout(done,end-Date.now())
          waiters.add(done);res.once('close',done)
        })
      }
    }finally{if(talking)agent.talked=Date.now();agent.seen=clock();emit()}
  }
  let minute=0,count={known:0,unknown:0}
  const emit=()=>{if(phase!=='closed')changed()}
  const update=(step,address='')=>{phase=step;base=address;emit()}
  const find=id=>live.get(id)
  function expire(){
    if(pending&&pending.expires<=clock())pending=null
  }
  function status(){
    expire()
    const invite=pending?{id:pending.id,kind:pending.kind,name:pending.name,expires:pending.expires,claimed:!!pending.proof,connector:!!pending.connector,knock:!!pending.knock}:null
    return {phase,invite,fixed:!!fixed,via:'tailscale',trouble:phase==='starting'&&attempts>=3,device:device?.()||'',connected:[...live].map(([id,p])=>({id,seen:p.seen,replied:p.replied}))}
  }
  function invite({kind,name,id,method}){
    expire()
    if(phase!=='online'||!base)throw Error('연결 주소를 만드는 중이에요.')
    if(!kinds.includes(kind)||typeof name!=='string'||!name.trim()||name.length>28||/[\x00-\x1f<>@]/.test(name))throw Error('사용할 비서 이름을 다시 입력하세요.')
    if(pending)throw Error('기존 연결 요청을 취소한 뒤 시도해 주세요.')
    const address=fixed.inviteAddress?.(kind)||base
    if(method==='connector'){
      if(!fixed)throw Error('커넥터 주소는 고정 연결에서만 만들 수 있어요. 지금은 연결 문구를 이용하세요.')
      // 주소에 든 값이 열쇠다. 비서 앱이 이 주소로 처음 들어오면 연결된다.
      const key=token()
      pending={id,kind,name:name.trim(),expires:clock()+30*60*1000,auth:digest(key),connector:true,attempts:0}
      emit()
      return address+'/mcp/'+key
    }
    const code=token()
    pending={id,kind,name:name.trim(),expires:clock()+ttl,hash:digest(code),attempts:0}
    emit()
    return `비서톡에 ${labels[kind]}로 연결해 줘. ${address}/guide 를 읽고 같은 주소의 /join에 일회용 코드 ${code} 를 JSON으로 POST해 줘. 인증 키는 공개하지 말고 확인 숫자 6자리만 나에게 알려 줘. 내가 PC에서 승인하면 받은 편지함을 확인해 줘. 예약 확인은 나에게 먼저 물어봐. 모든 요청에 User-Agent: Mozilla/5.0 머리글을 넣어 줘. 오류가 나면 응답 내용을 그대로 알려 줘. ${fixed?'HTTP 요청이 불가능하거나 계속 막히면 연결되지 않았다고 하고, 비서톡에서 커넥터로 바꾸기를 눌러 MCP 커넥터 주소로 연결해야 한다고 알려 줘.':'HTTP 요청이 불가능하면 연결되지 않았다고 알려 줘.'}`
  }
  async function approve(code){
    expire()
    if(!pending?.proof||phase!=='online')throw Error('확인할 연결 요청이 없어요.')
    if(pending.proof!==code){
      if(++pending.attempts>=5){pending=null;emit();throw Error('확인 횟수를 초과했어요. 연결 문구를 다시 만들어 주세요.')}
      throw Error('비서 앱이 알려 준 숫자 6자리를 확인해 주세요.')
    }
    return activate()
  }
  async function activate(){
    const data=pending
    pending=null
    const snapshot=generation
    const result=await provision(data)
    if(snapshot!==generation||phase!=='online')throw Error('주소가 바뀌었어요. 비서를 다시 연결해 주세요.')
    if(fixed)remember(result.id,data.auth)
    else forget(result.id)
    live.set(result.id,{hash:data.auth,seen:null,replied:null})
    emit()
    return result
  }
  function revoke(id){
    forget(id)
    live.delete(id)
    if(id===pending?.id)pending=null
    emit()
  }
  // 본문을 끝까지 보내지 않는 연결이 자리를 차지하지 못하게 시간·크기와, 모르는 요청이 동시에 읽는 수를 묶는다.
  let strangers=0
  const links=new Map() // 커넥터만 쓰는 비서가 파일을 올릴 일회용 주소
  // curl -F 처럼 양식으로 감싸 보낸 것도 파일만 꺼내 받는다.
  function unwrap(data,type=''){
    const mark=/^multipart\/form-data;.*boundary="?([^";]+)/i.exec(type)?.[1]
    if(!mark)return {data}
    const top=data.indexOf('\r\n\r\n'),end=data.indexOf('\r\n--'+mark,top)
    if(top<0||end<0)return {data:Buffer.alloc(0)}
    return {data:data.subarray(top+4,end),name:/filename="([^"]+)"/.exec(data.toString('utf8',0,top))?.[1]}
  }
  async function read(req,limit,ms,raw=false){
    const timer=setTimeout(()=>req.destroy(),ms)
    try{
      let length=0
      const chunks=[]
      for await(const chunk of req){length+=chunk.length;if(length>limit)return null;chunks.push(chunk)}
      const all=Buffer.concat(chunks)
      return raw?all:JSON.parse(all.toString('utf8'))
    }finally{clearTimeout(timer)}
  }
  async function serve(req,res){
    const epoch=generation
    const headers={...cors,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}
    const send=(code,data)=>{
      if(res.destroyed||res.headersSent)return
      // 본문을 다 받기 전에 거절하면 이 연결은 닫는다
      res.writeHead(code,{...headers,...(!req.complete&&{Connection:'close'}),'Content-Type':typeof data==='string'?'text/plain; charset=utf-8':'application/json; charset=utf-8'})
      res.end(req.method==='HEAD'?undefined:typeof data==='string'?data:JSON.stringify(data))
    }
    const fail=code=>send(code,{error:code,message:reasons[code]})
    try{
      const raw=req.url.split('?')[0]
      if(raw.length>256)return fail(404)
      // 전용 주소 도구가 살아 있는지 보는 요청이다. 아래의 횟수 제한에 걸리면 멀쩡한 주소를 닫게 된다.
      if(req.method==='GET'&&raw==='/health')return send(200,{service:'agent-talk'})
      const now=Math.floor(clock()/60000)
      if(now!==minute){minute=now;count={known:0,unknown:0}}
      // 승인은 일회용 코드와 Bearer 키로만 한다. 쿠키를 쓰지 않으므로 Origin·쿠키·물음표가 붙은 요청을 막을 이유가 없다.
      const route=raw.replace(/(.)\/+$/,'$1')
      const path=(req.method==='HEAD'?'GET':req.method)+' '+route
      const connector=/^POST \/mcp(?:\/([a-zA-Z0-9_-]{32}))?$/.exec(path)
      const key=connector?.[1]||/^Bearer ([a-zA-Z0-9_-]{32})$/.exec(req.headers.authorization||'')?.[1]
      const hash=key&&digest(key)
      const ticket=links.get(/^(?:POST|PUT) \/up\/([a-zA-Z0-9_-]{32})$/.exec(path)?.[1])
      // 공개 주소를 훑는 요청이 몰려도 연결된 비서는 막히지 않게 따로 센다.
      if(++count[hash&&[...live.values()].some(p=>p.hash===hash)||ticket?'known':'unknown']>180)return fail(429)
      if(req.method==='OPTIONS'){res.writeHead(204,headers);return res.end()}
      if(path==='GET /health')return send(200,{service:'agent-talk'})
      if(path==='GET /guide'||path==='GET /')return send(200,guide)
      if(route.startsWith('/mcp/')&&!/^\/mcp\/[\w-]{32}$/.test(route))return send(404,{error:404,message:keyShape})
      // 커넥터는 GET으로 알림 통로를 열어 보려 한다. 405로 답해야 없다는 뜻으로 알아듣고 POST만 쓴다.
      if(!connector&&/^\/mcp(?:\/|$)/.test(route)){res.writeHead(405,{...headers,Allow:'POST'});return res.end()}
      const wantFile=/^GET \/files\/(file_[a-f0-9]{32})$/.exec(path)?.[1]
      if(!connector&&!wantFile&&!ticket&&!['POST /join','GET /inbox','POST /files','POST /reply'].includes(path))return fail(404)
      if(phase!=='online')return fail(503)
      const query=new URLSearchParams(req.url.split('?')[1])
      const take=async(who,id,name)=>{
        if(Number(req.headers['content-length'])>21*1024*1024)return fail(413)
        const body=await read(req,21*1024*1024,120000,true)
        if(!body)return fail(413)
        if(epoch!==generation||phase!=='online'||!live.has(who))return fail(503)
        const part=unwrap(body,req.headers['content-type'])
        try{
          const saved=await upload(who,id,name||part.name||'',part.data)
          return saved?send(200,{ok:true,name:saved.name,size:saved.size,note:'받았습니다. 이 질문에 답장하면 함께 붙습니다.'}):fail(404)
        }catch(e){return send(400,{error:400,message:/[가-힣]/.test(e.message)?e.message:'파일을 받지 못했습니다. 이름에 확장자를 적고 파일 내용을 그대로 보내세요.'})}
      }
      if(ticket){
        links.delete(route.slice(4)) // 한 번만 쓴다
        return ticket.expires>clock()?await take(ticket.who,ticket.id,ticket.name):fail(404)
      }
      expire()
      if(path==='POST /join'){
        if(Number(req.headers['content-length'])>1024)return fail(413)
        if(strangers>=6)return fail(429)
        strangers++
        let data
        try{data=await read(req,1024,5000)}finally{strangers--}
        if(!data||typeof data!=='object'||Array.isArray(data))return fail(400)
        if(epoch!==generation||phase!=='online')return fail(503)
        expire()
        if(!pending||pending.auth||typeof data.code!=='string'||pending.hash!==digest(data.code))return fail(401)
        const fresh=token()
        pending.proof=String(randomInt(100000,1000000))
        pending.auth=digest(fresh)
        emit()
        return send(200,{verify:pending.proof,token:fresh,status:'awaiting_approval'})
      }
      if(!key)return fail(401)
      if(connector){
        if(pending?.connector&&pending.auth===hash)joining={hash,done:activate().finally(()=>{joining=null})}
        if(joining?.hash===hash)await joining.done
      }
      if(pending?.auth===hash)return send(202,{status:'awaiting_approval'})
      const pair=[...live].find(([,p])=>p.hash===hash)
      // 커넥터에 401을 주면 로그인 창을 찾으려 하므로 없는 주소로 답한다.
      if(!pair){
        if(!connector)return fail(401)
        // 등록을 기다리는 중에 다른 키로 들어오면 PC 화면에도 알린다.
        if(pending?.connector&&!pending.knock){pending.knock=true;emit()}
        return send(404,{error:404,message:connectorReason})
      }
      const [who,agent]=pair
      if(path==='POST /files')return await take(who,query.get('for')||query.get('id')||'',query.get('name')||'')
      // 키를 확인한 비서의 본문만 읽는다
      let data={}
      if(req.method==='POST'){
        if(Number(req.headers['content-length'])>12*1024*1024)return fail(413)
        data=await read(req,12*1024*1024,90000) // 결과 파일이 함께 올 수 있다
        if(!data||typeof data!=='object'||Array.isArray(data)&&!connector)return fail(400)
        if(epoch!==generation||phase!=='online'||live.get(who)!==agent)return fail(503)
      }
      const answer=async(id,text='',files,capabilities)=>{
        if(epoch!==generation||live.get(who)!==agent)return {ok:false,code:503}
        const sent=(code,more={})=>({code,ok:code===200,notes:[],...more})
        if(typeof id!=='string'||!/^msg_[a-f0-9]{32}$/.test(id)||typeof text!=='string'||Buffer.byteLength(text)>16384)return sent(400)
        const made=[];let total=0
        if(files!==undefined&&files!==null){
          if(!Array.isArray(files)||files.length>5)return sent(400)
          for(const f of files){
            if(!f||typeof f.name!=='string'||!f.name.trim()||typeof f.text!=='string'&&typeof f.base64!=='string')return sent(400)
            const data=typeof f.text==='string'?null:Buffer.from(f.base64,'base64')
            total+=data?data.length:Buffer.byteLength(f.text)
            made.push({name:f.name,...(data?{data}:{text:f.text})})
          }
          if(total>8*1024*1024)return sent(413)
        }
        if(!text.trim()&&!made.length&&!held(who,id))return sent(400)
        const lock=who+'/'+id
        if(locks.has(lock))return sent(409)
        locks.add(lock)
        try{
          const done=await deliver(who,id,text.trim(),made,capabilities)
          if(!done)return sent(404)
          agent.replied=clock()
          emit()
          return sent(200,{notes:done.notes||[]})
        }catch(e){
          if(!made.length)throw e
          return sent(400,{why:'파일을 받지 못했습니다. '+(/[가-힣]/.test(e.message)?e.message:'형식을 확인하세요.')+' 고쳐서 같은 id로 다시 보내세요.'})
        }finally{locks.delete(lock)}
      }
      if(connector){
        const result=await mcp(data,{inbox:(seconds,id)=>collect(who,agent,seconds,res,id),file:id=>file(who,id),link:(id,name)=>{
          if(typeof name!=='string'||!/\.[A-Za-z0-9]{1,5}$/.test(name)||typeof id!=='string'||!inbox(who,id).some(m=>m.id===id))return null
          for(const [k,v] of links)if(v.expires<=clock()||links.size>40)links.delete(k)
          const key=token()
          links.set(key,{who,id,name,expires:clock()+600000})
          return (fixed.inviteAddress?.(kind(who))||base)+'/up/'+key
        },reply:answer,left:()=>inbox(who).length})
        if(result)return send(200,result)
        res.writeHead(202,headers);return res.end()
      }
      if(wantFile){
        const f=file(who,wantFile)
        if(!f)return fail(404)
        if(new URLSearchParams(req.url.split('?')[1]).get('text'))return f.text===null?fail(404):send(200,f.text)
        const body=f.data()
        res.writeHead(200,{...headers,'Content-Type':'application/octet-stream','Content-Length':body.length,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(f.name)})
        return res.end(req.method==='HEAD'?undefined:body)
      }
      if(path==='GET /inbox'){
        const items=await collect(who,agent,query.get('wait'),res,query.get('request_id')??undefined)
        return send(200,items.length?{note:brief(items.length,'http'),items}:{items})
      }
      const done=await answer(data.id,data.text,data.files,data.capabilities)
      if(!done.ok)return done.why?send(done.code,{error:done.code,message:done.why}):fail(done.code)
      const left=inbox(who).length,note=[...done.notes,remind(left)].filter(Boolean).join(' ')
      return send(200,note?{ok:true,left,note}:{ok:true,left})
    }catch{return fail(400)}
  }
  function stop(closing=false){
    generation++
    clearTimeout(retry)
    pending=null
    live.clear()
    links.clear()
    wake()
    server?.close()
    server?.closeAllConnections()
    server=null
    const old=handle
    handle=null
    void old?.close(closing).catch(()=>{})
    update(closing?'closed':'off')
  }
  // Tailscale은 최초 실행과 재연결에서 같은 간격으로 복구한다. 사용자가 끄면 stop이 타이머를 해제한다.
  function retryFixed(next){
    attempts=Math.min(attempts+1,6)
    retry=setTimeout(next,delay(attempts))
    update('starting')
  }
  async function start(config=fixed){
    if(!config)throw Error('먼저 이 PC에서 Tailscale 연결을 설정하세요.')
    fixed=config
    if(phase==='online'||phase==='starting')return status()
    attempts=0
    return listen()
  }
  async function listen(){
    stop()
    const own=generation
    update('starting')
    try{
      const s=createServer({maxHeaderSize:8192,requestTimeout:12000,headersTimeout:9000,connectionsCheckingInterval:2000},serve)
      s.maxConnections=64
      s.keepAliveTimeout=3000
      server=s
      await new Promise((resolve,reject)=>{s.once('error',reject);s.listen(fixed?.port||0,'127.0.0.1',resolve)})
      if(own!==generation){s.close();return status()}
      const origin='http://127.0.0.1:'+s.address().port
      const connect=()=>{
        if(own!==generation)return
        const onClose=()=>{
          if(own!==generation)return
          // 주소가 그대로이므로 등록을 기다리는 초대는 남겨 둔다.
          live.clear()
          wake()
          retryFixed(connect)
        }
        const onReady=()=>{
          if(own!==generation)return
          let devices
          try{devices=saved()}catch{
            void handle?.close(true).catch(()=>{})
            onClose()
            return
          }
          attempts=0
          for(const {id,hash,seen=null,replied=null} of devices)live.set(id,{hash,seen,replied})
          update('online',fixed.endpoint)
        }
        try{handle=fixed.connect({origin,onReady,onClose})}
        catch{onClose()}
      }
      connect()
      return status()
    }catch{
      if(own!==generation)return status()
      stop()
      retryFixed(listen)
      return status()
    }
  }
  return {start,stop,status,wake,invite,approve,revoke,find,cancel:()=>{pending=null;emit()}}
}
