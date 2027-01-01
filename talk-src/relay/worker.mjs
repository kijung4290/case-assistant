import { DurableObject } from 'cloudflare:workers'

// 각 요청은 인증된 PC로만 전달한다. 대화나 접속 키를 중계 서버에 기록하지 않는다.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'600'}
const headers={...cors,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}
const reasons={401:'코드나 인증 키가 맞지 않습니다. Authorization: Bearer 머리글을 확인하세요.',403:'허용되지 않은 요청입니다.',404:'없는 주소입니다. 사용할 수 있는 주소: GET /guide, POST /join, GET /inbox, POST /reply, 커넥터(MCP)는 POST /mcp',413:'내용이 너무 큽니다.',503:'사용자의 PC 앱이 꺼져 있거나 연결이 준비되지 않았습니다. 잠시 뒤 다시 시도하세요.',504:'PC의 응답이 늦습니다. 잠시 뒤 다시 시도하세요.'}
const fail=status=>Response.json({error:status,message:reasons[status]},{status,headers})
const routes=new Set(['GET /','GET /health','GET /guide','POST /join','GET /inbox','POST /reply'])
// 비서 앱의 커넥터(MCP). 주소에 든 열쇠는 PC가 확인하고, 여기서는 모양만 본다.
const connector=/^\/mcp(?:\/[\w-]{32})?$/
async function authorized(req,env){
  const key=req.headers.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]
  if(!key||!env.PC_HASH)return false
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===env.PC_HASH
}
export default {
  async fetch(req,env){
    const pathname=new URL(req.url).pathname.replace(/(.)\/+$/,'$1')
    const method=req.method==='HEAD'?'GET':req.method
    // 승인은 코드와 Bearer 키로만 하므로 출처나 쿠키로 거르지 않는다. PC 연결(/pc)만 따로 엄격히 본다.
    if(method==='OPTIONS'&&pathname!=='/pc')return new Response(null,{status:204,headers})
    if(pathname.startsWith('/mcp/')&&!connector.test(pathname))return Response.json({error:404,message:'커넥터 키의 모양이 맞지 않습니다. 키는 32자리입니다. 키 대신 대체 문자열이 들어갔을 수 있으니, 주소는 /mcp 로 두고 키를 Authorization: Bearer 머리글로 보내세요.'},{status:404,headers})
    if(connector.test(pathname)){
      if(req.headers.has('Upgrade'))return fail(403)
      if(req.method!=='POST')return new Response(null,{status:405,headers:{...headers,Allow:'POST'}})
      if(Number(req.headers.get('content-length'))>65536)return fail(413)
      try{return await env.BRIDGE.getByName('desktop').fetch(req)}catch{return fail(503)}
    }
    if(pathname==='/pc'){
      if(req.method!=='GET'||req.headers.has('origin')||req.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!await authorized(req,env))return fail(403)
    }else{
      if(!routes.has(method+' '+pathname)||req.headers.has('Upgrade'))return fail(404)
      if((pathname==='/inbox'||pathname==='/reply')&&!/^Bearer [\w-]{32}$/.test(req.headers.get('Authorization')||''))return fail(401)
      if(req.method==='POST'){
        if(Number(req.headers.get('content-length'))>65536)return fail(413)
      }
    }
    try{return await env.BRIDGE.getByName('desktop').fetch(req)}
    catch{return fail(503)}
  }
}
export class TalkBridge extends DurableObject {
  pending=new Map()
  async fetch(req){
    const pathname=new URL(req.url).pathname.replace(/(.)\/+$/,'$1')
    if(pathname==='/pc'){
      const [client,server]=Object.values(new WebSocketPair())
      for(const old of this.ctx.getWebSockets())old.close(1000,'교체')
      this.ctx.acceptWebSocket(server)
      return new Response(null,{status:101,webSocket:client})
    }
    const pc=this.ctx.getWebSockets().find(socket=>socket.readyState===1)
    if(!pc||this.pending.size>=24)return fail(503)
    const id=crypto.randomUUID()
    const body=req.method==='POST'?await req.text():undefined
    if(body&&body.length>65536)return fail(413)
    const auth=req.headers.get('Authorization')||''
    const wait=pathname==='/inbox'?Math.min(25,Math.max(0,Number(new URL(req.url).searchParams.get('wait'))||0)):0
    const msg=JSON.stringify({id,path:pathname==='/'?'/guide':pathname,method:req.method==='HEAD'?'GET':req.method,auth,body,wait})
    let timer
    try{
      return await new Promise(resolve=>{
        timer=setTimeout(()=>resolve(fail(504)),40000)
        this.pending.set(id,{resolve,pc})
        pc.send(msg)
      })
    }finally{clearTimeout(timer);this.pending.delete(id)}
  }
  webSocketMessage(socket,raw){
    if(typeof raw!=='string'||raw.length>1500000)return
    let response
    try{response=JSON.parse(raw)}catch{return}
    const request=this.pending.get(response?.id)
    if(!request||request.pc!==socket)return
    const {status,text,plain}=response
    request.resolve(new Response(text||null,{status,headers:{...headers,'Content-Type':plain?'text/plain; charset=utf-8':'application/json; charset=utf-8'}}))
  }
  webSocketClose(ws,code){
    for(const q of this.pending.values())if(q.pc===ws)q.resolve(fail(503))
    if(code!==1006)ws.close()
  }
  webSocketError(ws){this.webSocketClose(ws,1006)}
}
