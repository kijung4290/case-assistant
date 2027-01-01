import { spawn, execFileSync } from 'node:child_process'
import { join, isAbsolute } from 'node:path'
import { mkdirSync } from 'node:fs'

export const catalog = [
  ['park', '박주임 도우미', '비서톡 사용법을 알려드려요'],
  ['codex', 'Codex', '코드 작성과 검토'],
  ['claude', 'Claude Code', '설계와 문서 정리'],
  ['agy', 'Antigravity', '화면 구성과 디자인'],
  ['gemini', 'Gemini', '아이디어와 자료 정리']
]
const commands = {
  // 읽기 전용 샌드박스도 PC의 다른 파일은 읽을 수 있다. 첨부 파일에 숨은 지시를 따르지 못하게 명령 도구를 아예 끈다.
  codex: ['exec','--ephemeral','--skip-git-repo-check','--sandbox','read-only','-c','features.shell_tool=false','-c','features.unified_exec=false','--web-search','disabled','--no-subagents','--color','never','-'],
  // 내 Claude Code 설정(말투, 훅)이 비서톡 답변에 섞이지 않게 개인 설정은 읽지 않는다.
  claude: ['-p','--no-session-persistence','--setting-sources','project','--permission-mode','dontAsk','--tools','','--output-format','text'],
  agy: ['--mode','plan','--disable-slash-commands','--print-timeout','180s','--input-format','stream-json','--output-format','stream-json'],
  gemini: ['--approval-mode','plan','--output-format','json','-p','Respond to the preceding message.']
}
// 그림을 볼 때만 쓰는 옵션. 작업 폴더에 둔 사본만 볼 수 있다.
const looking = {
  codex: images=>[...commands.codex.slice(0,-1),...images.map(name=>'--image='+name),'-'],
  claude: ()=>['-p','--no-session-persistence','--restricted','--strict-mcp-config','--permission-mode','dontAsk','--tools','Read','--output-format','text']
}
export const seesImages=key=>Object.hasOwn(looking,key)
function system(name) { return join(process.env.SystemRoot || 'C:\\Windows','System32',name) }
export function discover(cwd) {
  mkdirSync(cwd,{recursive:true})
  const found = {}
  for(const name of Object.keys(commands)) {
    try {
      const files = execFileSync(system('where.exe'),['$PATH:'+name+'.exe','$PATH:'+name+'.cmd'],{cwd,windowsHide:true,encoding:'utf8',timeout:4000,stdio:['ignore','pipe','ignore']}).trim().split(/\r?\n/)
      const match = files.find(f=>isAbsolute(f) && !/[%"!\r\n]/.test(f) && f.toLowerCase().endsWith('\\'+name+f.slice(-4)) && /\.(cmd|exe)$/i.test(f))
      if (match) found[name] = match
    } catch {}
  }
  return found
}

const office=typeof __OFFICE__==='boolean'&&__OFFICE__
const help = {
  phone: office?'비서실의 ‘설정 → 휴대폰 연결’에서 연결한 휴대폰이면 따로 등록하지 않아도 돼요. 휴대폰에서 비서실을 열고 위쪽의 ‘비서톡’을 누르세요. PC와 비서실이 켜져 있어야 해요.':'PC의 ‘설정 → 휴대폰에서 쓰기’에서 연결을 켜세요. 휴대폰에 Tailscale 앱을 설치하고 PC와 같은 계정으로 로그인한 뒤, 카메라로 QR 코드를 찍으면 연결돼요. 사파리에서 ‘공유 → 홈 화면에 추가’를 누르면 앱처럼 열 수 있어요. PC와 비서톡이 켜져 있어야 하고, 창을 닫아도 계속 실행돼요.',
  start: '왼쪽에서 Codex, Claude Code, Antigravity, Gemini 중 하나를 고르세요. 질문을 입력하고 보내기를 누르면 해당 서비스의 로그인 계정을 사용해요. 로그인 오류가 나면 터미널에서 그 도구를 먼저 실행해 주세요.',
  group: '‘새 대화’에서 두 명 이상 고르고 그룹 이름을 정하세요. ‘모두에게’로 보내면 PC의 명령줄 AI는 차례로 답하고, 외부 비서는 수신함을 확인할 때 답해요. 한 명만 부를 때는 받는 대상을 고르거나 ‘@피클 오늘 할 일을 정리해 줘’처럼 입력하세요. 대화 기록에는 모두 남아요.',
  rooms: '대화방을 열고 오른쪽 위 ‘대화방 정보’를 누르세요. 이름을 바꿔 저장하거나 ‘대화방 지우기’로 완전히 지울 수 있어요. PC에서는 목록에서 오른쪽 클릭해도 돼요. 지운 대화는 되돌릴 수 없고, 비서 앱에 이미 전달된 내용은 그 앱에 남아 있을 수 있어요.',
  call: '비서 앱은 스스로 보러 와야 답해요. 대화방 아래에 ‘아직 확인하지 않았어요’가 보이면 ‘부르기’를 누르고 문구를 비서 앱에 보내세요. ‘대화 모드’ 문구를 보내면 10분 동안 새 글이 올 때마다 바로 답해요. 여러 비서와 이야기할 때는 비서마다 보내 주세요.',
  team: '‘에이전트 → 팀 만들기’에서 연결된 AI를 두 명 이상 고르고 역할을 정하세요. ‘팀원끼리 앞선 답 함께 보기’를 켜면 서로의 답을 보고 이어서 의견을 내요. 답이 모이면 ‘팀 의견 정리하기’를 누르세요. 역할은 대화방 정보에서 바꿀 수 있어요.',
  assistants: '먼저 연결 문구를 보내 보고, 비서가 403 오류가 난다고 하거나 숫자를 알려 주지 못하면 ‘커넥터로 바꾸기’를 눌러 커넥터 주소(MCP)로 연결하세요. 클로드 듀엣과 닷츠는 ‘커넥터 주소로 연결’을 고르고, 복사한 주소를 그 앱의 사용자 지정 커넥터 설정에 붙여 넣으세요. ‘에이전트 → 비서 앱 연결’에서 피클, 뮤즈 또는 기타를 골라 연결을 켜세요. 연결 문구를 복사해 해당 비서 앱의 개인 채팅으로 보내세요. 받은 숫자 6자리를 PC에 입력하고 승인하세요. 비서가 HTTP 요청을 보낼 수 있어야 해요. 자동 확인을 지원하지 않으면 비서에게 “비서톡 수신함을 확인해 줘”라고 요청하세요. 처음에는 PC에서 Tailscale에 로그인하고 연결을 켜세요. 연결 주소가 인터넷에 공개돼요. 켜 둔 연결은 앱을 다시 열어도 저절로 이어져요.',
  data: (office?'전화번호, 주민등록번호, 주소처럼 보이는 내용이 있으면 외부 AI로 보내지 않아요. 이름은 걸러내지 못하니 직접 확인해 주세요. ':'')+'대화 기록은 이 Windows 계정의 앱 데이터 폴더에 저장돼요. 설정에서 저장 폴더를 열 수 있어요. 저와의 대화는 PC 안에서 처리해요. PC 명령줄 AI에는 질문과 최근 대화가, 비서 앱에는 새 질문과 그 대화방의 최근 대화가 전달되니 개인정보는 입력하지 마세요.',
  file: '대화방의 입력칸 왼쪽 클립을 누르거나 파일을 끌어다 놓으세요. 한글·PDF·워드·엑셀·파워포인트·글·그림을 한 번에 5개, 하나에 20MB까지 보낼 수 있어요. “합계를 더해서 엑셀로 만들어 줘”, “이 공문의 날짜만 바꿔 줘”, “이 내용을 PPT로 만들어 줘”처럼 적으면 답장에 결과 파일이 붙어요. 한글 문서는 원래 서식을 살려 고쳐요. 주민등록번호·휴대전화·계좌번호가 보이는 파일은 보내지 않고, 그림처럼 검사할 수 없는 파일은 보내기 전에 물어봐요. 이용자 이름이나 상담 내용이 든 파일은 보내지 마세요.',
  apps: '피클이나 뮤즈가 자기 앱에서 하는 일은 비서톡에서도 시킬 수 있어요. 연결해 둔 일정·메일·드라이브·깃허브도 쓸 수 있고, 발표자료나 문서를 만들어 달라고 하면 답장에 파일이 붙어요. 그 비서와의 대화방에서 “내일 일정 알려줘”, “깃허브에 열린 이슈 정리해 줘”, “이 내용을 PPT로 만들어 줘”처럼 부탁하세요. 메일 보내기·공유·깃허브에 올리기·삭제처럼 되돌리기 어려운 일은 비서가 먼저 내용을 보여 주고 물어요. “진행해”라고 답하면 이어서 해요. 앱 연결은 그 비서 앱의 설정에서 해 두어야 하고, 비서 앱이 자기 화면에서 따로 허락을 받는 일은 그 앱에서 눌러 주어야 해요.',
  api: '설정에서 ‘로컬 API 연결’을 열고 이름을 등록해 주세요. 발급된 키는 신뢰하는 프로그램의 환경 변수로만 전달하세요. 같은 PC에서 받은 편지함과 대화방을 이용할 수 있어요.',
  intro: '저는 비서톡의 오프라인 사용 안내를 맡고 있어요. 1:1 대화, 그룹 만들기, 기록 저장, API 연결 중 궁금한 내용을 물어보세요. 일반 질문은 왼쪽의 AI를 골라 보내 주세요.'
}
export function answerGuide(question) {
  if (/휴대폰|핸드폰|스마트폰|아이폰|아이패드|모바일|폰에서|tailscale/i.test(question)) return help.phone
  if (/지우|삭제|방 이름|이름.{0,4}바꾸/.test(question)) return help.rooms
  if (/답이 없|답이 안|답장|응답|대화 모드|부르/.test(question)) return help.call
  if (/팀|역할/.test(question)) return help.team
  if (/첨부|파일|업로드|엑셀|한글 문서|pdf|ppt|피피티|파워포인트|발표자료|사진|그림/i.test(question)) return help.file
  if (/일정|캘린더|메일|드라이브|깃허브|깃헙|github|노션|연결된 앱|커넥터로/i.test(question)) return help.apps
  if (/피클|뮤즈|듀엣|닷츠|커넥터|비서|pickle|muse|duet|dots|mcp|초대/i.test(question)) return help.assistants
  if (/저장|보관|개인|기록|보안|위치/.test(question)) return help.data
  if (/그룹|여러|함께|단체|협업|단톡/.test(question)) return help.group
  if (/api|키 발급|외부|편지함/i.test(question)) return help.api
  if (/1:1|사용|어떻게|시작|로그인|연결|대화|인공지능|에이전트/.test(question)) return help.start
  return help.intro
}
function failure(stderr) {
  if (/authenticat|sign.in|log.in|login|unauthorized|401|credential|로그인/i.test(stderr)) return '터미널에서 해당 도구에 로그인한 후 다시 보내 주세요.'
  if (/quota|rate.limit|429|usage limit|credit/i.test(stderr)) return '계정의 사용 한도를 확인해 주세요.'
  if (/unknown option|unexpected argument/i.test(stderr)) return '이 도구의 버전이 오래됐어요. 최신 버전으로 업데이트한 뒤 다시 보내 주세요.'
  if (/network|internet|ENOTFOUND|ECONN|proxy|fetch failed/i.test(stderr)) return '인터넷 연결이나 프록시 설정을 확인해 주세요.'
  return '도구를 실행하지 못했어요. 터미널에서 로그인과 버전을 확인한 뒤 다시 보내 주세요.'
}

export function runAgent(executable,key,cwd,prompt,signal,{images=[],minutes=3}={}) {
  return new Promise((resolve,reject)=>{
    const args = images.length?looking[key]?.(images):commands[key]
    if (!args || !executable) return reject(Error('이 PC에 해당 도구를 설치한 뒤 앱을 다시 열어 주세요.'))
    const batch = /\.cmd$/i.test(executable)
    // 명령행에는 앱이 정한 고정 옵션만 넣고 대화는 표준 입력으로 보낸다.
    const cmd = '"'+executable+'" '+args.map(s=>/^[\w.=-]+$/.test(s)?s:'"'+s+'"').join(' ')
    const child = spawn(batch?system('cmd.exe'):executable,batch?['/d','/v:off','/s','/c','"'+cmd+'"']:args,
      {cwd,windowsHide:true,windowsVerbatimArguments:batch,stdio:'pipe'})
    let out='',err='',reason=''
    function stop(message) {
      if (reason) return
      reason=message
      if(child.pid && child.exitCode===null) {
        try { execFileSync(system('taskkill.exe'),['/pid',String(child.pid),'/t','/f'],{windowsHide:true,timeout:4000,stdio:'ignore'}) }
        catch {child.kill()}
      }
    }
    const cancel=()=>stop('답변을 중단했어요.')
    signal.addEventListener('abort',cancel,{once:true})
    const timer=setTimeout(()=>stop(minutes+'분 동안 응답이 없어 중단했어요. 로그인 상태를 확인해 주세요.'),minutes*60000+5000)
    child.stdout.setEncoding('utf8').on('data',s=>{out+=s;if(out.length>2e6)stop('답변이 너무 길어요. 질문을 나눠 보내 주세요.')})
    child.stderr.setEncoding('utf8').on('data',s=>{err=(err+s).slice(-4096)})
    child.once('error',()=>{reason='도구를 시작할 수 없어요. 설치 경로를 확인해 주세요.'})
    child.once('close',code=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      if(reason) return reject(Error(reason))
      if(code!==0) return reject(Error(failure(err+out)))
      if(key==='agy') {
        try {
          const result=out.trim().split(/\r?\n/).map(s=>JSON.parse(s)).findLast(m=>m.event==='result')?.result
          if(result?.status!=='SUCCESS')return reject(Error(failure(err+out)))
          out=result.response||''
        } catch {return reject(Error(failure(err)))}
      }
      if(key==='gemini') {
        try {out=JSON.parse(out.trim()).response || ''} catch {return reject(Error(failure(err+out)))}
      }
      out=out.replace(/\x1B\[[0-9;]*[mK]/g,'').trim()
      if(!out) return reject(Error(failure(err)))
      resolve(out)
    })
    child.stdin.on('error',()=>{})
    const input=key==='agy'?JSON.stringify({event:'user',message:{content:prompt}}):prompt
    child.stdin.end(input+'\n','utf8')
  })
}
