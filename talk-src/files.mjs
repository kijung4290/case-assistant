// 비서톡에 붙인 파일. 원본은 기록 폴더의 '파일'에만 두고, AI에는 꺼낸 글(그림은 사본)만 건넨다.
// AI에는 파일을 쓰거나 명령을 실행할 권한을 주지 않는다. 결과 파일은 AI가 글로 적어 주면 앱이 만든다.
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'
import { deck } from './slides.mjs'

const MB=1024*1024
export const limits={one:20*MB,count:5,total:40*MB,text:400000,prompt:100000}
const kinds={
  text:['txt','md','csv','tsv','json','xml','html','htm','log','srt','yaml','yml'],
  doc:['hwp','hwpx','pdf','docx','xlsx','pptx'],
  image:['png','jpg','jpeg','webp','gif']
}
export const accepted=Object.values(kinds).flat()
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',pdf:'application/pdf',
  hwp:'application/x-hwp',hwpx:'application/hwp+zip',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'}
const ext=name=>extname(name).slice(1).toLowerCase()
const stem=name=>name.slice(0,name.length-extname(name).length)
export const kindOf=name=>Object.keys(kinds).find(k=>kinds[k].includes(ext(name)))
export const typeOf=name=>types[ext(name)]||'text/plain; charset=utf-8'
// 누르면 프로그램처럼 동작할 수 있는 형식은 앱에서 바로 열지 않고 저장만 한다.
export const openable=name=>!['html','htm','xml'].includes(ext(name))
function check(ok,message){if(!ok)throw Error(message)}

/** 파일 이름만 남긴다. 폴더 이동 글자와 Windows에서 못 쓰는 이름은 바꾼다. */
export function cleanName(name){
  let s=basename(String(name||'').replaceAll('\\','/')).normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/^[.\s]+|[.\s]+$/g,'')
  if(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s))s='파일_'+s
  const e=extname(s)
  return (s.slice(0,s.length-e.length).slice(0,90)+e.slice(0,10))||'파일.txt'
}

// ── 글 꺼내기 ──────────────────────────────────────────────
export function decode(buf){
  if(buf[0]===0xff&&buf[1]===0xfe)return new TextDecoder('utf-16le').decode(buf)
  if(buf[0]===0xfe&&buf[1]===0xff)return new TextDecoder('utf-16be').decode(buf)
  check(!buf.includes(0),'글 파일이 아니에요. 확장자를 확인해 주세요.')
  try{return new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{return new TextDecoder('euc-kr').decode(buf)}
}
/** 압축 문서(docx·xlsx·pptx·hwpx)의 안쪽 파일. 부풀린 압축에 메모리가 넘치지 않게 크기를 막는다. */
function unzip(buf){
  const end=buf.lastIndexOf(Buffer.from('PK\x05\x06','latin1'))
  check(end>=0,'문서가 손상됐거나 암호가 걸려 있어요.')
  const out=new Map()
  let at=buf.readUInt32LE(end+16),left=90*MB
  for(let n=Math.min(buf.readUInt16LE(end+10),5000);n>0;n--){
    if(at+46>buf.length||buf.readUInt32LE(at)!==0x02014b50)break
    const method=buf.readUInt16LE(at+10),packed=buf.readUInt32LE(at+20),nameLength=buf.readUInt16LE(at+28),head=buf.readUInt32LE(at+42)
    const name=buf.toString('utf8',at+46,at+46+nameLength)
    at+=46+nameLength+buf.readUInt16LE(at+30)+buf.readUInt16LE(at+32)
    if(!/\.(xml|rels)$/i.test(name))continue
    const start=head+30+buf.readUInt16LE(head+26)+buf.readUInt16LE(head+28),body=buf.subarray(start,start+packed)
    const data=method===8?inflateRawSync(body,{maxOutputLength:Math.min(40*MB,left)}):body
    left-=data.length
    check(left>0,'문서가 너무 커서 읽을 수 없어요.')
    out.set(name,data.toString('utf8'))
  }
  return out
}
// 닫히지 않은 꺾쇠가 많은 망가진 문서에도 글자 수만큼만 걸리게, 태그 안에서는 다음 <를 넘어가지 않는다.
const plain=s=>s.replace(/<[^<>]*>/g,'').replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi,(_,d,h,n)=>n?{amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[n.toLowerCase()]:String.fromCodePoint(Math.min(0x10ffff,d?+d:parseInt(h,16))))
const lines=xml=>plain(xml.replace(/<(?:w:tab|hp:tab)\b[^<>]*>/g,'\t').replace(/<\/(?:w:p|a:p|hp:p|si|row)>|<(?:w:br|hp:lineBreak)\b[^<>]*>/g,'\n').replace(/<\/(?:w:tc|hp:tc|c)>/g,'\t'))
const inOrder=(zip,pattern)=>[...zip.keys()].filter(k=>pattern.test(k)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
function sheets(zip){
  const shared=[];let part=null,ruby=false
  for(const [,close,tag,attrs,text] of (zip.get('xl/sharedStrings.xml')||'').matchAll(/<(\/?)(si|t|rPh)\b([^<>]*)>([^<]*)/g)){
    const empty=attrs.endsWith('/')
    if(tag==='rPh')ruby=!close&&!empty
    else if(tag==='t'){if(!close&&!empty&&!ruby&&part!==null)part+=text}
    else if(close||empty){shared.push(plain(part||''));part=null}
    else part=''
  }
  const names=[...(zip.get('xl/workbook.xml')||'').matchAll(/<sheet\b[^<>]*\bname="([^"<>]*)"/g)].map(m=>plain(m[1]))
  return inOrder(zip,/^xl\/worksheets\/sheet\d+\.xml$/).map((key,i)=>{
    const rows=[];let cells=null,col=0,type='',value=''
    const done=()=>{
      if(type==='s')value=shared[+value]??''
      else value=plain(value)
      cells[Math.min(col||cells.length+1,300)-1]=/[",\n]/.test(value)?'"'+value.replaceAll('"','""')+'"':value
    }
    for(const [,close,tag,attrs,text] of zip.get(key).matchAll(/<(\/?)(row|c|v|t)\b([^<>]*)>([^<]*)/g)){
      const empty=attrs.endsWith('/')
      if(tag==='row'){if(close||empty){rows.push(Array.from(cells||[],c=>c??'').join(','));cells=null}else cells=[]}
      else if(!cells)continue
      else if(tag==='c'){
        if(close){done();continue}
        col=[.../\br="([A-Z]{1,3})/.exec(attrs)?.[1]||''].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)
        type=/\bt="(\w+)"/.exec(attrs)?.[1]||'';value=''
        if(empty)done()
      }else if(!close&&!empty)value+=text
    }
    return '## '+(names[i]||'시트'+(i+1))+'\n'+rows.join('\n')
  }).join('\n\n')
}
/** 이 PC에 kordoc이 있으면 한글·PDF까지 읽고, 한글 문서를 서식 그대로 고친다. */
function kordoc(args,cwd,ms=90000){
  const cli=process.env.OFFICE_TALK_KORDOC??join(process.env.APPDATA||'','npm','node_modules','kordoc','dist','cli.js')
  if(!cli||!existsSync(cli))return Promise.resolve(false)
  // kordoc의 명령줄 도구는 Electron을 알아채면 인자를 한 칸 밀려 읽는다. 일반 Node처럼 읽게 표시해 준다.
  return new Promise(done=>execFile(process.execPath,['--import','data:text/javascript,process.defaultApp=true',cli,...args],{cwd,windowsHide:true,timeout:ms,maxBuffer:4*MB,env:{...process.env,ELECTRON_RUN_AS_NODE:'1'}},err=>done(!err||err.code===2)))
}
// fs.rmSync(recursive)는 Node 23에서 한글 이름을 지우지 못해 하나씩 지운다.
function wipe(dir){
  let list=[]
  try{list=readdirSync(dir,{withFileTypes:true})}catch{return}
  for(const d of list){const p=join(dir,d.name);if(d.isDirectory())wipe(p);else try{unlinkSync(p)}catch{}}
  try{rmdirSync(dir)}catch{}
}
async function inTemp(job){
  const dir=mkdtempSync(join(tmpdir(),'office-talk-file-'))
  try{return await job(dir)}finally{wipe(dir)}
}
/** { text: AI에 줄 글(없으면 null), all: 개인정보 검사용 글 전체(머리말·메모 포함) } */
export async function extract(name,data){
  const e=ext(name),kind=kindOf(name)
  if(kind==='image')return {text:null,all:''}
  if(kind==='text'){const text=decode(data);return {text,all:text}}
  let text=null,all=''
  if(['docx','xlsx','pptx','hwpx'].includes(e)){
    const zip=unzip(data)
    all=[...zip].filter(([k])=>/^(word|xl|ppt|Contents)\//.test(k)).map(([,v])=>lines(v)).join('\n')
    text=e==='xlsx'?sheets(zip):inOrder(zip,{docx:/^word\/document\.xml$/,pptx:/^ppt\/slides\/slide\d+\.xml$/,hwpx:/^Contents\/section\d+\.xml$/}[e]).map(k=>lines(zip.get(k))).join('\n\n')
  }
  if(e!=='xlsx'&&e!=='pptx')text=await inTemp(async dir=>{
    writeFileSync(join(dir,'in.'+e),data)
    await kordoc(['in.'+e,'-o','out.md'],dir)
    return existsSync(join(dir,'out.md'))?readFileSync(join(dir,'out.md'),'utf8'):text
  })
  text=text?.replace(/\n{4,}/g,'\n\n\n').trim()||null
  return {text,all:all+'\n'+(text||'')}
}
const magic={png:'89504e47',jpg:'ffd8ff',jpeg:'ffd8ff',gif:'47494638',webp:'52494646',pdf:'25504446',docx:'504b0304',xlsx:'504b0304',pptx:'504b0304',hwpx:'504b0304'}
function genuine(name,data){
  const e=ext(name),want=magic[e]
  if(e==='hwp')return ['d0cf11e0','48575020'].includes(data.toString('hex',0,4))
  return !want||data.toString('hex',0,want.length/2)===want
}
/** 받을 수 있는 파일인지 보고 정리한 이름을 돌려준다. */
export function sound(name,data){
  name=cleanName(name)
  check(kindOf(name),'이 형식은 주고받을 수 없어요. 한글·PDF·워드·엑셀(xlsx)·파워포인트·글·표·그림만 돼요.')
  check(data.length,'빈 파일이에요.')
  check(data.length<=limits.one,'파일 하나는 20MB까지예요.')
  check(genuine(name,data),'파일 내용이 확장자와 달라요. 원본을 확인해 주세요.')
  return name
}
// 이용자 개인을 바로 알 수 있는 것은 막고, 기관 연락처일 수도 있는 것은 사람이 확인하고 보낸다.
const never=['주민등록번호','휴대전화','계좌번호']
export function judge(name,{text,all},find){
  const found=find(all),hard=found.filter(t=>never.includes(t))
  if(hard.length)return {state:'block',why:hard.join(', ')+' 모양이 있어 보낼 수 없어요. 지운 파일로 다시 첨부해 주세요.'}
  if(kindOf(name)==='image')return {state:'ask',why:'그림 속 글자와 얼굴은 검사하지 못해요.'}
  if(text===null)return {state:'ask',why:'글을 꺼내지 못해 개인정보를 검사하지 못했어요.'}
  if(found.length)return {state:'ask',why:found.join(', ')+' 모양이 있어요. 이용자 정보가 아닌지 확인하세요.'}
  return {state:'clean',why:''}
}

// ── 결과 파일 만들기 ───────────────────────────────────────
function table(csv){
  const rows=[[]];let cell='',quoted=false
  const s=csv.replace(/\r\n?/g,'\n').replace(/^\ufeff/,'')
  for(let i=0;i<s.length;i++){
    const c=s[i]
    if(quoted){if(c==='"'&&s[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=false;else cell+=c}
    else if(c==='"'&&!cell)quoted=true
    else if(c===','||c==='\n'){rows.at(-1).push(cell);cell='';if(c==='\n')rows.push([])}
    else cell+=c
  }
  if(cell||rows.at(-1).length)rows.at(-1).push(cell)
  return rows.filter((r,i)=>r.length||i<rows.length-1)
}
function zip(files){
  const parts=[],index=[];let at=0
  for(const [name,text] of files){
    const raw=Buffer.from(text),body=deflateRawSync(raw),n=Buffer.from(name),crc=crc32(raw)
    const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(8,8);head.writeUInt16LE(0x21,12)
    head.writeUInt32LE(crc,14);head.writeUInt32LE(body.length,18);head.writeUInt32LE(raw.length,22);head.writeUInt16LE(n.length,26)
    const entry=Buffer.alloc(46);entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(20,4);head.copy(entry,6,4,28);entry.writeUInt32LE(at,42)
    parts.push(head,n,body);index.push(entry,n);at+=30+n.length+body.length
  }
  const list=Buffer.concat(index),end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(list.length,12);end.writeUInt32LE(at,16)
  return Buffer.concat([...parts,list,end])
}
const xml=s=>s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const column=n=>{let s='';for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s}
/** 쉼표로 나눈 표 → 엑셀. 수식처럼 보이는 글도 글자로만 넣는다. */
export function workbook(csv){
  const x='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/',main=ns+'spreadsheetml/2006/main',rel=ns+'officeDocument/2006/relationships'
  const rows=table(csv).map((r,i)=>`<row r="${i+1}">`+r.map((v,j)=>{
    const ref=column(j)+(i+1)
    return /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v)?`<c r="${ref}"><v>${v}</v></c>`:v?`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`:''
  }).join('')+'</row>').join('')
  return zip([
    ['[Content_Types].xml',`${x}<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
    ['_rels/.rels',`${x}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',`${x}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`${x}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml',`${x}<worksheet xmlns="${main}"><sheetData>${rows}</sheetData></worksheet>`]
  ])
}
// 새 한글 문서는 이름을 보고 어울리는 공문서 서식을 고른다.
const styles=[[/회의/,'회의록'],[/계획/,'계획서'],[/보도\s?자료/,'보도자료'],[/공문|기안|협조/,'기안문']]
/** AI가 적은 글 하나를 파일로. originals는 이번에 건넨 첨부({name,path})로, 같은 이름으로 시작하는 한글 문서는 서식을 살려 고친다. */
export async function build(name,text,originals=[]){
  name=cleanName(name)
  const e=ext(name),note=[]
  text=String(text).replace(/^```[^\n]*\n([\s\S]*?)\n```\s*$/,'$1')
  if(e==='xlsx')return {name,data:workbook(text),note}
  if(e==='pptx')return {name,data:zip(deck(text)),note}
  if(e==='hwpx'||e==='hwp'){
    const source=originals.filter(o=>/^hwpx?$/.test(ext(o.name))&&name.startsWith(stem(o.name))).sort((a,b)=>b.name.length-a.name.length)[0]
    const made=await inTemp(async dir=>{
      writeFileSync(join(dir,'new.md'),text)
      if(source){
        const kind=ext(source.name)
        writeFileSync(join(dir,'old.'+kind),readFileSync(source.path))
        await kordoc(['patch','old.'+kind,'new.md','-o','done.'+kind],dir)
        if(existsSync(join(dir,'done.'+kind)))return {name:stem(name)+'.'+kind,data:readFileSync(join(dir,'done.'+kind))}
        note.push(name+': 원래 서식을 살려 고치지 못해 새 문서로 만들었어요.')
      }
      await kordoc(['generate','new.md','-o','done.hwpx','--preset',styles.find(([r])=>r.test(name))?.[1]||'보고서'],dir)
      return existsSync(join(dir,'done.hwpx'))?{name:stem(name)+'.hwpx',data:readFileSync(join(dir,'done.hwpx'))}:null
    })
    if(made)return {...made,note}
    return {name:stem(name)+'.md',data:Buffer.from(text),note:['한글 파일로 바꾸지 못해 글 파일로 저장했어요.']}
  }
  if(kindOf(name)!=='text')return {name:stem(name)+'.md',data:Buffer.from(text),note:[name+' 형식은 만들 수 없어 글 파일로 저장했어요.']}
  // 엑셀이 한글을 깨뜨리지 않게 표 파일에는 표시를 붙인다.
  return {name,data:Buffer.from((['csv','tsv'].includes(e)?'\ufeff':'')+text.replace(/^\ufeff/,'')),note}
}
// 표시를 조금 다르게 적는 AI가 있어 FILE: 이 빠지거나 한글로 적은 것도 알아듣는다.
const block=/^[ \t]*<<<[ \t]*(?:(?:FILE|파일)[ \t]*[:：][ \t]*)?([^\n<>]+?\.[A-Za-z0-9]{1,5})[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*(?:FILE|파일)?[ \t]*>>>[ \t]*$/gm
/** 답변에서 결과 파일 부분을 떼어 낸다. */
export function split(answer){
  const made=[]
  const text=answer.replace(block,(_,name,body)=>{if(made.length<limits.count)made.push({name,text:body});return ''}).replace(/\n{3,}/g,'\n\n').trim()
  return {text:text||(made.length?'파일을 만들었어요.':''),made}
}
export const howto=`사용자가 파일로 달라고 하거나 첨부한 파일을 고쳐 달라고 하면, 답의 맨 끝에 파일마다 아래 모양으로 적으세요. 앱이 실제 파일로 만듭니다. 그 밖에는 이 모양을 쓰지 마세요.
<<<FILE: 보고서.hwpx
(파일 내용 전체)
FILE>>>
첫 줄에는 FILE: 뒤에 실제 이름과 확장자를 적고, 마지막 줄은 FILE>>> 그대로 적으세요.
쓸 수 있는 형식: 글(.txt .md .html), 표(.csv), 엑셀(.xlsx, 내용은 쉼표로 나눈 표), 파워포인트(.pptx, 내용은 마크다운: '# 제목'은 표지, '## 제목'마다 한 장, 장마다 짧은 글머리 3~6개나 표 하나), 한글(.hwpx, 내용은 마크다운). 첨부한 한글 문서를 고칠 때는 받은 글 전체에서 바꿀 곳만 바꾸고, 이름은 '원래이름_수정.hwpx'로 적으면 원래 서식을 살립니다. 답변에는 무엇을 했는지 짧게 적으세요.`

// ── 보관 ───────────────────────────────────────────────────
export function fileStore({folder,sql,find}){
  const root=join(folder,'파일')
  mkdirSync(root,{recursive:true})
  sql.exec(`CREATE TABLE IF NOT EXISTS talk_files(id TEXT PRIMARY KEY, thread TEXT NOT NULL, message TEXT, sender TEXT NOT NULL, name TEXT NOT NULL,
    size INTEGER NOT NULL, state TEXT NOT NULL, why TEXT NOT NULL DEFAULT '', cleared INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, place INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS talk_files_message ON talk_files(message);`)
  // question: 비서가 답장보다 먼저 올린 파일이 어느 질문의 것인지
  if(!sql.prepare('PRAGMA table_info(talk_files)').all().some(c=>c.name==='question'))sql.exec('ALTER TABLE talk_files ADD COLUMN question TEXT')
  const row=id=>typeof id==='string'&&/^file_[a-f0-9]{32}$/.test(id)?sql.prepare('SELECT * FROM talk_files WHERE id=?').get(id):undefined
  const path=f=>join(root,f.id,f.name),note=f=>join(root,f.id+'.txt')
  const show=f=>({id:f.id,name:f.name,size:f.size,kind:kindOf(f.name),state:f.state,why:f.why})
  function erase(list){for(const f of list){wipe(join(root,f.id));try{unlinkSync(note(f))}catch{}sql.prepare('DELETE FROM talk_files WHERE id=?').run(f.id)}}
  // 보내지 않고 남은 파일과, 기록에 없는 폴더는 켤 때 지운다.
  erase(sql.prepare('SELECT * FROM talk_files WHERE message IS NULL').all())
  for(const d of readdirSync(root)){const id=d.replace(/\.txt$/,'');if(/^file_[a-f0-9]{32}$/.test(id)&&!row(id)){if(d===id)wipe(join(root,d));else try{unlinkSync(join(root,d))}catch{}}}
  async function keep({thread,message=null,sender,name,data,question=null}){
    name=sound(name,data)
    const body=await extract(name,data),{state,why}=judge(name,{...body,all:body.all+'\n'+stem(name)},find)
    const f={id:'file_'+randomBytes(16).toString('hex'),thread,message,sender,name,size:data.length,state,why}
    mkdirSync(join(root,f.id))
    writeFileSync(path(f),data)
    if(body.text!==null)writeFileSync(note(f),body.text.slice(0,limits.text))
    sql.prepare('INSERT INTO talk_files(id,thread,message,sender,name,size,state,why,cleared,created_at,question) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(f.id,thread,message,sender,name,f.size,state,why,state==='clean'?1:0,new Date().toISOString(),question)
    return show(f)
  }
  return {
    keep,show,path,row,
    drop(id){const f=row(id);if(f&&!f.message)erase([f])},
    /** 보내기 직전: 보낼 수 있는 파일인지 확인하고, 사람이 확인한 것은 표시한다. */
    ready(ids,thread,confirmed){
      check(Array.isArray(ids)&&ids.length<=limits.count&&new Set(ids).size===ids.length,'파일은 한 번에 '+limits.count+'개까지 보낼 수 있어요.')
      const list=ids.map(row)
      check(list.every(f=>f&&!f.message&&!f.question&&f.thread===thread),'첨부한 파일을 찾지 못했어요. 다시 첨부해 주세요.')
      check(list.reduce((n,f)=>n+f.size,0)<=limits.total,'한 번에 모두 합해 40MB까지 보낼 수 있어요.')
      for(const f of list)check(f.state!=='block',f.why+' ('+f.name+')')
      check(confirmed===true||list.every(f=>f.state==='clean'),'첨부한 파일의 개인정보를 먼저 확인해 주세요.')
      return list
    },
    attach(list,message){list.forEach((f,i)=>sql.prepare('UPDATE talk_files SET message=?,cleared=1,place=? WHERE id=?').run(message,i,f.id))},
    /** 비서가 이 질문에 먼저 올려 둔 파일. 답장하면 그 답장에 붙는다. */
    waiting:(sender,question)=>sql.prepare('SELECT * FROM talk_files WHERE sender=? AND question=? AND message IS NULL ORDER BY rowid').all(sender,question),
    settle(list,message){list.forEach((f,i)=>sql.prepare('UPDATE talk_files SET message=?,place=? WHERE id=?').run(message,i,f.id))},
    of:message=>sql.prepare('SELECT * FROM talk_files WHERE message=? ORDER BY place,rowid').all(message),
    text(f){try{return readFileSync(note(f),'utf8')}catch{return null}},
    data:f=>readFileSync(path(f)),
    exists:f=>{try{return statSync(path(f)).isFile()}catch{return false}},
    clear:thread=>erase(sql.prepare('SELECT * FROM talk_files WHERE thread=?').all(thread))
  }
}
/** AI 하나에 건넬 작업 폴더(그림 사본)와 글. 일이 끝나면 지운다. */
export function desk(folder,store,list){
  const dir=join(folder,'작업',randomBytes(8).toString('hex'))
  mkdirSync(dir,{recursive:true})
  const images=[];let left=limits.prompt
  const about=list.map(f=>{
    const kind=kindOf(f.name)
    if(kind==='image'){const name='image-'+(images.length+1)+'.'+ext(f.name);writeFileSync(join(dir,name),store.data(f));images.push(name);return `[그림 ${f.name}] 함께 보낸 ${name}`}
    const text=store.text(f)
    if(text===null)return `[파일 ${f.name}] 이 PC에서 글을 꺼내지 못한 파일입니다. 내용을 볼 수 없다고 알려 주세요.`
    const part=text.slice(0,left);left-=part.length
    return `[파일 ${f.name}]${part.length<text.length?' (너무 길어 앞부분만. 이 파일은 고친 전체본을 만들지 마세요)':''}\n${part}\n[파일 끝]`
  })
  return {dir,images,about:about.join('\n\n'),close:()=>wipe(dir)}
}
export const clearDesks=folder=>wipe(join(folder,'작업'))
