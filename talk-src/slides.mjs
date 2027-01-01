// 마크다운 → 파워포인트. 흰 바탕에 제목·핵심 글·표만 담는 단순한 발표자료를 만든다.
// '# 제목'은 표지, '## 제목'이나 '---'마다 새 장. 글이 많으면 글자를 줄이고, 그래도 넘치면 다음 장으로 잇는다.
const W=12192000,H=6858000,M=685800 // 16:9, 좌우 여백
const ink='191F28',soft='4E5968',accent='2A6FDB',pale='E8F0FD',line='D9DEE6',font='맑은 고딕'
const xml=s=>String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const ns='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const bare=s=>s.replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g,'$1').replace(/`([^`\n]+)`/g,'$1').trim()

/** 마크다운을 장 단위로 나눈다. { cover, title, items:[{text,level}|{table:[[…]]}] } */
export function outline(markdown){
  const slides=[];let now=null
  const open=(title,cover=false)=>{now={title:bare(title),cover,items:[]};slides.push(now)}
  const rows=String(markdown).replace(/\r\n?/g,'\n').split('\n')
  for(let i=0;i<rows.length;i++){
    const s=rows[i]
    if(!s.trim()||/^\s*```/.test(s))continue
    if(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(s)){now=null;continue}
    const h=/^\s*(#{1,6})\s+(.+?)\s*#*$/.exec(s)
    if(h){
      if(h[1].length===1)open(h[2],!slides.length)
      else if(h[1].length===2||!now)open(h[2])
      else if(!now.title)now.title=bare(h[2])
      else now.items.push({text:'**'+bare(h[2]).replaceAll('**','')+'**',level:-1})
      continue
    }
    if(!now)open('')
    if(/^\s*\|.*\|\s*$/.test(s)){
      const table=[]
      for(;i<rows.length&&/^\s*\|.*\|\s*$/.test(rows[i]);i++){
        const cells=rows[i].trim().slice(1,-1).split('|').map(bare)
        if(!cells.every(c=>/^:?-{2,}:?$/.test(c)))table.push(cells)
      }
      i--
      if(table.length)now.items.push({table})
      continue
    }
    const m=/^(\s*)(?:[-*•]|(\d{1,2})[.)])\s+(.*)$/.exec(s) // '2027. 1.' 같은 날짜는 번호 목록이 아니다
    now.items.push(m?{text:bare(m[3]),no:m[2]&&+m[2],level:Math.min(2,Math.floor(m[1].replaceAll('\t','  ').length/2))}:{text:bare(s.replace(/^\s*>\s?/,'')),level:-1})
  }
  return slides.length?slides:[{title:'빈 발표자료',cover:true,items:[]}]
}
// 한글 한 글자를 1, 영문·숫자를 0.55로 세어 줄 수를 어림한다.
const width=s=>[...s].reduce((n,c)=>n+(/[\u1100-\uffff]/.test(c)?1:.55),0)
const room=(list,size)=>list.reduce((n,t)=>n+Math.max(1,Math.ceil(width(t.text)*size*12700/(W-2*M-(t.level+1)*330000)))*size*1.35+size*.45,0)
/** 한 장에 들어갈 만큼 나눈다. 표는 따로 한 장을 쓴다. */
function paginate(slides){
  const out=[]
  for(const s of slides){
    if(s.cover){out.push(s);continue}
    const pages=[];let text=[]
    const flush=()=>{if(text.length)pages.push({text});text=[]}
    for(const item of s.items){
      if(item.table){
        flush()
        const [top,...rest]=item.table
        for(let i=0;i===0||i<rest.length;i+=11)pages.push({table:[top,...rest.slice(i,i+11)]})
      }else{
        if(text.length&&room([...text,item],16)>385)flush()
        text.push(item)
      }
    }
    flush()
    if(!pages.length)pages.push({text:[]})
    pages.forEach((p,i)=>out.push({...p,title:s.title+(i?' (이어서)':'')}))
  }
  return out.slice(0,120)
}
function runs(text,size,color,bold=false){
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(part=>{
    const strong=/^\*\*[^*]+\*\*$/.test(part)
    return `<a:r><a:rPr lang="ko-KR" altLang="en-US" sz="${size*100}"${bold||strong?' b="1"':''} dirty="0"><a:solidFill><a:srgbClr val="${strong&&!bold?ink:color}"/></a:solidFill><a:latin typeface="${font}"/><a:ea typeface="${font}"/></a:rPr><a:t>${xml(strong?part.slice(2,-2):part.replaceAll('**',''))}</a:t></a:r>`
  }).join('')||`<a:endParaRPr lang="ko-KR" sz="${size*100}"/>`
}
const box=(id,name,[x,y,w,h],body,{anchor='t',fill='',holder=''}={})=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr${holder?'':' txBox="1"'}/><p:nvPr>${holder}</p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill?`<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>`:'<a:noFill/>'}</p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${body||'<a:p><a:endParaRPr lang="ko-KR"/></a:p>'}</p:txBody></p:sp>`
const para=(text,size,color,{bold=false,level=-1,after=0,align='',no=0}={})=>{
  const indent=level<0?'':` marL="${(level+1)*300000+(no?60000:0)}" indent="-${no?320000:260000}"`
  const bullet=level<0?'<a:buNone/>':`<a:buClr><a:srgbClr val="${accent}"/></a:buClr>${no?`<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod" startAt="${no}"/>`:`<a:buFont typeface="Arial"/><a:buChar char="${['•','–','·'][level]}"/>`}`
  return `<a:p><a:pPr${indent}${align?` algn="${align}"`:''}><a:lnSpc><a:spcPct val="115000"/></a:lnSpc><a:spcAft><a:spcPts val="${after*100}"/></a:spcAft>${bullet}</a:pPr>${runs(text,size,color,bold)}</a:p>`
}
function grid(rows){
  const columns=Math.min(10,Math.max(...rows.map(r=>r.length))),all=W-2*M
  const wide=Array.from({length:columns},(_,c)=>Math.min(34,Math.max(5,...rows.map(r=>width(r[c]||'')))))
  const sum=wide.reduce((a,b)=>a+b,0),cols=wide.map(w=>Math.floor(all*w/sum)),size=rows.length>8||columns>5?13:rows.length>5?16:19,high=rows.length>8?385000:rows.length>5?560000:720000
  const edge=['L','R','T'].map(s=>`<a:ln${s} w="0"><a:noFill/></a:ln${s}>`).join('')+`<a:lnB w="9525"><a:solidFill><a:srgbClr val="${line}"/></a:solidFill></a:lnB>`
  const cells=(r,top)=>cols.map((_,c)=>`<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(r[c]||'',size,top?accent:ink,{bold:top})}</a:txBody><a:tcPr marL="110000" marR="110000" marT="65000" marB="65000" anchor="ctr">${edge}${top?`<a:solidFill><a:srgbClr val="${pale}"/></a:solidFill>`:'<a:noFill/>'}</a:tcPr></a:tc>`).join('')
  return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="표"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${M}" y="1560000"/><a:ext cx="${all}" cy="${rows.length*high}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${cols.map(w=>`<a:gridCol w="${w}"/>`).join('')}</a:tblGrid>${rows.map((r,i)=>`<a:tr h="${high}">${cells(r,!i)}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
}
const bar=(id,x,y,w,h)=>`<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="강조선"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${accent}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="ko-KR"/></a:p></p:txBody></p:sp>`
const tree=shapes=>`<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld>`
// 짧은 항목 2~5개는 화면을 채우는 카드로. '핵심어: 설명'이면 핵심어를 크게 세운다.
const short=list=>list.length>=2&&list.length<=5&&list.every(t=>t.level===0&&width(t.text)<=58)
function cards(list){
  const gap=150000,top=1560000,high=Math.min(1050000,Math.floor((4650000-gap*(list.length-1))/list.length))
  return list.map((t,i)=>{
    const [,key,rest]=/^\**([^:：*]{1,12})\**\s*[:：]\**\s*(.+)$/.exec(t.text)||[],y=top+i*(high+gap),id=10+i*4,left=key?2750000:t.no?900000:330000
    return box(id,'카드',[M,y,W-2*M,high],'',{fill:'F4F7FC'})+bar(id+1,M,y,64000,high)+
      (key||t.no?box(id+2,'핵심어',[M+330000,y,left-400000,high],para(key||String(t.no),22,accent,{bold:true}),{anchor:'ctr'}):'')+
      box(id+3,'설명',[M+left,y,W-2*M-left-250000,high],para(rest||t.text,width(rest||t.text)>34?18:21,ink),{anchor:'ctr'})
  }).join('')
}
function slide(s,no){
  let shapes
  if(s.cover){
    const size=width(s.title)>40?32:width(s.title)>24?38:44
    shapes=bar(5,M,2330000,640000,64000)+box(2,'제목',[M,2560000,W-2*M,1500000],para(s.title,size,ink,{bold:true}),{holder:'<p:ph type="title"/>'})+
      box(3,'부제목',[M,4200000,W-2*M,1500000],s.items.filter(t=>t.text).slice(0,5).map(t=>para(t.text,20,soft,{after:4})).join(''))
  }else{
    const size=s.text?[22,20,18,16].find(n=>room(s.text,n)<=385)||16:0
    shapes=box(2,'제목',[M,500000,W-2*M,640000],para(s.title||' ',width(s.title)>34?24:28,ink,{bold:true}),{anchor:'ctr',holder:'<p:ph type="title"/>'})+bar(5,M,1220000,460000,46000)+
      (s.table?grid(s.table):short(s.text)?cards(s.text):box(3,'내용',[M,1560000,W-2*M,4700000],s.text.map(t=>para(t.text,t.level>0?size-2:size,t.level>0?soft:ink,{level:t.level,after:size*.45,no:t.no})).join('')))+
      box(6,'쪽',[W-M-900000,6390000,900000,250000],para(String(no),11,'8B95A1',{align:'r'}))
  }
  return `${head}<p:sld ${ns}>${tree(shapes)}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`
}
/** [[파일 이름, 내용], …]. files.mjs의 zip으로 묶으면 .pptx가 된다. */
export function deck(markdown){
  const slides=paginate(outline(markdown)),types='application/vnd.openxmlformats-officedocument.presentationml.'
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',pack='http://schemas.openxmlformats.org/package/2006/'
  const rels=list=>`${head}<Relationships xmlns="${pack}relationships">${list.map(([id,type,target])=>`<Relationship Id="${id}" Type="${rel+type}" Target="${target}"/>`).join('')}</Relationships>`
  const colors=[['dk1',ink],['lt1','FFFFFF'],['dk2',soft],['lt2','F2F4F8'],['accent1',accent],['accent2','22B573'],['accent3','F5B82E'],['accent4','EE5864'],['accent5','7B61FF'],['accent6','00A3BF'],['hlink',accent],['folHlink','7B61FF']]
  const fill='<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>',stroke='<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>',plain='<a:effectStyle><a:effectLst/></a:effectStyle>'
  const fonts=`<a:latin typeface="${font}"/><a:ea typeface="${font}"/><a:cs typeface=""/>`
  return [
    ['[Content_Types].xml',`${head}<Types xmlns="${pack}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${types}presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${types}slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${types}slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slides.map((_,i)=>`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="${types}slide+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',rels([['rId1','officeDocument','ppt/presentation.xml']])],
    ['ppt/presentation.xml',`${head}<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_,i)=>`<p:sldId id="${256+i}" r:id="rId${i+3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="${W}"/></p:presentation>`],
    ['ppt/_rels/presentation.xml.rels',rels([['rId1','slideMaster','slideMasters/slideMaster1.xml'],['rId2','theme','theme/theme1.xml'],...slides.map((_,i)=>['rId'+(i+3),'slide','slides/slide'+(i+1)+'.xml'])])],
    ['ppt/theme/theme1.xml',`${head}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="비서톡"><a:themeElements><a:clrScheme name="비서톡">${colors.map(([k,v])=>`<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="비서톡"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme><a:fmtScheme name="비서톡"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${stroke.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${plain.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`],
    ['ppt/slideMasters/slideMaster1.xml',`${head}<p:sldMaster ${ns}>${tree(box(2,'제목',[M,500000,W-2*M,640000],'',{holder:'<p:ph type="title"/>'}))}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:defRPr sz="2800" b="1"/></a:lvl1pPr></p:titleStyle><p:bodyStyle><a:lvl1pPr algn="l"><a:defRPr sz="2000"/></a:lvl1pPr></p:bodyStyle><p:otherStyle><a:lvl1pPr algn="l"><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`],
    ['ppt/slideMasters/_rels/slideMaster1.xml.rels',rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml'],['rId2','theme','../theme/theme1.xml']])],
    ['ppt/slideLayouts/slideLayout1.xml',`${head}<p:sldLayout ${ns} type="titleOnly" preserve="1">${tree(box(2,'제목',[M,500000,W-2*M,640000],'',{holder:'<p:ph type="title"/>'})).replace('<p:cSld>','<p:cSld name="제목과 내용">')}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`],
    ['ppt/slideLayouts/_rels/slideLayout1.xml.rels',rels([['rId1','slideMaster','../slideMasters/slideMaster1.xml']])],
    ...slides.flatMap((s,i)=>[[`ppt/slides/slide${i+1}.xml`,slide(s,i+1)],[`ppt/slides/_rels/slide${i+1}.xml.rels`,rels([['rId1','slideLayout','../slideLayouts/slideLayout1.xml']])]])
  ]
}
