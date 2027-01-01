import WebSocket from 'ws'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'

export function deviceRelay(userData,safeStorage){
  try{
    const data=JSON.parse(readFileSync(join(userData,'relay.json'),'utf8'))
    if(!/^https:\/\/agent-talk-pc-bridge\.[a-z0-9-]+\.workers\.dev$/.test(data.endpoint))return
    const key=safeStorage.decryptString(Buffer.from(data.device,'base64'))
    if(/^[\w-]{43}$/.test(key))return relay(data.endpoint,key)
  }catch{}
}
export function relay(endpoint,key){
  return {endpoint,connect({origin,onReady,onClose}){
    const socket=new WebSocket(endpoint.replace(/^http/,'ws')+'/pc',{
      headers:{authorization:'Bearer '+key},handshakeTimeout:14000,perMessageDeflate:false,maxPayload:160000,followRedirects:false
    })
    let ping,alive=true,closed=false
    socket.once('open',()=>{
      if(closed)return
      ping=setInterval(()=>{
        if(!alive)return socket.terminate()
        alive=false
        if(socket.readyState===1)socket.ping()
      },30000)
      socket.on('pong',()=>{alive=true})
      onReady()
    })
    socket.on('message',async raw=>{
      let id
      try{
        const data=JSON.parse(raw.toString())
        id=data.id
        const route=data.method+' '+data.path
        if(typeof id!=='string'||id.length>40||!['GET /guide','GET /health','POST /join','GET /inbox','POST /reply'].includes(route)&&!/^POST \/mcp(?:\/[\w-]{32})?$/.test(route))return
        if(typeof data.path!=='string'||typeof data.method!=='string'||typeof data.auth!=='string')return
        const res=await fetch(origin+data.path+(route==='GET /inbox'&&data.wait>0?'?wait='+Math.min(25,Number(data.wait)||0):''),{method:data.method,headers:{Authorization:data.auth,'Content-Type':'application/json'},
          body:data.method==='POST'?data.body:undefined,redirect:'error',signal:AbortSignal.timeout(35000)})
        const text=await res.text()
        if(socket.readyState===1)socket.send(JSON.stringify({id,status:res.status,plain:data.path==='/guide',text}))
      }catch{if(id&&socket.readyState===1)socket.send(JSON.stringify({id,status:503,text:'{}'}))}
    })
    socket.on('error',()=>socket.terminate())
    socket.on('close',()=>{clearInterval(ping);if(!closed)onClose()})
    return {async close(){closed=true;clearInterval(ping);socket.terminate()}}
  }}
}
