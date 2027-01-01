// 사용법: npm run build
// 비서실 앱에 들어가는 비서톡 묶음(../app/talk)을 만든다. 만들어진 파일은 직접 고치지 않는다.
// node build.mjs <폴더>로 다른 곳에 만들어 비교할 수 있다. 폴더 이름은 app/talk 로 끝나야 한다.
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rm, writeFile, readdir } from 'node:fs/promises'
import { join, resolve, basename, dirname } from 'node:path'
const target=resolve(process.argv[2]||join(import.meta.dirname,'../app/talk'))
if(basename(target)!=='talk'||basename(dirname(target))!=='app')throw Error('비서실의 app/talk 폴더를 지정하세요.')
process.chdir(import.meta.dirname)
const old=await readdir(target).catch(()=>[])
if(old.length&&!old.includes('GENERATED.txt'))throw Error('직접 만든 파일이 있어 덮어쓰지 않습니다.')
await rm(target,{recursive:true,force:true})
await mkdir(join(target,'dist'),{recursive:true})
const define={__OFFICE__:'true'}
const common={bundle:true,write:false,define,charset:'utf8',legalComments:'inline'}
const out=async(options,file)=>{const {outputFiles}=await build({...common,...options});await writeFile(join(target,file),outputFiles[0].text)}
await out({entryPoints:['office/host.mjs'],platform:'node',format:'esm',target:'node24',external:['electron'],
  banner:{js:"import {createRequire as __createRequire} from 'node:module';const require=__createRequire(import.meta.url);"}},'host.mjs')
await out({entryPoints:['ui/talk.js'],platform:'browser',target:['chrome138','safari16.4']},'dist/talk.js')
await out({entryPoints:['office/phone.js'],platform:'browser',target:['chrome138','safari16.4']},'dist/phone.js')
const html=(await readFile('ui/Index.html','utf8')).replaceAll('\r\n','\n')
const hashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'")
if(!hashes.length||!html.includes('길제비 시작'))throw Error('길제비 엔진을 먼저 넣어 주세요.')
const page=html.replace('GUIDE_HASH',hashes.join(' '))
const swap=(text,from,to)=>{if(text.split(from).length!==2)throw Error('바꿀 위치가 없습니다: '+from);return text.replace(from,()=>to)}
await writeFile(join(target,'dist/index.html'),page)
let mobile=swap(page,"base-uri 'none'","connect-src 'self'; base-uri 'none'")
mobile=swap(mobile,'<meta name="viewport" content="width=device-width,initial-scale=1">','<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content">')
mobile=swap(mobile,'  <script src="talk.js" defer></script>','  <script src="phone.js" defer></script>\n  <script src="talk.js" defer></script>')
mobile=swap(mobile,'<body class="pj">','<body class="pj">\n  <nav class="office-tabs" aria-label="화면"><a href="/">비서실</a><a href="/talk/dist/" aria-current="page">비서톡</a></nav>')
await writeFile(join(target,'dist/phone.html'),mobile)
await cp('ui/kit',join(target,'ui/kit'),{recursive:true,filter:f=>!/\.(html|svg)$|tools\.(css|js)$|phone-icon\.png$/.test(f)})
await writeFile(join(target,'ui/talk.css'),await readFile('ui/talk.css','utf8')+await readFile('office/office.css','utf8'))
await cp('engine/migrations',join(target,'migrations'),{recursive:true})
await cp('office/preload.cjs',join(target,'preload.cjs'))
const licenses=[['AgentPeerChat','engine/LICENSE'],['marked','node_modules/marked/LICENSE'],['lucide','node_modules/lucide/LICENSE'],['dompurify','node_modules/dompurify/LICENSE'],['ws','node_modules/ws/LICENSE'],['Pretendard','ui/kit/LICENSE.txt']]
await writeFile(join(target,'LICENSES.txt'),(await Promise.all(licenses.map(async([name,file])=>'== '+name+' ==\n\n'+await readFile(file,'utf8')))).join('\n\n'))
await writeFile(join(target,'GENERATED.txt'),'talk-src에서 npm run build로 만든 비서톡 묶음입니다. 여기서 직접 고치지 마세요.\n')
console.log('비서톡 묶음',target)
