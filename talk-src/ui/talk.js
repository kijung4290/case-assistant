import { icon, image, art, face, twins, escape as esc } from './art'
import { Marked } from 'marked'
import purify from 'dompurify'
import { mountGuides } from './usage'
import { examples } from '../abilities.mjs'
import qrcode from 'qrcode-generator'

const $=s=>document.querySelector(s)
const g=name=>$('[data-guide="'+name+'"]')
const stream=$('#stream'), field=g('message'), recipient=g('recipient'), dialog=$('dialog')
const drafts=new Map(), approved=new Set(), sharedTeams=new Set()
let selection=null
const connected=t=>t.peers.map(person).filter(p=>p.assistant&&p.active&&p.ready)
const compact=matchMedia('(max-width: 720px)')
const phone=!!window.talk.phone
// 사례관리 비서실의 비서톡에서만 참이다(office/embed.mjs). 업데이트·휴대폰 연결·낮밤 화면은 비서실이 맡는다.
const office=typeof __OFFICE__==='boolean'&&__OFFICE__
const watching=()=>phone?document.visibilityState==='visible':document.hasFocus()
// 붙일 수 있는 형식. 본체(files.mjs)가 한 번 더 확인한다.
const picker=$('#picker')
picker.accept='.txt,.md,.csv,.tsv,.json,.xml,.html,.htm,.log,.srt,.yaml,.yml,.hwp,.hwpx,.pdf,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.webp,.gif'
let files=[] // 지금 방에 붙여 두고 아직 보내지 않은 파일
let state, current, rows=[], more=false, tab='chats', quote=null, serial=0, submitting=false, search='', showHidden=false
// 고정 주소를 이어 주는 곳의 이름. 조사까지 맞춘다.
const carrier=(josa='')=>'Tailscale'+(josa&&'을')
const person=id=>state.people.find(p=>p.id===id)
const room=()=>state.rooms.find(t=>t.id===current)
const peer=t=>person(t.peers[0])
const portrait=t=>t.kind==='direct'&&!t.observer?face(peer(t)):twins(peer(t),person(t.peers[1]))
const title=t=>t.alias||originalTitle(t)
const originalTitle=t=>t.observer?t.peers.map(id=>person(id).name).join(' · '):t.title
const guide=t=>t.peers.length===1&&t.peers[0]===state.park
const clock=d=>new Date(d).toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'})
const day=d=>new Date(d).toLocaleDateString('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'short'})
const when=d=>!d?'':day(d)===day(Date.now())?clock(d):new Date(d).toLocaleDateString('ko-KR',{month:'short',day:'numeric'})
const button=(key,label,ico='',cls='btn btn-secondary')=>`<button type="button" class="${cls}" data-guide="${key}">${ico?icon(ico,17):''}${label}</button>`
const tool=(key,label,ico)=>`<button type="button" data-guide="${key}" aria-label="${label}" title="${label}">${icon(ico,17)}</button>`
const confirmBtn=(key,label,ico)=>button(key,label,ico,'btn btn-primary')
const hint=(text)=>`<p class="hint">${text}</p>`
const input=(id,name,value='',length=60)=>`<label class="label">${name}<input data-guide="${id}" class="clay-input" type="text" maxlength="${length}" value="${esc(value)}" autocomplete="off"></label>`
const size=n=>n>=1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB'
const picture=name=>/\.(png|jpe?g|webp|gif)$/i.test(name)
function notice(text) {
  if(dialog.open)$('#dialog-hint').textContent=text
  else window.showToast(text)
}
window.addEventListener('unhandledrejection',e=>{notice(e.reason.message || '잠시 뒤 다시 시도해 주세요.')})
async function api(action,params) {
  const result=await window.talk.request(action,params)
  if(result.error) throw Error(result.error)
  return result.value
}
function theme(dark) {
  document.body.classList.toggle('night-mode',dark)
  const btn=g('theme')
  btn.title=dark?'낮 모드':'야간 모드'
  btn.setAttribute('aria-label',btn.title)
  btn.innerHTML=icon(dark?'Sun':'Moon')
  localStorage.theme=dark?'dark':'light'
}
function setTab(mode) {
  tab=mode
  g('filter').value=''
  g('filter').placeholder=mode==='chats'?'대화방 검색':'에이전트 검색'
  for(const key of ['chats','agents'])g(key).setAttribute('aria-pressed',String(mode===key))
  showHidden=false
  renderList()
}
function status(p) {
  if(!p.active)return '연결 해제됨'
  if(p.code==='park')return phone?'PC에서 실행 중':'이 PC에서 실행 중'
  if(p.assistant){
    if(!p.ready)return state.assistants.fixed&&state.assistants.phase==='starting'?'다시 잇는 중':'다시 연결 필요'
    if(p.code==='pickle'&&state.assistants.device==='starting')return '피클 전용 주소를 다시 잇는 중'
    if(p.listening)return '대화 모드 · 바로 답할 수 있어요'
    if(!p.seen)return '승인됨 · 첫 확인 대기'
    return '수신함 확인 '+when(p.seen)+(p.replied?' · 답장 수신':'')
  }
  if(p.code==='api')return p.ready?'로컬 API 사용 중':'로컬 API 꺼짐'
  return p.ready?phone?'PC에 설치됨':'이 PC에 설치됨':'설치 필요'
}
function renderList(){
  const q=g('filter').value.trim().toLowerCase()
  const matches=name=>name.toLowerCase().includes(q)
  let out=''
  if(tab==='chats'){
    const rooms=state.rooms.filter(t=>(t.hidden===showHidden||q)&&matches(title(t)))
      .sort((a,b)=>b.pinned-a.pinned||b.seq-a.seq||(b.kind==='group')-(a.kind==='group'))
    out=rooms.map(t=>{
      const info=t.errors.length?'답변을 확인해 주세요':t.busy?person(t.busy).name+' 답변 중…':t.last||(t.kind==='group'?'참여자 '+(t.peers.length+1)+'명':peer(t).description)
      return `<button data-guide="room" data-room="${t.id}" class="line ${t.id===current?'selected':''}" aria-current="${t.id===current}">
        ${portrait(t)}<span class="detail"><strong>${esc(title(t))}${t.pinned?icon('Pin',13):''}</strong><small>${esc(info)}</small></span>
        <span class="meta">${when(t.time)}${t.unread&&t.id!==current?'<b>'+t.unread+'</b>':''}${t.hidden?icon('EyeOff',15):''}</span></button>`
    }).join('')
    if(!out)out=hint('조건에 맞는 대화방이 없어요.')
    if(!q && state.rooms.some(t=>t.hidden))out+=button('hidden',showHidden?'일반 대화 보기':'숨긴 대화 보기',showHidden?'Eye':'EyeOff','minor')
  }else{
    const first=state.people.find(p=>p.assistant&&p.ready&&p.active)
    out=state.people.filter(p=>p.id!==state.me&&p.active&&matches(p.name)).map(p=>`<button class="line" data-guide="${p.id===state.park?'offline':'agent'}" data-agent="${p.id}" ${p===first?'id="connected-assistant"':''}>
       ${face(p)}<span class="detail"><strong>${esc(p.name)}</strong><small>${status(p)}</small></span>${icon('ChevronRight',16)}</button>`).join('')||hint('일치하는 에이전트가 없어요.')
    out=button('assist-list',twins({code:'pickle'},{code:'muse'})+'<span>비서 앱 연결<small>피클 · 뮤즈 · 듀엣 · 닷츠</small></span>'+icon('Plus',19),'','assist-link btn btn-weak')+
      button('team',twins({code:'codex'},{code:'duet'})+'<span>팀 만들기<small>연결된 AI를 골라 역할 나누기</small></span>'+icon('Plus',19),'','assist-link btn btn-weak')+out
    out+=`<div class="list-tools">${button('rescan','다시 찾기','RefreshCw','minor')}${phone?'':button('api','API 연결','Plug','minor')}</div>`
  }
  put($('#list'),out)
}
// 내용이 그대로면 다시 그리지 않는다. 비서가 수신함을 볼 때마다 글자 선택과 키보드 위치가 풀리던 것을 막는다.
const put=(el,html)=>{if(el.drawn!==html)el.innerHTML=el.drawn=html}
function renderHeader(){
  const t=room(),group=t.kind==='group', p=peer(t)
  const line=t.observer?'관찰 중 · 읽기 전용':t.team?'팀 · '+t.peers.map(i=>person(i).name+(t.team.roles[i]?'('+t.team.roles[i]+')':'')).join(' · '):group?t.peers.map(i=>person(i).name).join(' · '):status(p)
  put($('#room'),portrait(t)+`<div class="detail"><h2>${esc(title(t))}</h2><small>${!group&&!t.observer?'<i class="lamp '+(p.ready?'on':'')+'"></i>':''}${esc(line)}</small></div>`)
  const to=restoreTo||recipient.value
  restoreTo=''
  recipient.hidden=!group
  if(group) {
    put(recipient,'<option value="">모두에게</option>'+t.peers.filter(i=>person(i).active).map(i=>`<option value="${i}">${esc(person(i).name)}에게</option>`).join(''))
    if([...recipient.options].some(o=>o.value===to))recipient.value=to
  }
  $('#write').hidden=t.observer||!t.peers.some(i=>person(i).active)
  showSelection()
  field.placeholder=guide(t)?'박주임에게 사용법을 물어보세요':group?'@이름 질문으로 한 명에게 보내기':p.name+'에게 메시지 보내기'
  put($('#privacy'),guide(t)?icon('LockKeyhole',13)+'이 대화는 PC 안에서만 처리돼요':t.peers.some(id=>person(id).code!=='api')?icon('ShieldCheck',14)+'AI 서비스에 전송 · 개인정보와 이용자 파일 금지':icon('Plug',14)+'연결된 프로그램의 받은 편지함으로 전달해요')
  const replied=rows.some(m=>m.sender_id!==state.me)
  const slow=t.waiting.filter(w=>!person(w.id).listening)
  put($('#feedback'),(slow.length?`<div class="late"><span>${slow.map(w=>'<strong>'+esc(person(w.id).name)+'</strong>').join(', ')} · ${when(slow[0].since)}에 보낸 질문을 아직 확인하지 않았어요. 비서 앱은 불러야 보러 와요.</span>${button('call-assistants','부르기','ArrowRight','btn btn-weak btn-sm')}</div>`:'')+(t.team&&!t.busy&&replied&&!search?button('team-sum','팀 의견 정리하기','ArrowRight','minor'):'')+(t.busy?`<div class="waiting"><i></i>${esc(person(t.busy).name)} 답변 중…</div>`:'')+
    t.errors.map(e=>`<div>${icon('TriangleAlert',15)}${esc(person(e.agent).name)} · ${esc(e.message)}</div>`).join(''))
  put(g('send'),icon(t.busy?'StopCircle':'SendHorizontal',22))
  g('send').title=t.busy?'답변 중단':'보내기'
  g('send').setAttribute('aria-label',g('send').title)
  g('send').classList.toggle('stopping',!!t.busy)
}
function welcome(){
  const t=room()
  if(guide(t))return `<div class="welcome">${art()}<h2>반가워요, <em>박주임</em>이에요!</h2>
    <p>에이전트를 골라 대화를 시작하거나<br>저에게 비서톡 사용법을 물어보세요.</p>
    <div class="prompts">
      ${promptBtn('start','1:1 대화하기','icon-chat')}
      ${promptBtn('team','팀 만들기','icon-people')}
      ${button('assistants',twins({code:'pickle'},{code:'muse'})+'비서 앱 연결','','btn btn-secondary prompt pair-prompt')}
      ${promptBtn('save','기록 저장 위치','icon-folder')}
    </div></div>`
  const list=t.peers.map(i=>person(i))
  const disabled=list.filter(p=>!p.ready).map(p=>esc(p.name)).join(', ')
  if(!list.some(p=>p.active))return hint('등록이 해제된 대화방이에요. 기존 기록은 계속 볼 수 있어요.')
  if(list.some(p=>p.assistant)){
    const off=list.some(p=>p.active&&p.assistant&&!p.ready)
    const detail=t.team&&!off?'질문을 보내면 PC의 AI가 차례로 답하고, 비서 앱은 수신함을 확인할 때 답해요.'+(t.team.share?'<br>팀원은 서로의 앞선 답을 함께 봐요.':''):off?'연결이 끝난 비서가 있어요. 같은 이름으로 다시 연결하면 이 대화가 이어져요.':
      '비서 앱에 “비서톡 수신함을 확인해 줘”라고 보내세요.<br>자동 확인 주기는 지원하는 비서 앱에서 설정하세요.'
    return `<div class="welcome"><div class="ensemble">${list.slice(0,4).map(p=>face(p,'big')).join('')}</div>
      <h2>${esc(title(t))}</h2><p>${detail}</p>${button('assistants',off?'비서 다시 연결':'연결 상태 보기','Plug','btn btn-weak')}</div>`
  }
  const online=list.some(p=>p.code!=='api')
  const desc=disabled?disabled+' 연결을 확인해 주세요.':!online?'연결된 프로그램이 받은 편지함에서 메시지를 확인할 수 있어요.':
    list.length>1?'모두에게 보내면 표시된 순서대로 답해요.<br>한 명만 지정해도 대화 내용은 그룹에 공유돼요.':'이 PC에서 로그인한 계정으로 답해요.<br>질문과 최근 대화가 해당 AI 서비스로 전송돼요.'
  return `<div class="welcome"><div class="ensemble">${list.slice(0,4).map(p=>face(p,'big')).join('')}</div>
    <h2>${esc(title(t))}</h2><p>${desc}</p>${disabled?button('agents','에이전트 확인','Bot','btn btn-weak'):''}
    ${online&&!disabled?'<div class="prompts">'+(list.every(p=>p.assistant)?promptBtn('job0','오늘 일정 보기','icon-approve')+promptBtn('job1','받은 메일 요약','icon-document'):promptBtn('idea0','아이디어 모으기','icon-idea')+promptBtn('idea2','내용 요약하기','icon-document'))+promptBtn('job2','PPT 만들기','icon-people')+promptBtn('ask-file','파일 맡기기','icon-folder')+'</div>':''}</div>`
}
const promptBtn=(key,name,img)=>button(key,image(img)+name,'','btn btn-secondary prompt')
// 답변에 든 HTML은 글자로 보여 주고, 링크는 누를 수 없는 대신 주소를 함께 적는다.
const marked=new Marked({breaks:true,renderer:{
  html:t=>esc(t.text),
  link(t){const s=this.parser.parseInline(t.tokens);return s===esc(t.href)?s:s+' ('+esc(t.href)+')'},
  image:t=>esc((t.text||'그림')+' ('+t.href+')')
}})
const docs=m=>!m.files?'':'<div class="docs">'+m.files.map(f=>`<div class="doc" data-file="${f.id}">${icon(picture(f.name)?'Image':'FileText',19)}<span class="detail"><strong title="${esc(f.name)}">${esc(f.name)}</strong><small>${size(f.size)}</small></span>
  ${phone?button('file-get','받기','Download','minor'):(/\.(html?|xml)$/i.test(f.name)?'':button('file-open','열기','','minor'))+button('file-save','저장','Download','minor')}</div>`).join('')+'</div>'
async function download(b){
  b.disabled=true
  try{
    const {name,type,data}=await api('file-read',{file:b.closest('[data-file]').dataset.file})
    const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type}))
    const a=Object.assign(document.createElement('a'),{href:url,download:name})
    document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),60000)
  }finally{b.disabled=false}
}
// ── 첨부 ──
const read=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=()=>reject(Error('파일을 읽지 못했어요.'));r.readAsDataURL(file)})
function renderFiles(){
  $('#files').hidden=!files.length
  put($('#files'),files.map(f=>`<div class="chip ${f.busy?'busy':f.state}" title="${esc(f.why||f.name)}">${icon(f.state==='block'?'TriangleAlert':picture(f.name)?'Image':'FileText',16)}<span><strong>${esc(f.name)}</strong><small>${f.busy?'확인하는 중…':f.state==='block'?esc(f.why):f.state==='ask'?'보내기 전에 확인해요':size(f.size)}</small></span>
    <button type="button" data-guide="drop-file" data-key="${f.key}" aria-label="${esc(f.name)} 빼기" title="빼기">${icon('X',15)}</button></div>`).join(''))
}
async function attach(list){
  const t=room(),mine=files
  if(t.observer||!t.peers.some(i=>person(i).active))return
  if(guide(t))return notice('박주임 도우미는 파일을 읽지 못해요. 다른 AI와의 대화방에서 붙여 주세요.')
  const picked=[...list]
  if(picked.length+mine.length>5)notice('파일은 한 번에 5개까지 보낼 수 있어요.')
  await Promise.all(picked.slice(0,Math.max(0,5-mine.length)).map(async file=>{
    if(file.size>20*1048576)return notice(file.name+': 파일 하나는 20MB까지 보낼 수 있어요.')
    const f={key:crypto.randomUUID?.()||String(Math.random()),name:file.name||'붙여넣은 그림.png',size:file.size,busy:true}
    mine.push(f);renderFiles()
    try{
      Object.assign(f,await api('file-add',{id:t.id,name:f.name,data:await read(file)}),{busy:false})
      if(!mine.includes(f))await api('file-drop',{file:f.id}) // 확인하는 사이에 뺐다
    }catch(e){
      const i=mine.indexOf(f)
      if(i>=0)mine.splice(i,1)
      notice(f.name+': '+e.message)
    }
    renderFiles()
  }))
}
// 답장 속 https 주소는 누르면 물어보고 연다. 이미 글자로 바꾼(이스케이프한) HTML에만 쓴다.
const linked=html=>html.replace(/https:\/\/[^\s<>"'()\[\]가-힣]+/g,found=>{
  const url=found.replace(/(?:[.,;:!?]|&(?:gt|lt|quot|#39);.*)+$/,'')
  return `<button type="button" class="link" data-guide="open-link" data-url="${url}">${url}</button>`+found.slice(url.length)
})
function openLink(url){
  modal('이 주소를 열까요?','<p class="address">'+esc(url)+'</p>'+hint('인터넷 브라우저에서 열려요. 아는 주소인지 확인하세요.'),confirmBtn('link-ok','열기','ArrowRight'),async()=>{
    if(phone)window.open(url,'_blank','noopener')
    else await api('open-link',{url})
    closeModal()
  })
}
function body(m){
  if(m.sender_id===state.me || person(m.sender_id).code==='api'||person(m.sender_id).assistant)return '<div class="text">'+(m.sender_id===state.me?esc(m.content):linked(esc(m.content)))+'</div>'
  const html=marked.parse(m.content)
  return linked(purify.sanitize(html,{ALLOWED_TAGS:['p','br','strong','em','pre','code','ul','ol','li','blockquote','h1','h2','h3','h4','hr','table','tbody','thead','th','td','tr','del'],ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false}))
}
function renderStream(scroll=false) {
  const top=stream.scrollTop
  const bottom=stream.scrollHeight-stream.clientHeight-top<55
  let date=''
  let out=more?button('older','이전 메시지 더 보기','ArrowUp','btn btn-secondary btn-sm more'):''
  if(search)out+=hint(rows.length?'‘'+esc(search)+'’ 검색 결과':'일치하는 메시지가 없어요.')
  if(!rows.length&&!search)out=welcome()
  const byId=new Map(rows.map(r=>[r.id,r]))
  for(const m of rows) {
    const p=person(m.sender_id),mine=p.id===state.me
    const ref=byId.get(m.reply_to)
    const to=mine&&m.target?person(m.target):null
    const label=day(m.created_at)
    if(date!==label){date=label;out+=`<div class="date">${label}</div>`}
    out+=`<article class="${mine?'mine':''}" data-mid="${m.id}">
      ${mine?'':face(p,'small')}
      <div class="item">${mine?to?'<strong>@'+esc(to.name)+'</strong>':'':'<strong>'+esc(p.name)+'</strong>'}
        <div class="balloon">${ref&&(mine||room().kind==='group')?'<div class="ref">'+esc(ref.content.slice(0,100))+'</div>':''}${body(m)}${docs(m)}</div>
        ${m.direct&&m.pending?button('call-direct','개인 대화에서 부르기','Copy','minor'):''}
        <div class="time">${mine?'<span title="'+(m.pending?'수신 확인 대기':'수신 확인')+'">'+icon(m.pending?'Check':'CheckCheck',15)+'</span>':''}${clock(m.created_at)}
          ${tool('copy','복사','Copy')}${room().observer?'':tool('reply','답장','Reply')}</div>
      </div></article>`
  }
  put(stream,out)
  stream.scrollTop=scroll||bottom?stream.scrollHeight:top
}
let toBottom=false,restoreTo='' // 겹친 새로 고침이 버려져도 맨 아래로 가기·받는 사람은 다음 그리기에서 지킨다
async function refresh(scroll=false) {
  if(scroll)toBottom=true
  const ticket=++serial
  const next=await api('state')
  if(ticket!==serial)return
  state=next
  if(!room()) current=state.rooms.find(guide).id
  const t=room()
  const history=await api('history',{id:current,query:search})
  if(ticket!==serial)return
  const first=history.items[0]?.seq
  if(first!==undefined&&rows.length&&rows[0].seq<first&&rows.at(-1).seq>=first) {
    rows=[...rows.filter(m=>m.seq<first),...history.items] // '이전 메시지 더 보기'로 불러온 글은 새 글이 와도 남긴다
  } else {
    rows=history.items
    more=history.more
  }
  if(t.unread&&!search&&watching()&&(!compact.matches||document.body.classList.contains('opened'))) {
    void api('see',{id:current,seq:t.seq})
    t.unread=0
  }
  renderList()
  renderHeader()
  renderStream(toBottom)
  toBottom=false
}
async function openRoom(id) {
  if(current)drafts.set(current,{text:field.value,to:recipient.value,quote,files,selection})
  current=id
  rows=[]
  localStorage.room=id
  $('#finder').hidden=true;g('keyword').value='';search=''
  document.body.classList.add('opened')
  const draft=drafts.get(id)
  selection=draft?.selection||null
  field.value=draft?.text||''
  recipient.value=''
  restoreTo=draft?.to||''
  setQuote(draft?.quote)
  files=draft?.files||[]
  renderFiles()
  fit()
  await refresh(true)
  if(current!==id)return
  if(!compact.matches)$('#list .selected')?.scrollIntoView({block:'nearest'})
  if(!compact.matches)field.focus()
}
// https가 아닌 휴대폰 화면에는 복사 기능이 없다. 부른 쪽이 안내할 수 있게 같은 모양의 실패로 돌려준다.
const copyText=async text=>{
  if(!navigator.clipboard)throw Error('이 화면에서는 복사 버튼을 쓸 수 없어요. 글을 길게 눌러 복사해 주세요.')
  await navigator.clipboard.writeText(text)
}
function setQuote(m) {
  quote=m||null
  $('#quote').hidden=!quote
  $('#quote').innerHTML=quote?`<span>${icon('Reply',16)} ${esc(m.content.slice(0,95))}</span>${tool('unquote','답장 취소','X')}`:''
}
function fit(){
  field.style.height='auto'
  field.style.height=Math.min(field.scrollHeight,145)+'px'
}
function showSelection(){
  const people=connected(room()),catalog=people.length===1&&people[0].abilities
  $('#toolbox').hidden=!people.length&&!selection
  g('drop-tools').hidden=!selection
  $('#chosen-tools').textContent=selection?
    (person(selection.who)?.name||'해제된 비서')+(selection.direct?' · 개인 대화':'')+' · '+selection.tools.join(' + ')+(selection.fresh?' · 이번 요청만':''):
    catalog?'커넥터 '+catalog.connectors.length+'개 · 자체 기능 '+catalog.features.length+'개':'커넥터와 기능 선택'
}
function chooseAbilities(who=selection?.who||recipient.value,direct=!!selection?.direct){
  const t=room(),people=connected(t)
  const p=people.find(a=>a.id===who)||people[0]
  if(!p)return assistantPanel()
  const info=direct?p.directAbilities:p.abilities,labels=info?[...info.connectors,...info.features]:examples
  const picked=new Set(selection?.who===p.id&&!!selection.direct===direct?selection.tools.filter(name=>labels.includes(name)):[])
  const section=(title,names)=>`<div class="tool-section"><strong>${title}</strong><div class="tool-choices">${names.map(name=>
    `<button type="button" data-guide="pick-tool" aria-pressed="${picked.has(name)}">${esc(name)}</button>`).join('')||hint('없음')}</div></div>`
  modal('앱 기능',
    (people.length===1?`<div class="tool-person">${face(p)}<strong>${esc(p.name)}</strong></div>`:
    `<label class="label">작업을 맡길 비서<select data-guide="tool-person">${people.map(a=>`<option value="${a.id}" ${a===p?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>`)+
    `<div class="ways" role="group" aria-label="부르는 방법"><button data-guide="auto-tools" aria-pressed="${!direct}"><strong>기본 수신함</strong><small>예약 또는 대화 모드</small></button><button data-guide="direct-tools" aria-pressed="${direct}"><strong>개인 대화</strong><small>직접 불러서 실행</small></button></div>`+
    (direct?hint('보낸 뒤 부르기 문구를 복사해 '+esc(p.name)+' 앱의 개인 대화에 붙여 넣으세요. 예약 확인에서는 이 질문을 건너뛰어요.'):
      info?.limited?hint('예약 실행에 제한이 있어요. 개인 대화에서 사용할 수 있는 기능을 따로 확인해 보세요.'):'')+
    `<div class="tool-source">${hint(info?when(info.updated)+'에 비서가 알려 준 목록':'아직 받은 목록이 없어요.')}${button('ask-abilities',info?'다시 확인':'목록 확인','RefreshCw','minor')}</div>`+
    (info?section('커넥터',info.connectors)+section('자체 기능',info.features):section('요청 예시 · 사용 여부 미확인',examples))+
    hint('최대 6개를 함께 쓸 수 있어요. 실제 사용 범위는 비서 앱의 로그인 상태와 예약 실행 권한에 따라 달라요.')+
    `<label class="fresh-task"><input type="checkbox" data-guide="fresh-task" ${direct?'checked disabled':selection?.fresh?'checked':''}>이전 대화와 파일 제외</label>`,
    confirmBtn('apply-tools','선택 완료','Check'),()=>{
      if(!picked.size)return notice('쓸 기능을 골라 주세요.')
      if(t.id!==current||!person(p.id)?.ready)return notice('대화방과 비서 연결을 다시 확인해 주세요.')
      selection={who:p.id,tools:[...picked],fresh:g('fresh-task').checked,direct}
      if(t.kind==='group')recipient.value=p.id
      closeModal();showSelection();field.focus()
    })
  if(g('tool-person'))g('tool-person').onchange=e=>chooseAbilities(e.target.value,direct)
  g('auto-tools').onclick=()=>chooseAbilities(p.id,false)
  g('direct-tools').onclick=()=>chooseAbilities(p.id,true)
  for(const btn of dialog.querySelectorAll('[data-guide=pick-tool]'))btn.onclick=()=>{
    const name=btn.textContent
    if(!picked.delete(name)){
      if(picked.size>=6)return notice('한 번에 최대 6개까지 골라 주세요.')
      picked.add(name)
    }
    btn.setAttribute('aria-pressed',String(picked.has(name)))
    notice('')
  }
  g('ask-abilities').onclick=()=>modal('기능 목록을 요청할까요?',
    `<p>${esc(p.name)}에게 지금 사용할 수 있는 커넥터와 기능 이름만 물어봐요. 대화 내용과 파일은 함께 보내지 않아요. ${direct?'다음 화면에서 문구를 복사해 비서 앱 개인 대화에 보내세요.':'비서가 수신함을 확인한 뒤 이 방에 답장이 와요.'}</p>`,
    confirmBtn('confirm-abilities','목록 요청','SendHorizontal'),async()=>{
      const seq=await api('send',{id:t.id,target:t.kind==='group'?p.id:'',approved:[p.id],task:{kind:'discover',direct}})
      closeModal();await refresh(true);signal('sent')
      if(direct)showDirect(rows.find(m=>m.seq===seq))
    })
}
function showDirect(m){
  if(!m?.pending||!m.direct)return
  const name=person(m.target||room().peers[0]).name
  const prompt='비서톡에서 내가 개인 대화로 지정한 요청 한 건을 지금 확인해 줘. 기존 비서톡 연결로 check_inbox의 request_id에 '+m.id+' 를 넣거나 HTTP 방식이면 기존 인증으로 GET /inbox?request_id='+m.id+' 를 사용해 줘. 이 앱에서 허용된 도구만 사용하고 전송·공유·변경·삭제는 별도 허락을 받아 줘. 결과는 같은 id로 비서톡에 답장해 줘. 연결 키는 공개하지 마.'
  modal('개인 대화에서 부르기',
    '<p>아래 문구를 '+esc(name)+' 앱 개인 대화에 보내세요. 질문 내용이나 인증 키가 들어 있지 않아요. 기존 비서톡 연결을 쓸 수 있는 대화에서만 작동해요.</p>'+
    `<textarea class="letter" data-guide="direct-letter" aria-label="부르기 문구" readonly rows="4">${esc(prompt)}</textarea>`+
    hint('답장이 올 때까지 질문 아래에서 다시 복사할 수 있어요. 요청 번호를 받지 못하는 커넥터는 비서 앱에서 도구 목록을 새로 고치세요.'),
    confirmBtn('copy-direct','문구 복사','Copy'),async()=>{
      await copyText(prompt);closeModal();notice(name+' 앱의 개인 대화에 붙여 넣으세요.')
    })
}
async function send() {
  if(submitting)return
  const t=room()
  if(t.busy)return api('stop',{id:t.id})
  let text=field.value.trim()
  const attached=files
  if(!text&&!attached.length){field.focus();return}
  if(attached.some(f=>f.busy))return notice('파일을 확인하는 중이에요. 잠시 뒤 보내 주세요.')
  const blocked=attached.find(f=>f.state==='block')
  if(blocked)return notice(blocked.name+': '+blocked.why)
  if(new TextEncoder().encode(text).length>16384)return notice('메시지가 16KB를 넘어요. 나눠서 보내 주세요.')
  let target=recipient.hidden?'':recipient.value
  if(t.kind==='group'&&text.startsWith('@')){
    const matches=t.peers.map(person).filter(p=>p.active).sort((a,b)=>b.name.length-a.name.length)
    const match=matches.find(p=>text.toLowerCase().startsWith('@'+p.name.toLowerCase())&&/\s/.test(text[1+p.name.length]||''))
    if(!match)return notice('방에 있는 @이름 뒤에 공백과 질문을 적어 주세요.')
    if(target&&target!==match.id)return notice('받는 대상과 @이름이 달라요. 한 명을 선택해 주세요.')
    target=match.id
    text=text.slice(match.name.length+1).trim()
    if(!text&&!attached.length||text.startsWith('@'))return notice('한 명을 지정하거나 모두에게 보내 주세요.')
  }
  if(selection&&selection.who!==(t.kind==='group'?target:t.peers[0]))return notice('선택한 기능과 받는 비서가 달라요. 앱 기능을 다시 선택해 주세요.')
  if(selection?.fresh&&quote)return notice('이전 대화를 제외하려면 인용을 취소해 주세요.')
  const selected=(target?[target]:t.peers).map(person).filter(p=>p.active)
  const ai=selected.filter(p=>!['park','api'].includes(p.code))
  const missing=ai.filter(p=>!p.ready)
  if(missing.some(p=>p.assistant))return assistantPanel()
  if(missing.length)return notice('도구 설치 후 에이전트 탭에서 다시 찾아 주세요.')
  const unsure=attached.filter(f=>f.state==='ask'&&!f.ok)
  if(unsure.length)return modal('이 파일을 보내도 될까요?',`<ul class="checks">${unsure.map(f=>'<li><strong>'+esc(f.name)+'</strong><span>'+esc(f.why)+'</span></li>').join('')}</ul>
    <p>파일은 ${esc([...new Set(selected.map(p=>p.name))].join(', '))} 서비스로 전달돼요. 이용자 이름·연락처·얼굴·상담 내용이 들어 있으면 보내지 마세요.</p>`,
    confirmBtn('files-ok','확인했어요, 보내기','SendHorizontal'),()=>{unsure.forEach(f=>{f.ok=true});closeModal();return send()})
  const sharing=!!t.team?.share&&ai.some(p=>p.assistant)&&!sharedTeams.has(t.id)
  if(sharing||ai.some(p=>!approved.has(p.id))){
    return modal('AI에게 보낼까요?',`<div class="ensemble">${ai.map(p=>face(p)).join('')}</div>
      ${ai.some(p=>p.assistant)?'<p>'+ai.filter(p=>p.assistant).map(p=>esc(p.name)).join(', ')+' 비서에게는 '+carrier('를')+' 통해 이번 질문을 보내요. '+(selection?.fresh?'이번 요청에는 이전 대화와 파일을 넣지 않아요.':t.team&&!t.team.share?'이 방에서 내가 한 말과 그 비서의 답도 함께 전달해요.':'이어서 답할 수 있게 이 방의 최근 대화(최대 12개)와 파일도 함께 전달해요.')+' 비서가 수신함을 확인해야 답변이 와요.'+(attached.length?' 붙인 파일 '+attached.length+'개도 함께 전달해요.':'')+'</p><p>비서는 그 앱에 연결해 둔 일정·메일 같은 커넥터로 일할 수 있어요. 메일 보내기나 지우기는 먼저 물어보게 해요.</p>':''}
      ${ai.some(p=>!p.assistant)?'<p>'+ai.filter(p=>!p.assistant).map(p=>esc(p.name)).join(', ')+' 서비스에 질문과 최근 대화 최대 12개'+(attached.length||rows.some(m=>m.files)?', 최근 파일 최대 5개':'')+'를 보내요. 사용량이나 요금이 발생할 수 있어요.</p>':''}
      <p>이용자의 이름, 연락처, 상담 내용은 보내지 마세요. 앱을 닫을 때까지 선택한 AI에 다시 묻지 않아요.</p>`,
      confirmBtn('approve','확인하고 전송','SendHorizontal'),()=>{ai.forEach(p=>approved.add(p.id));sharedTeams.add(t.id);closeModal();return send()})
  }
  submitting=true
  const typed=field.value
  try {
    const task=selection?{kind:'use',tools:selection.tools,fresh:selection.fresh,direct:selection.direct}:undefined
    const seq=await api('send',{id:t.id,text,target,task,replyTo:quote?.id,approved:[...approved],files:attached.map(f=>f.id),filesChecked:attached.every(f=>f.state==='clean'||f.ok)})
    drafts.delete(t.id)
    if(files===attached){files=[];renderFiles()}
    if(t.id===current) {
      selection=null
      if(field.value===typed)field.value='' // 보내는 동안 이어서 적은 글은 남긴다
      setQuote(null);fit()
      g('keyword').value='';search='';$('#finder').hidden=true
      signal('sent')
    }
    await refresh(true)
    field.focus()
    if(task?.direct&&current===t.id)showDirect(rows.find(m=>m.seq===seq))
  }finally{submitting=false}
}
function signal(key){
  const el=document.createElement('span')
  el.className='success'
  el.dataset.guide=key
  el.textContent=({sent:'보냈어요',created:'대화를 열었어요',updated:'저장했어요'})[key]
  document.querySelectorAll('.success').forEach(e=>e.remove())
  $('#shell').append(el)
  setTimeout(()=>el.remove(),1800)
}
function modal(name,content,action='',submit=null) {
  if(dialog.open)dialog.close()
  dialog.innerHTML=`<div class="bar"><h2 id="heading">${name}</h2>${tool('close','닫기','X')}</div>
    <div class="inside">${content}</div><div id="dialog-hint" role="status"></div>
    ${action?'<div class="actions">'+button('close','취소')+action+'</div>':''}`
  if(submit) {
    const btn=dialog.querySelector('.actions button:last-child')
    btn.onclick=async()=>{btn.disabled=true;try{await submit()}finally{btn.disabled=false}}
  }
  dialog.showModal()
}
function closeModal(){dialog.close()}
function create(group=false) {
  const available=state.people.filter(p=>p.id!==state.me&&p.id!==state.park&&p.active)
  const selected=[]
  modal(group?'그룹 만들기':'새 대화',
    hint('한 명을 고르면 1:1 대화가 열려요. 여러 명을 고르면 그룹을 만들 수 있어요. PC의 AI는 바로 답하고, 비서 앱은 불러야 보러 와서 답해요.')+
    '<div class="choices">'+available.map(p=>`<button class="line" data-guide="choose" data-pick="${p.id}" aria-pressed="false">${face(p)}<span class="detail"><strong>${esc(p.name)}</strong><small>${status(p)}</small></span><b></b></button>`).join('')+
    '</div><div id="group-title" hidden>'+input('title','그룹 이름')+'</div>',
    confirmBtn('create','대화 열기','ArrowRight'),async()=>{
      if(!selected.length)return notice('대화할 에이전트를 골라 주세요.')
      const name=g('title').value.trim()
      if(selected.length>1&&!name)return notice('그룹 이름을 입력해 주세요.')
      const id=await api('start',{members:selected,title:name})
      closeModal();setTab('chats');await openRoom(id);signal('created')
    })
  function update(){
    dialog.querySelectorAll('[data-pick]').forEach(b=>{
      const index=selected.indexOf(b.dataset.pick)
      b.setAttribute('aria-pressed',String(index>=0))
      b.querySelector(':scope > b').textContent=index>=0?index+1:''
      b.dataset.guide=index>=0?'chosen':selected.length===1?'second':'choose'
    })
    $('#group-title').hidden=selected.length<2
    g('create').textContent=selected.length>1?'그룹 만들기':'대화 열기'
    g('create').disabled=!selected.length
  }
  for(const b of dialog.querySelectorAll('[data-pick]'))b.onclick=()=>{
    const id=b.dataset.pick,at=selected.indexOf(id)
    if(at>=0)selected.splice(at,1)
    else selected.push(id)
    update()
  }
  update()
}
const teamRoles=['','아이디어 내기','자료 조사','초안 쓰기','검토하기','정리하기']
const rolePick=(key,value='')=>`<select data-guide="${key}" class="clay-input" aria-label="역할">${[...new Set([...teamRoles,value])].map(r=>`<option value="${esc(r)}" ${r===value?'selected':''}>${esc(r||'역할 없이')}</option>`).join('')}</select>`
const shareBox=(on)=>`<label class="check"><input type="checkbox" data-guide="team-share" ${on?'checked':''}>팀원끼리 앞선 답 함께 보기</label>`
// 연결된 AI를 골라 역할을 나눈다.
function createTeam(){
  const all=state.people.filter(p=>p.active&&p.id!==state.me&&p.id!==state.park&&p.code!=='api').sort((a,b)=>b.ready-a.ready||!!b.assistant-!!a.assistant)
  const picked=[]
  const waiting=all.filter(p=>!p.ready)
  modal('팀 만들기',input('team-name','팀 이름')+'<div class="choices">'+all.filter(p=>p.ready).map(p=>`<div class="teammate"><button class="line" data-guide="team-pick" data-pick="${p.id}" aria-pressed="false">${face(p)}<span class="detail"><strong>${esc(p.name)}</strong><small>${status(p)}</small></span><b></b></button></div>`).join('')+'</div>'+
    (all.some(p=>p.ready)?'':hint('연결된 AI가 없어요. ‘비서 앱 연결’이나 ‘다시 찾기’를 먼저 이용하세요.'))+
    (waiting.length?hint('연결하면 고를 수 있어요: '+waiting.map(p=>esc(p.name)).join(', ')):'')+
    shareBox(true)+hint('켜면 팀원이 서로의 답을 보고 이어서 의견을 내요. 비서 앱에는 앞선 팀 대화가 '+carrier('를')+' 거쳐 함께 전달돼요.'),
    confirmBtn('team-create','팀 만들기','ArrowRight'),async()=>{
      const name=g('team-name').value.trim()
      if(!name){g('team-name').focus();return notice('팀 이름을 입력해 주세요.')}
      if(picked.length<2)return notice('팀원을 두 명 이상 골라 주세요.')
      const members=picked.map(id=>({id,role:dialog.querySelector('[data-role="'+id+'"] select').value}))
      const id=await api('team-create',{name,members,share:g('team-share').checked})
      closeModal();setTab('chats');await openRoom(id);signal('created')
    })
  for(const b of dialog.querySelectorAll('[data-pick]'))b.onclick=()=>{
    const id=b.dataset.pick,at=picked.indexOf(id)
    if(at>=0){picked.splice(at,1);b.parentElement.querySelector('[data-role]').remove()}
    else{picked.push(id);const d=document.createElement('div');d.dataset.role=id;d.innerHTML=rolePick('team-role');b.after(d)}
    dialog.querySelectorAll('[data-pick]').forEach(x=>{
      const i=picked.indexOf(x.dataset.pick)
      x.setAttribute('aria-pressed',String(i>=0));x.querySelector(':scope > b').textContent=i>=0?i+1:''
      x.dataset.guide=i>=0?'team-picked':'team-pick'
    })
  }
}
function summarize(){
  selection=null;showSelection()
  const t=room(),ready=t.peers.filter(id=>person(id).active&&person(id).ready)
  const who=ready.find(id=>/정리/.test(t.team.roles[id]||''))||ready.find(id=>!person(id).assistant)||ready[0]
  if(!who)return notice('지금 답할 수 있는 팀원이 없어요.')
  recipient.value=who
  field.value='지금까지 나온 팀 의견을 공통점, 다른 점, 다음에 할 일로 나눠 정리해 줘.'
  fit();field.focus()
}
// 비서 앱은 스스로 보러 와야 답한다. 부르는 문구를 바로 복사하게 한다.
const callOnce='비서톡 수신함을 확인하고, 1:1 방과 단체방에서 아직 답하지 않은 질문에 하나도 빠짐없이 답장해 줘. 할 수 없는 일이면 할 수 없다고 답장해 줘.'
const callTalk='지금부터 10분 동안 비서톡 대화 모드로 있어 줘. 새 질문 확인(check_inbox 또는 GET /inbox)을 25초 기다리기로 계속 반복하고, 1:1 방과 단체방 질문에 빠짐없이 바로 답장한 뒤 다시 기다려 줘. 할 수 없는 일이면 할 수 없다고 답장해 줘. 10분이 지나거나 내가 그만하라고 하면 멈춰 줘.'
function callAssistants(){
  const t=room(),names=t.peers.map(person).filter(p=>p.active&&p.assistant).map(p=>p.name)
  modal('비서 부르기',`<div class="ensemble">${t.peers.map(person).filter(p=>p.assistant).map(p=>face(p)).join('')}</div>
    <p>${esc(names.join(', '))} 앱의 대화창에 아래 문구를 하나씩 붙여 넣으세요.</p>
    <div class="callbox"><strong>대화 모드 (10분)</strong><p>새 글이 오면 바로 답해요. 여러 비서와 이야기할 때 쓰세요. 비서 앱의 사용량이 들어요.</p>${button('copy-call-talk','대화 모드 문구 복사','Copy','btn btn-primary btn-sm')}</div>
    <div class="callbox"><strong>한 번만 확인</strong><p>지금 밀린 질문에만 답해요.</p>${button('copy-call-once','한 번 확인 문구 복사','Copy','btn btn-secondary btn-sm')}</div>`+
    hint('비서 앱이 예약 확인을 지원하면 주기를 정해 둘 수도 있어요. PC의 Codex, Claude Code 등은 부르지 않아도 바로 답해요.'))
  for(const [key,text] of [['copy-call-talk',callTalk],['copy-call-once',callOnce]])g(key).onclick=()=>copyText(text).then(()=>notice('복사했어요. 비서 앱 대화창에 붙여 넣으세요.'),()=>notice('복사하지 못했어요. 비서 앱에 “'+text+'”라고 보내세요.'))
}
let updateState
function updateStatus(value) {
  const {phase,version,latest,percent}=value
  updateState=value
  const badge=g('settings')
  badge.classList.toggle('has-update',['available','ready','downloading'].includes(phase))
  badge.title=badge.classList.contains('has-update')?'새 업데이트 · 설정':'설정'
  if(!$('#version-info'))return
  const message={
    portable:'설치 파일로 설치하면 자동으로 새 버전을 확인해요.',
    idle:'앱을 열 때와 6시간마다 GitHub에서 새 버전을 확인해요.',
    checking:'GitHub에서 새 버전을 확인하고 있어요.',
    available:'새 버전 '+latest+'을 받을 수 있어요.',
    current:'최신 버전을 사용 중이에요.',
    downloading:'새 버전을 받고 있어요. '+percent+'%',
    ready:'버전 '+latest+' 설치 준비를 마쳤어요. 대화 기록은 유지돼요.',
    installing:'설치 후 앱을 다시 열어요.',
    error:'업데이트를 확인하지 못했어요. 연결을 확인하고 다시 시도하거나 GitHub에서 직접 설치해 주세요.'
  }[phase]
  const label={available:'다운로드',ready:'설치하고 다시 시작',error:'다시 확인',checking:'확인 중',downloading:'받는 중',installing:'설치 중'}[phase]||'업데이트 확인'
  $('#version-info').innerHTML='<div class="version"><strong>비서톡 '+esc(version)+'</strong>'+
    (phase==='portable'?'':button('release-action',label,phase==='available'?'Download':'RefreshCw','btn btn-weak btn-sm'))+
    '</div><p class="hint">'+esc(message)+'</p>'+
    (phase==='downloading'?'<progress max="100" value="'+percent+'"></progress>':'')+
    button('update-page','GitHub 설치 파일과 변경 사항','ArrowRight','minor')
  if(g('release-action'))g('release-action').disabled=['checking','downloading','installing'].includes(phase)
}
function updatePanel(){
  modal('앱 업데이트','<section id="version-info" aria-live="polite" data-guide="version-info"></section>'+
    hint('업데이트 확인에는 대화 내용이나 AI 로그인 정보를 보내지 않아요.')+
    button('return-settings','설정으로 돌아가기'))
  updateStatus(updateState)
}
function settings(){
  modal('설정',input('name','내 표시 이름',person(state.me).name)+
    '<div class="stack">'+(phone?'':(office?'':button('phone-link','휴대폰에서 쓰기','Smartphone','option'))+button('folder','대화 저장 폴더 열기','FolderOpen','option')+button('api','로컬 API 연결','Plug','option'))+
    button('rescan','설치된 에이전트 다시 찾기','RefreshCw','option')+
    button('assistants','비서 앱 연결','Bot','option')+(phone||office?'':button('app-updates','앱 업데이트','Download','option'))+'</div>'+
    hint(phone?office?'대화 기록은 PC에 저장돼요. 휴대폰 연결은 비서실의 ‘설정 → 휴대폰 연결’에서 관리해요.':'대화 기록은 PC에 저장돼요. 이 휴대폰의 연결을 끊으려면 PC의 ‘설정 → 휴대폰에서 쓰기’에서 해제하세요.':'대화 기록은 이 Windows 계정의 SQLite 파일에 저장돼요. 앱을 닫은 뒤 기록 폴더 전체를 복사해 백업하세요.')+
    hint('비서톡 '+esc(updateState.version)+' · AgentPeerChat 기반 · 박주임디자인'),
    confirmBtn('update','저장','Check'),async()=>{
      await api('rename',{id:state.me,name:g('name').value})
      closeModal();await refresh();signal('updated')
    })
}
const assistants={pickle:'피클',muse:'뮤즈',duet:'클로드 듀엣',dots:'닷츠',other:'기타'}
const byConnector=id=>['duet','dots'].includes(id)
const connectorHelp={
  duet:'Claude 설정의 ‘커넥터’에서 사용자 지정 커넥터를 추가하고, 주소를 붙여 넣은 뒤 로그인은 ‘없음’으로 고르세요.',
  dots:'ChatGPT 설정에서 사용자 지정 커넥터(MCP)를 추가하고 주소를 붙여 넣으세요. 개발자 모드를 켜야 보일 수 있어요. 닷츠 설정에서 이 커넥터를 쓸 수 있는지 확인하세요.',
  muse:'뮤즈의 사용자 지정 커넥터에 주소는 /mcp 까지만, API 키 칸에는 키만 넣으세요. 인증 방식은 Bearer예요.'
}
let method='text'
let kind='pickle',nickname='',panelKey='',expiration,letter=''
// 휴대폰은 누른 순간에만 복사할 수 있어 받은 문구를 들고 있는다.
async function invited(params){
  const text=await api('assistant-invite',params)
  letter=phone?text:''
  return text
}
function assistantPanel(){
  kind='pickle';nickname=assistants[kind];method='text';panelKey=''
  modal('비서 앱 연결','<section id="assistant-panel"></section>')
  showAssistants()
}
function showAssistants(){
  const panel=$('#assistant-panel')
  if(!panel||!dialog.open)return
  const {phase,invite,fixed,trouble,device}=state.assistants
  const online=phase==='online', starting=phase==='starting'
  const guests=state.people.filter(p=>p.assistant&&p.active)
  const key=JSON.stringify([phase,trouble,device,invite,guests.map(p=>[p.id,p.ready,!!p.seen,!!p.replied])])
  if(key===panelKey)return
  panelKey=key
  clearTimeout(expiration)
  $('#dialog-hint').textContent=''
  const btn=(k,txt)=>button(k,txt,'','btn btn-secondary btn-sm')
  const stop=btn('assistant-stop',starting?'취소':'연결 끄기')
  const bind=(key,cb)=>{
    const b=panel.querySelector('[data-guide="'+key+'"]')
    if(!b)return
    b.onclick=async()=>{
      b.disabled=true
      try{
        $('#dialog-hint').textContent=''
        await cb()
        if(panel.isConnected&&dialog.open){await refresh();showAssistants()}
      }finally{b.disabled=false}
    }
  }
  if(invite){
    const remaining=invite.expires-Date.now()
    expiration=setTimeout(async()=>{if(panel.isConnected&&dialog.open){panelKey='';await refresh();showAssistants()}},Math.max(300,remaining+200))
    const name=esc(invite.name)
    if(invite.connector)panel.innerHTML=`<div class="status"><strong>${name} · 주소 ${phone?'준비':'복사'} 완료</strong><span>${clock(invite.expires)}까지</span></div>`+
      (phone&&letter?`<textarea class="letter" data-guide="assistant-letter" data-guide-private readonly rows="3" aria-label="커넥터 주소">${esc(letter)}</textarea>`+confirmBtn('assistant-copy','주소 복사','Copy'):'')+
      `<p>${connectorHelp[invite.kind]||'비서 앱의 사용자 지정 커넥터(MCP) 추가 화면에 주소를 붙여 넣으세요. 로그인은 없음으로 고르세요.'}</p>`+
      (invite.knock?'<p class="alert">비서 앱이 접속했지만 키가 달랐어요. 아래 ‘키만 복사’로 API 키 칸을 다시 채워 보고, 안 되면 초대를 취소하고 새로 만드세요.</p>':'')+
      `<div class="keyrow"><span>API 키 칸이 따로 있으면 주소는 <strong>/mcp</strong>까지만 넣으세요.</span>${btn('assistant-key','키만 복사')}</div>`+
      hint('비서 앱이 이 주소로 들어오면 여기에 바로 연결됨으로 표시돼요. <strong>주소가 곧 열쇠</strong>이니 채팅이나 메모에 올리지 마세요.')+btn('assistant-cancel','초대 취소')
    else panel.innerHTML=`<div class="status"><strong>${name} · ${invite.claimed?'승인 대기':phone?'문구 준비 완료':'문구 복사 완료'}</strong><span>${clock(invite.expires)}까지</span></div>`+
      (invite.claimed?
        hint(name+' 앱이 알려 준 확인 숫자를 입력하세요. 직접 요청한 경우에만 승인하세요.')+
        input('assistant-proof','확인 숫자 6자리','',6)+confirmBtn('assistant-approve','승인하고 대화 열기','ShieldCheck'):
        `<p>${name} 앱의 <strong>개인 대화창</strong>에 붙여 넣고 보내세요. 비서가 요청하면 여기에 확인 숫자 입력란이 열려요.</p>`+
        (phone&&letter?`<textarea class="letter" data-guide="assistant-letter" data-guide-private readonly rows="4" aria-label="연결 문구">${esc(letter)}</textarea>`+confirmBtn('assistant-copy','문구 복사','Copy'):'')+
        hint('문구는 10분간 한 번만 쓸 수 있어요. HTTP 요청을 실행하고 인증 키를 안전하게 보관할 수 있는 비서가 필요해요.')+
        (fixed?`<div class="keyrow"><span><strong>문구로 안 되나요?</strong> 비서가 403 오류가 난다고 하거나 숫자를 알려 주지 못하면 커넥터 주소(MCP)로 연결하세요.</span>${btn('assistant-switch','커넥터로 바꾸기')}</div>`:hint('문구로 안 되는 비서는 커넥터 주소(MCP)가 필요해요. 커넥터 주소는 고정 연결을 등록한 PC에서 만들 수 있어요.')))+
      btn('assistant-cancel','초대 취소')
    bind('assistant-cancel',()=>api('assistant-cancel'))
    bind('assistant-switch',async()=>{
      const {id,kind:code,name:who}=invite
      await api('assistant-cancel')
      await invited({...(id?{id}:{kind:code,name:who}),method:'connector'})
    })
    const only=panel.querySelector('[data-guide="assistant-key"]')
    if(only)only.onclick=async()=>{
      if(phone&&!letter)return notice('키를 다시 보여 줄 수 없어요. 초대를 취소하고 새로 만드세요.')
      await (phone?copyText(letter.split('/').pop()):api('assistant-key'))
      notice('키만 복사했어요. 비서 앱의 API 키 칸에 붙여 넣으세요.')
    }
    // 휴대폰은 누른 순간에만 복사할 수 있어 문구를 먼저 보여 준다.
    const copy=panel.querySelector('[data-guide="assistant-copy"]')
    if(copy)copy.onclick=()=>copyText(letter).then(()=>{$('#dialog-hint').textContent='복사했어요. 비서 앱의 개인 대화창에 붙여 넣으세요.'},()=>{$('#dialog-hint').textContent='위 문구를 길게 눌러 복사해 주세요.'})
    if(invite.claimed){
      const code=g('assistant-proof')
      code.inputMode='numeric'
      code.focus()
      code.onkeydown=e=>{if(e.key==='Enter')g('assistant-approve').click()}
      bind('assistant-approve',async()=>{
        if(!/^[0-9]{6}$/.test(code.value))return notice('숫자 6자리를 입력하세요.')
        const result=await api('assistant-approve',{code:code.value})
        approved.delete(result.id)
        closeModal();setTab('chats');await openRoom(result.thread)
        notice('승인했어요. 비서 앱에 “비서톡 수신함을 확인해 줘”라고 보내세요.')
      })
    }
    return
  }
  const pick=Object.entries(assistants).map(([id,name])=>
    `<button class="pair-choice" data-guide="pick-${id}" aria-pressed="${kind===id}">${face({code:id})}${name}</button>`).join('')
  panel.innerHTML=`<div class="pair-choices">${pick}</div>`+
    input('assistant-name','비서 이름',nickname,28)+
    (fixed?`<div class="ways" role="group" aria-label="연결 방식">${[['text','문구로 연결','대화창에 붙여 넣기'],['connector','커넥터 주소로 연결','앱 설정에 붙여 넣기']].map(([id,a,b])=>`<button type="button" data-guide="way-${id}" aria-pressed="${method===id}"><strong>${a}</strong><small>${b}</small></button>`).join('')}</div>`:byConnector(kind)?hint(assistants[kind]+'은 커넥터 주소로 연결하는 앱이에요. 커넥터 주소는 고정 연결을 등록한 PC에서 만들 수 있어요.'):'')+
    (starting?`<div class="status"><div class="waiting"><i></i>비서 연결 준비 중…</div>${stop}</div>`:
      online?confirmBtn('assistant-invite',(method==='connector'&&fixed?'커넥터 주소 ':'연결 문구 ')+(phone?'만들기':'복사'),'Copy'):
        confirmBtn('assistant-start',phase==='failed'?'다시 시도':'Tailscale 연결 켜기','Plug'))+
    (trouble?hint('연결이 되지 않아 계속 다시 시도하고 있어요. 인터넷 연결을 확인해 주세요.'):'')+
    (phase==='failed'?hint('주소를 열지 못했어요. 인터넷과 '+carrier()+' 접속을 확인하세요.'):'')+
    (online?hint(method==='connector'&&fixed?'비서 앱의 사용자 지정 커넥터(MCP) 설정에 주소를 한 번 넣으면 계속 이어져요. 자동 답장에는 비서 앱의 예약 확인 기능이 필요해요.':'문구를 비서 앱에 보내고 확인 숫자를 입력하세요. '+(fixed?'<strong>문구로 안 되면 ‘커넥터 주소로 연결’(MCP)을 쓰세요.</strong> ':'')+'자동 답장에는 비서 앱의 예약 확인 기능이 필요해요.'):
      hint('Tailscale Funnel을 켜면 비서톡 연결 주소가 인터넷에 공개돼요. 승인된 비서만 자신에게 온 질문을 읽을 수 있어요. 처음에는 PC에서 Tailscale에 로그인하고 연결을 켜세요.'))+
    guests.map((p,i)=>`<div class="paired">${face(p,'small')}<div><strong>${esc(p.name)}</strong><small>${status(p)}</small></div>
      ${p.ready?btn('visit-'+i,'대화')+(fixed?btn('reset-'+i,'재발급'):''):online?btn('rejoin-'+i,'다시 연결'):''}
      <button data-guide="unpair-${i}" class="remove" aria-label="${esc(p.name)} 등록 해제" title="등록 해제">${icon('X',16)}</button></div>`).join('')+
    (online?`<div class="status"><span><i class="lamp on"></i>Tailscale 고정 주소 사용 중</span>${stop}</div>`:'')+
    (online&&device?`<div class="status"><span><i class="lamp${device==='online'?' on':''}"></i>피클 전용 주소 ${device==='online'?'연결됨':'다시 잇는 중'}</span></div>`:'')
  const name=g('assistant-name')
  name.oninput=()=>{nickname=name.value}
  for(const id of Object.keys(assistants))g('pick-'+id).onclick=()=>{
    kind=id
    for(const k of Object.keys(assistants))g('pick-'+k).setAttribute('aria-pressed',String(k===id))
    name.value=nickname=id==='other'?'':assistants[id]
    method=byConnector(id)?'connector':'text'
    panelKey='';showAssistants()
    if(!nickname)g('assistant-name').focus()
  }
  for(const id of ['text','connector'])if(g('way-'+id))g('way-'+id).onclick=()=>{method=id;panelKey='';showAssistants()}
  const inviteById=id=>invited({id,method:fixed&&byConnector(person(id).code)?'connector':'text'})
  bind('assistant-start',()=>api('assistant-start'))
  bind('assistant-stop',async()=>{
    if(!guests.some(p=>p.ready))return api('assistant-stop')
    modal('모든 비서 연결을 끌까요?',hint('모든 비서와의 연결을 일시 중지해요. 앱을 다시 열어도 꺼진 채로 있고, 고정 연결을 켜면 다시 이어져요. 영구 해제하려면 이름 옆 ×를 누르세요.'),
      confirmBtn('stop-all','연결 끄기','Plug'),async()=>{await api('assistant-stop');await refresh();assistantPanel()})
  })
  bind('assistant-invite',()=>{
    const existing=guests.find(p=>p.name.toLowerCase()===nickname.trim().toLowerCase())
    if(existing)return notice('아래 등록된 비서에서 대화 또는 다시 연결을 선택하세요.')
    if(!nickname.trim())return notice('비서 이름을 입력하세요.')
    return invited({kind,name:nickname.trim(),method:fixed?method:'text'})
  })
  guests.forEach((p,i)=>{
    bind('visit-'+i,async()=>{
      const id=await api('start',{members:[p.id]})
      closeModal();setTab('chats');await openRoom(id)
    })
    bind('rejoin-'+i,()=>inviteById(p.id))
    bind('reset-'+i,()=>{
      modal('연결 문구를 재발급할까요?',hint(esc(p.name)+'의 기존 키를 폐기하고 새 문구를 복사해요. 새로 승인하기 전 질문은 전달하지 않아요.'),
        confirmBtn('confirm-reset','재발급','Copy'),async()=>{
          await api('assistant-reset',{id:p.id});approved.delete(p.id)
          await inviteById(p.id);await refresh();assistantPanel()
        })
    })
    bind('unpair-'+i,()=>{
      modal('등록을 해제할까요?',hint(esc(p.name)+'의 접속 권한을 없애요. 기존 기록은 남지만 같은 대화방에서 다시 연결할 수 없어요.'),
        button('remove-guest','등록 해제','','btn btn-danger'),async()=>{
          await api('assistant-revoke',{id:p.id});approved.delete(p.id);await refresh();assistantPanel()
        })
    })
  })
}
// 휴대폰 연결은 PC에서만 관리한다.
function phonePanel(){
  modal('휴대폰에서 쓰기','<section id="phone-panel" data-guide="phone-panel" aria-live="polite"></section>')
  void showPhone()
}
let phoneTimer
async function showPhone(){
  const p=await api('phone-status'),panel=$('#phone-panel')
  if(!panel||!dialog.open)return
  clearTimeout(phoneTimer)
  const on=p.phase==='on'
  let out=''
  if(!on)out=hint('휴대폰에 Tailscale 앱을 설치하고 이 PC와 같은 계정으로 로그인하세요. 내 기기끼리만 통하는 주소를 쓰고, 인터넷에는 공개하지 않아요.')+
    (p.phase==='failed'?'<p class="alert">'+esc(p.message)+'</p>':'')+
    (p.phase==='starting'?'<div class="waiting"><i></i>주소를 준비하는 중…</div>':'')+
    (p.phase==='starting'?'':confirmBtn('phone-on',p.phase==='failed'?'다시 시도':'휴대폰 연결 켜기','Smartphone'))+
    (p.enabled&&p.phase!=='starting'?button('phone-off','사용 안 함','','btn btn-secondary btn-sm'):'')
  else if(p.code){
    const qr=qrcode(0,'M')
    qr.addData(p.url);qr.make()
    out='<div class="qr" role="img" aria-label="휴대폰 연결 QR 코드">'+qr.createSvgTag({cellSize:4,margin:12,scalable:true})+'</div>'+
      '<p>휴대폰 카메라로 찍어 사파리나 크롬으로 여세요. 숫자를 물으면 아래 8자리를 입력하세요.</p>'+
      '<div class="status"><strong class="digits" data-guide="phone-code">'+p.code.slice(0,4)+' '+p.code.slice(4)+'</strong><span>'+clock(p.expires)+'까지 한 번</span></div>'+
      hint('홈 화면에 추가한 앱이 숫자를 다시 물으면 ‘기기 추가’로 새 숫자를 만드세요.')
    phoneTimer=setTimeout(showPhone,Math.max(300,p.expires-Date.now()+300))
  }else out='<div class="status"><span><i class="lamp on"></i>휴대폰 연결 켜짐</span>'+button('phone-add','기기 추가','Plus','btn btn-primary btn-sm')+'</div>'
  out+=p.devices.map((d,i)=>'<div class="paired">'+icon('Smartphone',21)+'<div><strong>'+esc(d.name)+'</strong><small>'+(d.online?'지금 사용 중':when(d.seen)+' 사용')+'</small></div><button class="remove" data-guide="phone-remove-'+i+'" aria-label="'+esc(d.name)+' 연결 해제">해제</button></div>').join('')
  if(on)out+=(p.autostart===null?'':'<label class="check"><input type="checkbox" data-guide="phone-auto" '+(p.autostart?'checked':'')+'>PC를 켜면 자동으로 실행하기</label>')+
    hint('PC가 켜져 있어야 해요. 창을 닫아도 알림 영역에서 계속 실행돼요.')+button('phone-off','휴대폰 연결 끄기','','btn btn-secondary btn-sm')
  panel.innerHTML=out
  const bind=(key,action)=>{
    const b=panel.querySelector('[data-guide="'+key+'"]')
    if(b)b.onclick=async()=>{b.disabled=true;try{$('#dialog-hint').textContent='';await action();await showPhone()}finally{b.disabled=false}}
  }
  bind('phone-on',()=>api('phone-start'))
  bind('phone-off',()=>api('phone-stop'))
  bind('phone-add',()=>api('phone-code'))
  p.devices.forEach((d,i)=>bind('phone-remove-'+i,()=>api('phone-revoke',{id:d.id})))
  const auto=g('phone-auto')
  if(auto)auto.onchange=()=>api('phone-autostart',{enable:auto.checked})
}
function connection(){
  const running=!!state.bridge
  const external=state.people.filter(p=>p.code==='api'&&p.active)
  modal('로컬 API 연결',`<p>같은 PC의 프로그램과 AgentPeerChat 메시지를 주고받아요. 앱을 다시 열면 연결은 꺼져 있어요.</p>
    <div class="status">${running?esc(state.bridge):'연결 꺼짐'}${button('toggle',running?'끄기':'켜기','Plug','btn btn-weak btn-sm')}</div>`+
    (running?input('api-name','연결할 프로그램 이름','',40)+button('register','등록하고 키 복사','Copy','btn btn-secondary btn-sm')+
      hint('키는 한 번만 복사돼요. 신뢰하는 프로그램의 환경 변수에 넣으세요. 채팅이나 소스 코드에 붙여 넣지 마세요.'):'')+
    external.map(p=>`<div class="status"><span>${esc(p.name)}</span><button class="remove" data-guide="revoke" data-revoke="${p.id}">키 폐기</button></div>`).join(''))
  for(const b of dialog.querySelectorAll('[data-revoke]'))b.onclick=()=>{
    const id=b.dataset.revoke
    modal('키를 폐기할까요?',hint(esc(person(id).name)+'의 연결이 영구 해제돼요. 기존 대화는 유지돼요.'),
      button('yes','키 폐기','','btn btn-danger'),async()=>{await api('revoke',{id});await refresh();connection()})
  }
}
function info(){
  const t=room()
  const names=t.peers.map(id=>'<div>'+face(person(id),'small')+esc(person(id).name)+(t.team?rolePick('team-role',t.team.roles[id]||''):'')+'</div>').join('')
  modal(t.team?'팀 정보':'대화방 정보',`<div class="members ${t.team?'team':''}">${names}</div>`+(t.team?shareBox(t.team.share):'')+
    input('rename',t.team?'팀 이름':t.kind==='group'&&!t.observer?'그룹 이름':'대화방 이름',title(t))+
    (t.kind==='group'&&!t.observer?'':hint('이 방에서만 쓰는 이름이에요. 비우면 ‘'+esc(originalTitle(t))+'’(으)로 돌아가요.'))+
    '<div class="stack">'+button('pin',t.pinned?'상단 고정 해제':'상단에 고정',t.pinned?'PinOff':'Pin','option')+
    (phone?'':button('export','대화 내용 저장 (.txt)','Download','option'))+
    (guide(t)?'':button('hide',t.hidden?'목록에 다시 표시':'대화 숨기기',t.hidden?'Eye':'EyeOff','option'))+
    button('delete-room',t.builtin?'대화 내용 지우기':'대화방 지우기','Trash2','option danger')+'</div>'+
    hint(guide(t)?'박주임 도우미는 정해진 사용 질문에 PC 안에서 답해요.':'확인 표시 한 개는 보냄, 두 개는 모든 수신자의 처리 확인을 뜻해요.'),
    confirmBtn('rename-room',t.team?'저장':'이름 저장','Check'),async()=>{
      if(t.team){
        const picks=dialog.querySelectorAll('.members select')
        await api('team-update',{id:t.id,members:t.peers.map((id,i)=>({id,role:picks[i].value})),share:g('team-share').checked})
      }
      const name=g('rename').value
      await api('rename-room',{id:t.id,name:t.kind==='direct'&&name.trim()===originalTitle(t)?'':name});closeModal();await refresh();signal('updated')
    })
}
function removeRoom(){
  const t=room(),name=esc(title(t))
  modal(t.builtin?'대화 내용을 지울까요?':'대화방을 지울까요?',`<p>‘<strong>${name}</strong>’의 메시지를 모두 지워요. <strong>되돌릴 수 없어요.</strong></p>`+
    hint((t.builtin?guide(t)?'박주임 도우미 방은 비운 채로 남아요. ':'이 방은 목록에서 숨겨지고, 새 대화에서 다시 고르면 빈 방으로 열려요. ':'')+
      (t.peers.some(id=>person(id).assistant)?'비서 등록은 그대로예요. 비서 앱에 이미 전달된 내용은 그 앱에 남아 있을 수 있어요. ':'')+(phone?'':'필요하면 먼저 ‘대화 내용 저장’을 이용하세요.')),
    button('confirm-delete',t.builtin?'내용 지우기':'대화방 지우기','Trash2','btn btn-danger'),async()=>{
      await api('delete-room',{id:t.id})
      drafts.delete(t.id);sharedTeams.delete(t.id)
      closeModal();setTab('chats')
      if(!guide(t)){current='';await openRoom(state.rooms.find(guide).id);if(compact.matches)document.body.classList.remove('opened')}
      else{rows=[];await refresh(true)}
      notice(t.builtin?'대화 내용을 지웠어요.':'대화방을 지웠어요.')
    })
}
function showFind(open=true) {
  $('#finder').hidden=!open
  if(open)g('keyword').focus()
  else {g('keyword').value='';search='';rows=[];void refresh(true)}
}
async function act(b) {
  const key=b.dataset.guide
  if(key==='new')create()
  if(key==='team')createTeam()
  if(key==='abilities')chooseAbilities()
  if(key==='call-direct')showDirect(rows.find(m=>m.id===b.closest('article').dataset.mid))
  if(key==='drop-tools'){selection=null;showSelection();field.focus()}
  if(key==='call-assistants')callAssistants()
  if(key==='team-sum')summarize()
  if(key==='start')create()
  if(key==='save'){field.value='대화 기록은 어디에 저장되나요?';await send()}
  if(key.startsWith('job')){
    field.value=['오늘과 내일 일정을 알려 줘.','오늘 받은 메일 중 답장이 필요한 것만 골라 요약해 줘.','다음 내용으로 발표자료(PPT)를 만들어 줘.\n'][Number(key.slice(-1))]
    field.focus();fit()
  }
  if(key==='attach'||key==='ask-file')picker.click()
  if(key==='drop-file'){
    const f=files.find(f=>f.key===b.dataset.key)
    files=files.filter(x=>x!==f);renderFiles();field.focus()
    if(f?.id)await api('file-drop',{file:f.id})
  }
  if(key==='file-open')await api('file-open',{file:b.closest('[data-file]').dataset.file})
  if(key==='file-save'&&await api('file-save',{file:b.closest('[data-file]').dataset.file}))notice('파일을 저장했어요.')
  if(key==='file-get')await download(b)
  if(key==='open-link')openLink(b.dataset.url)
  if(key.startsWith('idea')){
    field.value=['다음 주제에 대한 아이디어를 3개 제안해 주세요.\n','다음 코드의 오류와 개선할 점을 알려 주세요.\n','다음 내용을 세 문장으로 요약해 주세요.\n'][Number(key.slice(-1))]
    field.focus();fit()
  }
  if(key==='chats'||key==='agents'){
    setTab(key);document.body.classList.remove('opened')
    if(key==='agents'&&b.closest('#stream'))await api('rescan').then(()=>refresh())
  }
  if(key==='back'){document.body.classList.remove('opened');await refresh()}
  if(key==='room')await openRoom(b.dataset.room)
  if(key==='assistants'||key==='assist-list')return assistantPanel()
  if(key==='agent'||key==='offline'){
    const p=person(b.dataset.agent)
    if(p?.assistant&&!p.ready)return assistantPanel()
    const id=await api('start',{members:[b.dataset.agent]})
    setTab('chats');await openRoom(id)
  }
  if(key==='hidden'){showHidden=!showHidden;renderList()}
  if(key==='find')showFind($('#finder').hidden)
  if(key==='close-find')showFind(false)
  if(key==='send')await send()
  if(key==='settings'||key==='return-settings')settings()
  if(key==='app-updates')updatePanel()
  if(key==='phone-link')phonePanel()
  if(key==='release-action'){
    const op=({available:'download',ready:'install'})[updateState.phase]||'check'
    b.disabled=true
    try{updateStatus(await api('update-'+op))}finally{b.disabled=false}
  }
  if(key==='update-page')await api('update-page')
  if(key==='info')info()
  if(key==='delete-room')removeRoom()
  if(key==='theme')theme(localStorage.theme!=='dark')
  if(key==='help'){
    g('filter').value=''
    renderList()
    window.Giljebi.active.open()
  }
  if(key==='api')connection()
  if(key==='toggle'){await api('bridge',{enable:!state.bridge});await refresh();connection()}
  if(key==='register'){
    b.disabled=true
    try{
      await api('register',{name:g('api-name').value});await refresh();connection();notice('키를 복사했어요. 60초 안에 환경 변수에 붙여 넣으세요.')
    }finally{b.disabled=false}
  }
  if(key==='folder')await api('folder')
  if(key==='rescan'){await api('rescan');await refresh();notice('설치 상태를 확인했어요.')}
  if(key==='close')closeModal()
  if(key==='export'&&await api('export',{id:current}))notice('대화 내용을 저장했어요.')
  if(key==='pin'||key==='hide'){
    const hide=key==='hide'&&!room().hidden
    await api('modify',{id:current,action:key==='pin'?'pinned':'hidden'})
    closeModal();setTab('chats')
    if(hide)await openRoom(state.rooms.find(guide).id)
    else await refresh()
  }
  if(key==='older'){
    const id=current, term=search
    const page=await api('history',{id,before:rows[0].seq,query:term})
    if(id!==current||search!==term)return
    const before=stream.scrollHeight
    more=page.more;rows=page.items.concat(rows);renderStream()
    stream.scrollTop=stream.scrollHeight-before
  }
  if(key==='copy'||key==='reply'){
    const m=rows.find(r=>r.id===b.closest('article').dataset.mid)
    if(key==='copy'){await copyText(m.content);notice('메시지를 복사했어요.')}
    else{setQuote(m);field.focus()}
  }
  if(key==='unquote'){setQuote(null);field.focus()}
}
async function init(){
  document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i))
  theme(localStorage.theme==='dark')
  if(office&&!phone){g('theme').hidden=true;window.talk.onTheme(theme)}
  window.talk.onUpdate(value=>{
    if(value.phase!==updateState?.phase&&!dialog.open){
      if(value.phase==='available')notice('새 버전이 있어요. 설정에서 앱 업데이트를 열어 주세요.')
      if(value.phase==='ready')notice('업데이트 준비가 끝났어요. 설정에서 설치할 수 있어요.')
    }
    updateStatus(value)
  })
  updateStatus(await api('update-status'))
  state=await api('state')
  current=state.rooms.find(t=>t.id===localStorage.room&&!t.hidden)?.id||state.rooms.find(guide).id
  await refresh(true)
  document.addEventListener('click',e=>{
    const b=e.target.closest('button[data-guide]')
    if(b&&!b.disabled&&!b.onclick)void act(b)
  })
  field.oninput=fit
  recipient.onchange=()=>{if(selection&&selection.who!==recipient.value)notice('선택한 기능을 쓸 비서를 다시 고르거나 기능 선택을 취소해 주세요.')}
  field.onkeydown=e=>{
    if(!phone&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
      e.preventDefault();if(!room().busy) void send()
    }
  }
  g('filter').oninput=renderList
  // 파일: 고르기, 끌어다 놓기, 붙여넣기
  picker.onchange=()=>{const list=[...picker.files];picker.value='';void attach(list)}
  field.addEventListener('paste',e=>{const list=e.clipboardData?.files;if(list?.length){e.preventDefault();void attach(list)}})
  const carries=e=>[...e.dataTransfer?.types||[]].includes('Files')
  document.addEventListener('dragover',e=>{if(carries(e)){e.preventDefault();$('#write').classList.add('dropping')}})
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('#write').classList.remove('dropping')})
  document.addEventListener('drop',e=>{if(!carries(e))return;e.preventDefault();$('#write').classList.remove('dropping');if(!dialog.open)void attach(e.dataTransfer.files)})
  // 목록에서 오른쪽 클릭하면 그 방의 이름 바꾸기·지우기를 연다.
  $('#list').addEventListener('contextmenu',e=>{
    const b=e.target.closest('[data-room]')
    if(!b)return
    e.preventDefault()
    void openRoom(b.dataset.room).then(info)
  })
  g('keyword').oninput=e=>{search=e.target.value.trim();rows=[];void refresh(true)}
  document.addEventListener('keydown',e=>{
    if(dialog.open)return
    if(e.ctrlKey&&e.key==='n'){e.preventDefault();create()}
    if(e.ctrlKey&&e.key==='f'){e.preventDefault();showFind()}
    if(e.key==='Escape'){
      if(!$('#finder').hidden)showFind(false)
      else if(quote)setQuote(null)
      else document.body.classList.remove('opened')
    }
  })
  let timer
  window.talk.onChange(()=>{clearTimeout(timer);timer=setTimeout(async()=>{
    const waiting=state.assistants.invite
    await refresh()
    const joined=waiting?.connector&&!state.assistants.invite&&state.people.find(p=>p.assistant&&p.active&&p.ready&&(p.id===waiting.id||p.name===waiting.name))
    if(joined)notice(joined.name+' 연결됐어요. 비서 앱에 “커넥터로 새 질문을 확인하고 답해 줘. 매시간 확인해 줘”라고 보내세요.')
    if(dialog.open&&$('#assistant-panel'))await showAssistants()
    else if(state.assistants.invite?.claimed)notice('비서 앱에서 요청이 왔어요. 비서 앱 연결을 열어 승인해 주세요.')
  },85)})
  window.talk.onPhone(()=>{if(dialog.open&&$('#phone-panel'))void showPhone()})
  window.addEventListener('focus',()=>{if(room()?.unread)void refresh()})
  await mountGuides(phone,office)
}
init().catch(e=>{console.error(e);stream.textContent='화면을 열지 못했어요. '+e.message})
