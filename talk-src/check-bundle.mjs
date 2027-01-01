// npm run check:bundle: ../app/talk이 지금 원본으로 만든 것과 같은지 본다 (빌드를 잊은 채 릴리스하지 않게).
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
const now=join(import.meta.dirname,'../app/talk'),made=join(mkdtempSync(join(tmpdir(),'talk-bundle-')),'app','talk')
execFileSync(process.execPath,[join(import.meta.dirname,'build.mjs'),made],{stdio:'ignore'})
const list=dir=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>relative(dir,join(f.parentPath,f.name)).replaceAll('\\','/'))
// 글 파일은 저장소에서 받을 때 줄바꿈이 바뀔 수 있어 그 차이는 보지 않는다
const text=b=>b.toString('utf8').replaceAll('\r\n','\n')
const same=(a,b)=>a.equals(b)||(!a.includes(0)&&!b.includes(0)&&text(a)===text(b))
const names=[...new Set([...list(now),...list(made)])].sort()
const read=(dir,name)=>{try{return readFileSync(join(dir,name))}catch{return null}}
const wrong=names.filter(name=>{const a=read(now,name),b=read(made,name);return !a||!b||!same(a,b)})
if(wrong.length){console.error('app/talk이 원본과 다릅니다. talk-src에서 npm run build를 하세요.\n'+wrong.join('\n'));process.exit(1)}
console.log('비서톡 묶음이 원본과 같습니다 ('+names.length+'개)')
