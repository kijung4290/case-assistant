// 파일 첨부와 결과 파일을 검사한다. AI는 가짜이고 밖으로 나가지 않는다. 한글 문서는 이 PC의 kordoc으로 확인한다(없으면 그 부분만 건너뜀).
import {strict as assert} from 'node:assert'
import {execFileSync} from 'node:child_process'
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {deflateRawSync} from 'node:zlib'
import {openTalk} from '../.build/service.mjs'
import {deck,outline} from '../slides.mjs'
import {build,cleanName,decode,extract,judge,openable,split,workbook} from '../files.mjs'
const tmp=join(tmpdir(),'office-talk-tests');mkdirSync(tmp,{recursive:true})
const folder=mkdtempSync(join(tmp,'files-')),b64=s=>Buffer.from(s).toString('base64')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const find=t=>[[/\d{6}-[1-4]\d{6}/,'주민등록번호'],[/010-\d{4}-\d{4}/,'휴대전화'],[/033-\d{3}-\d{4}/,'전화번호']].filter(([r])=>r.test(t)).map(([,n])=>n)
const screen=t=>find(t).length?'개인정보 모양이 있어요.':'';screen.types=find
const kordoc=existsSync(process.env.OFFICE_TALK_KORDOC??join(process.env.APPDATA||'','npm/node_modules/kordoc/dist/cli.js'))

// ── 글 꺼내기·판정·만들기 ──
assert.equal(cleanName('..\\..\\비밀/../보고서?.md'),'보고서.md');assert.equal(cleanName('con.txt'),'파일_con.txt');assert.equal(cleanName('a\u202etxt.exe'),'atxt.exe');assert.equal(cleanName('...'),'파일.txt')
assert.equal(decode(Buffer.from('b0a1b3aa','hex')),'가나');assert.equal(decode(Buffer.from('\ufeff가','utf16le')),'가');assert.throws(()=>decode(Buffer.from([1,0,2])),/글 파일/)
const sheet=workbook('이름,수량,비고\n사과,3,"쉼표, 따옴표""\n줄"\n007,1.5,=1+1'),read=await extract('표.xlsx',sheet)
assert.equal(read.text,'## Sheet1\n이름,수량,비고\n사과,3,"쉼표, 따옴표""\n줄"\n007,1.5,=1+1');assert(!sheet.includes('<f>'))
const docx=parts=>{ // 번호가 글 조각 사이에서 끊긴 워드 문서
  const list=[],dir=[];let at=0
  for(const [name,text] of parts){const n=Buffer.from(name),raw=Buffer.from(text),body=deflateRawSync(raw),h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(8,8);h.writeUInt32LE(body.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(n.length,26)
    const d=Buffer.alloc(46);d.writeUInt32LE(0x02014b50);d.writeUInt16LE(8,10);d.writeUInt32LE(body.length,20);d.writeUInt32LE(raw.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(at,42);list.push(h,n,body);dir.push(d,n);at+=30+n.length+body.length}
  const c=Buffer.concat(dir),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(parts.length,8);e.writeUInt16LE(parts.length,10);e.writeUInt32LE(c.length,12);e.writeUInt32LE(at,16);return Buffer.concat([...list,c,e])
}
const word=docx([['word/document.xml','<w:document><w:p><w:r><w:t>행사 안내</w:t></w:r></w:p></w:document>'],['word/header1.xml','<w:hdr><w:p><w:r><w:t>문의 010-12</w:t></w:r><w:r><w:t>34-5678</w:t></w:r></w:p></w:hdr>']])
process.env.OFFICE_TALK_KORDOC=''
// 일부러 망가뜨린 문서가 앱을 오래 멈추게 하지 못한다
for(const [name,parts] of [['a.docx',[['word/document.xml','<'.repeat(3e6)]]],['a.xlsx',[['xl/worksheets/sheet1.xml','<row><c r="A1">'.repeat(2e5)],['xl/sharedStrings.xml','<si><rPh>'.repeat(3e5)]]]]){const t0=Date.now();await extract(name,docx(parts));assert(Date.now()-t0<3000,name+' '+(Date.now()-t0)+'ms')}
await assert.rejects(extract('a.docx',docx([['word/document.xml','가'.repeat(2e7)]])));await assert.rejects(extract('a.docx',Buffer.from('504b030400','hex')),/손상/)
const rich=docx([['xl/workbook.xml','<sheets><sheet name="1월 &amp; 2월" sheetId="1"/></sheets>'],['xl/sharedStrings.xml','<sst><si><r><t>가</t></r><r><t>나</t></r><rPh><t>XX</t></rPh></si><si><t/></si><si><t>다,라</t></si></sst>'],['xl/worksheets/sheet1.xml','<sheetData><row r="1"><c r="B1" t="s"><v>0</v></c><c r="C1"/><c r="D1" t="s"><v>2</v></c></row><row r="2"/><row r="3"><c r="A3"><f>1+1</f><v>2</v></c></row></sheetData>']])
assert.equal((await extract('a.xlsx',rich)).text,'## 1월 & 2월\n,가나,,"다,라"\n\n2')
assert.equal((await extract('안내.docx',word)).text,'행사 안내');assert.match(judge('안내.docx',await extract('안내.docx',word),find).why,/휴대전화/)
delete process.env.OFFICE_TALK_KORDOC
assert.equal(judge('a.txt',{text:'x',all:'문의 033-123-4567'},find).state,'ask');assert.equal(judge('a.png',{text:null,all:''},find).state,'ask');assert.equal(judge('a.txt',{text:'x',all:'x'},find).state,'clean')
assert.deepEqual(split('정리했어요.\n\n<<<FILE: 결과.csv\n가,나\n1,2\nFILE>>>'),{text:'정리했어요.',made:[{name:'결과.csv',text:'가,나\n1,2'}]});assert.equal(split('<<<FILE: a.md\nx\nFILE>>>').text,'파일을 만들었어요.');assert.equal(split('그냥 답').made.length,0)
for(const s of ['<<<표.csv\n1\n>>>','<<<파일: 표.csv\n1\n파일>>> ','  <<< FILE:표.csv\r\n1\r\nFILE>>>'])assert.deepEqual(split(s).made,[{name:'표.csv',text:'1'}],s)
assert.equal(split('a <<< b\n>>> c').made.length,0);assert.deepEqual(split('<<<FILE: 파일 목록.csv\n1\nFILE>>>\n<<<FILE: b.md\n2\nFILE>>>').made.map(f=>f.name),['파일 목록.csv','b.md'])
assert.equal((await build('표.csv','```csv\n가,나\n```')).data.toString(),'\ufeff가,나');assert.equal((await build('실행.exe','MZ')).name,'실행.md');assert(!openable('a.html')&&openable('a.hwpx'))
// 발표자료: 표지, 장 나누기, 표, 번호, 넘치면 다음 장
const plan=outline('# 사업 안내\n2027. 1.\n\n## 첫 장\n- **가** 나\n  - 다\n1. 하나\n\n## 표\n| a | b |\n|---|---|\n| 1 | <2> |\n---\n### 셋째\n글')
assert.deepEqual(plan.map(s=>[s.title,s.cover,s.items.length]),[['사업 안내',true,1],['첫 장',false,3],['표',false,1],['셋째',false,1]]);assert.equal(plan[0].items[0].text,'2027. 1.');assert.equal(plan[1].items[2].no,1);assert.deepEqual(plan[2].items[0].table,[['a','b'],['1','<2>']])
const ppt=await build('안내.pptx','# 제목\n## 길다\n'+'- 아주 긴 글머리 내용이 한 줄을 넘어가도록 길게 적은 문장입니다. 그래서 여러 장으로 나뉘어야 합니다.\n'.repeat(20)+'## 표\n|가|나|\n|--|--|\n'+'|1|&2|\n'.repeat(25));assert.equal(ppt.name,'안내.pptx')
const shown=(await extract('a.pptx',ppt.data)).text;assert(shown.includes('길다 (이어서)')&&shown.includes('표 (이어서)')&&shown.includes('&2'));assert.equal((shown.match(/아주 긴 글머리/g)||[]).length,20);assert.equal((shown.match(/&2/g)||[]).length,25)
assert.equal(deck('').filter(([n])=>/slide\d+\.xml$/.test(n)).length,1)
console.log('통과 · 글 꺼내기(엑셀·워드·옛 한글 글자), 머리말 속 번호 찾기, 이름 정리, 결과 파일 만들기')

// ── 대화 ──
let origin,answer='확인했어요.',seen=[]
const fixed={endpoint:'https://pc.test.ts.net:10000',connect({origin:o,onReady}){origin=o;const t=setTimeout(onReady,1);return {close:async()=>clearTimeout(t)}}}
const open=()=>openTalk({folder,port:0,screen,gatewayOptions:{fixed},runner:async(_p,key,cwd,prompt,_s,more)=>{seen.push({key,prompt,cwd,files:more.images.length?readdirSync(cwd):[],...more});return typeof answer==='function'?answer(key):answer}})
const stored=()=>readdirSync(join(folder,'파일'))
let talk=await open()
const api=(a,p)=>talk.request(a,p),idle=async()=>{for(let i=0;i<300&&talk.busy();i++)await wait(20);assert(!talk.busy())}
const add=(id,name,data)=>api('file-add',{id,name,data:Buffer.isBuffer(data)?data.toString('base64'):b64(data)})
const history=async id=>(await api('history',{id})).items
try{
  const people=(await api('state')).people,codex=people.find(p=>p.code==='codex').id,claude=people.find(p=>p.code==='claude').id,gemini=people.find(p=>p.code==='gemini').id,park=(await api('state')).park
  const room=await api('start',{members:[codex,claude],title:'자료 정리'}),ok={approved:[codex,claude,gemini]}
  // 보내기 전 검사
  for(const [name,data,why] of [['프로그램.exe','MZ',/형식은/],['가짜.pdf','hello',/확장자와/],['빈.txt','',/빈 파일/]])await assert.rejects(add(room,name,data),why)
  const bad=await add(room,'명단.txt','홍길동 010-1234-5678');assert.equal(bad.state,'block');await assert.rejects(api('send',{id:room,text:'정리',files:[bad.id],filesChecked:true,...ok}),/휴대전화/)
  assert.equal((await add(room,'010-1234-5678.txt','내용')).state,'block')
  const soft=await add(room,'공문.txt','문의: 033-123-4567');assert.equal(soft.state,'ask');await assert.rejects(api('send',{id:room,text:'정리',files:[soft.id],...ok}),/먼저 확인/)
  await api('file-drop',{file:bad.id});await assert.rejects(api('file-read',{file:bad.id}),/찾지 못/);assert.equal((await history(room)).length,0)
  // 파일을 읽고 결과 파일을 답장에 붙인다
  const csv=await add(room,'행사목록.csv','행사,인원\n교육,12\n나눔,55');assert.equal(csv.state,'clean')
  answer=key=>key==='codex'?'합계는 67명이에요.\n<<<FILE: 행사목록_합계.xlsx\n행사,인원\n합계,67\nFILE>>>':'좋아요.'
  await api('send',{id:room,text:'합계를 더해 엑셀로 만들어 줘',files:[csv.id,soft.id],filesChecked:true,...ok});await idle()
  const rows=await history(room);assert.deepEqual(rows[0].files.map(f=>f.name),['행사목록.csv','공문.txt']);assert.equal(rows[1].content,'합계는 67명이에요.');assert.equal(rows[1].files[0].name,'행사목록_합계.xlsx')
  assert(seen[0].prompt.includes('교육,12')&&seen[0].prompt.includes('문의: 033')&&seen[0].minutes===10&&!seen[0].images.length)
  const xlsx=Buffer.from((await api('file-read',{file:rows[1].files[0].id})).data,'base64');assert.match((await extract('a.xlsx',xlsx)).text,/합계,67/)
  assert(seen[1].prompt.includes('## Sheet1'),'다음 팀원이 앞선 결과 파일을 보지 못했습니다.')
  // 이어서 시키기: 다시 붙이지 않아도 최근 파일을 함께 본다
  seen=[];answer='네.';await api('send',{id:room,text:'방금 파일에서 나눔만 알려 줘',target:codex,...ok});await idle();assert(seen[0].prompt.includes('나눔,55'))
  // AI가 만든 파일에 개인정보가 있으면 다른 AI에는 건네지 않는다
  answer=key=>key==='codex'?'<<<FILE: 연락.txt\n010-9999-8888\nFILE>>>':'네.';seen=[]
  await api('send',{id:room,text:'새로 적어 줘',...ok});await idle();assert(!seen[1].prompt.includes('9999'));assert.equal((await history(room)).at(-2).files[0].name,'연락.txt')
  console.log('통과 · 보내기 전 개인정보 확인, 파일 읽고 결과 엑셀 받기, 이어서 시키기, 개인정보 든 결과는 전달 안 함')

  // 그림은 사본만 작업 폴더에 두고 끝나면 지운다
  const png=Buffer.from('89504e470d0a1a0a0000','hex'),pic=await add(room,'현수막 사진.png',png);assert.equal(pic.state,'ask')
  seen=[];answer='그림을 봤어요.';await api('send',{id:room,text:'',files:[pic.id],filesChecked:true,target:claude,...ok});await idle()
  assert.deepEqual(seen[0].files,['image-1.png']);assert(!existsSync(seen[0].cwd));assert.match((await history(room)).at(-2).content,/핵심을 정리/)
  const solo=await api('start',{members:[gemini]}),pic2=await add(solo,'a.png',png)
  await api('send',{id:solo,text:'봐 줘',files:[pic2.id],filesChecked:true,...ok}).catch(()=>{});await idle()
  const issue=(await api('state')).rooms.find(r=>r.id===solo).errors[0];if(issue)assert.match(issue.message,/그림을 전달할 수 없어요/)
  const offline=(await api('state')).rooms.find(r=>r.peers[0]===park).id,note=await add(offline,'a.txt','x');await assert.rejects(api('send',{id:offline,text:'봐',files:[note.id]}),/도우미는/)
  await assert.rejects(api('send',{id:room,text:'x',files:[note.id],...ok}),/찾지 못/) // 다른 방에 붙인 파일
  console.log('통과 · 그림은 사본만 건네고 지움, 그림을 못 보는 AI와 도우미는 안내')

  if(kordoc){
    const made=await build('공문.hwpx','# 행사 안내\n\n일시: 1월 4일\n\n장소: 강당');assert.equal(made.name,'공문.hwpx')
    const doc=await add(room,'공문.hwpx',made.data);assert.equal(doc.state,'clean');seen=[]
    answer=()=>{const text=/\[파일 공문\.hwpx\]\n([\s\S]*?)\n\[파일 끝\]/.exec(seen[0].prompt)[1];return '날짜를 바꿨어요.\n<<<FILE: 공문_수정.hwpx\n'+text.replace('1월 4일','1월 11일')+'\nFILE>>>'}
    await api('send',{id:room,text:'날짜를 1월 11일로 바꿔 줘',files:[doc.id],target:codex,...ok});await idle()
    const last=(await history(room)).at(-1);assert.equal(last.content,'날짜를 바꿨어요.');assert.equal(last.files[0].name,'공문_수정.hwpx')
    const back=(await extract('a.hwpx',Buffer.from((await api('file-read',{file:last.files[0].id})).data,'base64'))).text;assert(back.includes('1월 11일')&&!back.includes('1월 4일')&&back.includes('강당'))
    console.log('통과 · 한글 문서를 서식 그대로 고친 결과 받기')
  }else console.log('건너뜀 · kordoc이 없어 한글 문서는 확인하지 않음')

  // ── 비서 앱 ──
  await api('assistant-start');for(let i=0;i<100&&(await api('assistant-status')).phase!=='online';i++)await wait(20)
  const join1=async(kind,name)=>{const key=(await api('assistant-invite',{kind,name,method:'connector'})).split('/').pop();await rpc(key,'ping');return {key,id:(await api('state')).people.find(p=>p.name===name).id}}
  const rpc=async(key,method,params)=>(await (await fetch(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})).json()).result
  const tool=async(key,name,args={})=>{const r=await rpc(key,'tools/call',{name,arguments:args});let v=r.content[0];if(v.type==='text')try{v=JSON.parse(v.text)}catch{v=v.text};return {value:v,error:r.isError}}
  const muse=await join1('muse','뮤즈'),pickle=await join1('pickle','피클')
  assert.deepEqual((await rpc(muse.key,'tools/list')).tools.map(t=>t.name),['check_inbox','get_file','get_upload_link','send_reply'])
  const both=await api('start',{members:[muse.id,pickle.id],title:'비서 둘'}),all={approved:[muse.id,pickle.id]}
  const long='가'.repeat(50000),big=await add(both,'긴 글.txt',long),photo=await add(both,'사진.png',png)
  await api('send',{id:both,text:'내일 일정 확인하고 이 파일도 정리해 줘',files:[big.id,photo.id],filesChecked:true,target:muse.id,...all})
  const inbox=(await tool(muse.key,'check_inbox')).value,[q]=inbox.items
  assert.match(inbox.note,/커넥터와 도구\(일정, 메일/);assert.match(inbox.note,/먼저 답장으로 내용을 보여 주고/);assert.match(inbox.note,/예전에 받은 안내보다 우선/)
  assert.equal(q.files[0].text.length,8000);assert.equal(q.files[0].more,true);assert.match(q.files[1].note,/get_file/)
  const first=(await tool(muse.key,'get_file',{id:big.id})).value,rest=(await tool(muse.key,'get_file',{id:big.id,offset:first.next_offset})).value;assert.equal(first.text+rest.text,long);assert.equal(rest.next_offset,undefined)
  assert.deepEqual((await tool(muse.key,'get_file',{id:photo.id})).value,{type:'image',data:png.toString('base64'),mimeType:'image/png'})
  // 다른 비서, 키 없는 요청, 비서톡 밖의 파일은 받을 수 없다
  const get=(path,key)=>fetch(origin+path,{headers:key?{authorization:'Bearer '+key}:{}})
  assert.equal((await tool(pickle.key,'get_file',{id:big.id})).error,true);assert.equal((await get('/files/'+big.id,pickle.key)).status,404);assert.equal((await get('/files/'+big.id)).status,401)
  for(const p of ['/files/..%2ftalk.sqlite','/files/file_x','/files/'+csv.id])assert.equal((await get(p,muse.key)).status,404,p)
  const raw=await get('/files/'+photo.id,muse.key);assert.equal(raw.status,200);assert.match(raw.headers.get('content-disposition'),/attachment; filename\*=UTF-8''%EC/);assert.deepEqual(Buffer.from(await raw.arrayBuffer()),png)
  assert.equal(await (await get('/files/'+big.id+'?text=1',muse.key)).text(),long)
  // 결과 파일 돌려주기: 문제가 있으면 까닭을 알려 주고, 고쳐서 같은 질문에 다시 보낼 수 있다
  const wrong=await tool(muse.key,'send_reply',{id:q.id,text:'여기요',files:[{name:'가짜.pdf',base64:b64('hello')}]});assert(wrong.error);assert.match(wrong.value,/확장자와[\s\S]*다시 보내세요/);assert.equal((await history(both)).length,1)
  for(const files of ['x',[{}],[{name:'a.txt'}],Array(6).fill({name:'a.txt',text:'x'})])assert.equal((await tool(muse.key,'send_reply',{id:q.id,text:'x',files})).error,true)
  assert.equal((await tool(muse.key,'send_reply',{id:q.id,text:'',files:[{name:'../../일정.xlsx',text:'시간,일정\n10:00,회의'},{name:'메모.txt',base64:b64('글')}]})).error,false)
  const got=(await history(both)).at(-1);assert.equal(got.content,'파일을 보냈어요.');assert.deepEqual(got.files.map(f=>f.name),['일정.xlsx','메모.txt'])
  // 커넥터만 쓰는 비서는 일회용 주소로 실제 파일을 올린다. 답장하면 저절로 붙는다
  assert.match(inbox.note,/비서톡에서는 할 수 없다거나/);assert.match(inbox.note,/깃허브/);assert.match(inbox.note,/get_upload_link/);assert(!inbox.note.includes('POST BASE'))
  await api('send',{id:both,text:'PPT로 만들어 줘',target:muse.id,...all});const [want]=(await tool(muse.key,'check_inbox')).value.items
  for(const args of [{id:q.id,name:'a.pptx'},{id:want.id,name:'이름만'},{id:want.id}])assert.equal((await tool(muse.key,'get_upload_link',args)).error,true)
  const up=(await tool(muse.key,'get_upload_link',{id:want.id,name:'발표.pptx'})).value;assert.match(up.url,/^https:\/\/pc\.test\.ts\.net:10000\/up\/[\w-]{32}$/)
  const put=(url,body,headers={})=>fetch(url.replace(fixed.endpoint,origin),{method:'POST',body,headers});assert.equal((await put(up.url,ppt.data)).status,200);assert.equal((await put(up.url,ppt.data)).status,404,'일회용 주소를 두 번 썼습니다.')
  assert.equal((await history(both)).filter(m=>m.files?.some(f=>f.name==='발표.pptx')).length,0);assert.equal((await tool(muse.key,'send_reply',{id:want.id,text:''})).error,false)
  const shownBack=(await history(both)).at(-1);assert.equal(shownBack.content,'파일을 보냈어요.');assert.equal(shownBack.files[0].name,'발표.pptx');assert.deepEqual(Buffer.from((await api('file-read',{file:shownBack.files[0].id})).data,'base64'),ppt.data)
  // 파일을 만들 수 없는 비서가 글로 적어 줘도 앱이 PPT로 만든다
  await api('send',{id:both,text:'다시',target:muse.id,...all});await tool(muse.key,'send_reply',{id:(await tool(muse.key,'check_inbox')).value.items[0].id,text:'여기요',files:[{name:'안내.pptx',text:'# 안내\n## 하나\n- 둘'}]});assert.match((await extract('a.pptx',Buffer.from((await api('file-read',{file:(await history(both)).at(-1).files[0].id})).data,'base64'))).text,/하나/)
  // HTTP로 답하는 비서
  await api('send',{id:both,text:'피클 차례',target:pickle.id,...all});const item=(await (await get('/inbox',pickle.key)).json())
  assert.match(item.note,/커넥터와 도구/);assert.match(item.note,/POST BASE\/files\?for=/);assert(!item.note.includes('get_upload_link'))
  // 만든 파일을 그대로 올리기: 자기 질문에만, 형식이 맞을 때만, 양식으로 감싸 보내도 받는다
  const mineOnly=(id,name,body,key=pickle.key,headers={})=>fetch(origin+'/files?for='+id+'&name='+encodeURIComponent(name),{method:'POST',body,headers:{...(key?{authorization:'Bearer '+key}:{}),...headers}}),ask=item.items[0].id
  assert.equal((await mineOnly(ask,'a.pptx',ppt.data,'')).status,401);assert.equal((await mineOnly(ask,'a.pptx',ppt.data,muse.key)).status,404);assert.equal((await mineOnly(want.id,'a.pptx',ppt.data)).status,404)
  const refused=await mineOnly(ask,'설치.exe','MZ');assert.equal(refused.status,400);assert.match((await refused.json()).message,/이 형식은/);assert.equal((await mineOnly(ask,'가짜.pptx','hello')).status,400)
  assert.equal((await mineOnly(ask,'피클 발표.pptx',ppt.data,pickle.key,{'content-type':'application/octet-stream'})).status,200)
  const form=new FormData();form.append('file',new Blob([ppt.data]),'form.pptx');assert.equal((await fetch(origin+'/files?for='+ask,{method:'POST',body:form,headers:{authorization:'Bearer '+pickle.key}})).status,200)
  await assert.rejects(api('send',{id:both,text:'x',files:[stored().find(d=>/^file_[a-f0-9]{32}$/.test(d)&&existsSync(join(folder,'파일',d,'피클 발표.pptx')))],...all}),/찾지 못/)
assert.match(await (await get('/guide')).text(),/files\/<파일 id>/)
  const sent=await fetch(origin+'/reply',{method:'POST',headers:{authorization:'Bearer '+pickle.key},body:JSON.stringify({id:item.items[0].id,text:'여기 있어요',files:[{name:'결과.md',text:'# 결과'}]})});assert.equal(sent.status,200)
  assert.deepEqual((await history(both)).at(-1).files.map(f=>f.name).sort(),['form.pptx','결과.md','피클 발표.pptx'])
  assert.equal((await mineOnly(ask,'늦은.pptx',ppt.data)).status,404) // 이미 답한 질문
  console.log('통과 · 비서가 자기 질문의 파일만 읽음, 긴 글 나눠 받기, 결과 파일 돌려주기, 커넥터로 일하는 안내')

  // 앞 대화 잇기: 둘에게 함께 물어도 "해줘"가 무엇인지 알 수 있다 (2027-01-02 실제로 겪은 일)
  const trio=await api('start',{members:[pickle.id,muse.id],title:'함께 묻기'}),doc=await add(trio,'안내문.txt','설 연휴 휴관 안내')
  const pull=async key=>(await tool(key,'check_inbox')).value.items.filter(m=>m.chat===trio),say=(key,id,text,files)=>tool(key,'send_reply',{id,text,...(files&&{files})})
  await api('send',{id:trio,text:'이거 요약해줘',files:[doc.id],...all});const [p1]=await pull(pickle.key);assert.equal(p1.recent,undefined);await say(pickle.key,p1.id,'휴관 안내예요.')
  await api('send',{id:trio,text:'해당 내용을 PPT로 만들어줘',...all});const [p2]=await pull(pickle.key)
  assert.deepEqual(p2.recent.map(r=>[r.name,r.text]),[['사용자','이거 요약해줘'],['피클(나)','휴관 안내예요.']]);assert.deepEqual(p2.recent[0].files,[{id:doc.id,name:'안내문.txt'}])
  await say(pickle.key,p2.id,'만들었어요.',[{name:'휴관 안내.pptx',text:'# 휴관\n## 기간\n- 설 연휴'}])
  // 늦게 온 뮤즈는 밀린 질문 둘을 겹치지 않는 앞 대화와 함께 받고, 피클이 만든 파일도 볼 수 있다
  const late=await pull(muse.key);assert.deepEqual(late.map(m=>m.text),['이거 요약해줘','해당 내용을 PPT로 만들어줘']);assert.equal(late[0].recent,undefined);assert.equal(late[0].later,undefined)
  assert.deepEqual(late[1].recent.map(r=>r.name),['피클']);assert.deepEqual(late[1].later.map(r=>r.files[0].name),['휴관 안내.pptx'])
  assert.match((await tool(muse.key,'get_file',{id:late[1].later[0].files[0].id})).value.text,/설 연휴/);assert.match((await tool(pickle.key,'get_file',{id:doc.id})).value.text,/휴관/)
  await say(muse.key,late[0].id,'요약했어요.');await say(muse.key,late[1].id,'용도가 무엇인가요? 만들어도 될까요?')
  await api('send',{id:trio,text:'해줘',...all});const [go]=await pull(muse.key);assert.deepEqual(go.recent.slice(-2).map(r=>[r.name,r.text]),[['뮤즈(나)','요약했어요.'],['뮤즈(나)','용도가 무엇인가요? 만들어도 될까요?']]);assert(go.recent.some(r=>r.text.includes('PPT로')))
  assert.match((await tool(muse.key,'check_inbox')).value.note,/"해줘", "그거"[\s\S]*허락한 것이니 다시 묻지 말고/);await say(muse.key,go.id,'네');await say(pickle.key,(await pull(pickle.key))[0].id,'네')
  // 한 명에게만 한 말과 그 파일, 개인정보가 든 답은 다른 비서에게 넘기지 않는다
  const only=await add(trio,'뮤즈만.txt','비공개 초안');await api('send',{id:trio,text:'뮤즈만 봐',files:[only.id],target:muse.id,...all});await say(muse.key,(await pull(muse.key))[0].id,'담당자는 010-5555-6666이에요')
  await api('send',{id:trio,text:'정리해줘',...all});const hidden=JSON.stringify(await pull(pickle.key));assert(!/뮤즈만|010-5555/.test(hidden));assert.equal((await tool(pickle.key,'get_file',{id:only.id})).error,true)
  // 방금 만든 파일을 이어서 고칠 때도 원본을 찾는다. 아주 긴 대화는 최근 것만
  for(let i=0;i<15;i++){await api('send',{id:trio,text:'긴 말 '+i+'나'.repeat(3000),target:pickle.id,...all});await say(pickle.key,(await pull(pickle.key)).at(-1).id,'응 '+i)}
  await api('send',{id:trio,text:'마지막',target:pickle.id,...all});const tail=(await pull(pickle.key)).at(-1).recent;assert(tail.length<=12&&tail.reduce((n,r)=>n+r.text.length,0)<=16100);assert.equal(tail.at(-1).text,'응 14')
  console.log('통과 · 함께 물어도 앞 대화가 이어짐, 늦게 온 비서도 순서대로, 한 명에게 한 말과 개인정보는 넘기지 않음')

  // 지우기와 다시 켜기
  const mine=(await history(room)).flatMap(m=>m.files||[]).map(f=>f.id);assert(mine.every(id=>stored().includes(id)))
  await api('delete-room',{id:room});assert(!stored().some(d=>mine.some(id=>d.startsWith(id))),'대화방을 지웠는데 파일이 남았습니다.')
  const draft=await add(both,'보내지 않은 글.txt','x');mkdirSync(join(folder,'작업/남은것'),{recursive:true});writeFileSync(join(folder,'작업/남은것/image-1.png'),'x')
  talk.close();talk=await open();assert(!stored().some(d=>d.startsWith(draft.id)));assert(!existsSync(join(folder,'작업')));const last=(await history(both)).at(-1).files;assert.equal(last.length,3)
  const kept=talk.file(last.find(f=>f.name==='결과.md').id);assert.equal(readFileSync(kept.path,'utf8'),'# 결과')
  console.log('통과 · 대화방을 지우면 파일도 지움, 보내지 않은 파일은 다시 켤 때 정리, 보낸 파일은 유지')
}finally{talk.close()}
process.exit(0)
