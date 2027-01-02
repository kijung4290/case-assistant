export async function mountGuides(phone=false,office=false){
  const all=[
    {title:'도우미에게 사용법 묻기',keywords:['보내기','질문'],steps:[
      {target:'@agents',text:'에이전트 탭을 누르세요.'},
      {target:'@offline',text:'박주임 도우미를 누르세요. 이 대화는 PC 안에서만 처리돼요.'},
      {target:'@message',event:'input',text:'메시지를 입력하세요. 예를 들어 ‘그룹은 어떻게 만드나요?’라고 적어 보세요.'},
      {target:'@send',text:'보내기 버튼을 누르면 질문과 답변이 실제로 저장돼요.',until:'@sent'}
    ]},
    {title:'파일 보내고 일 맡기기',keywords:['파일','첨부','엑셀','한글','문서','사진','업로드'],steps:[
      {target:'@agents',text:'에이전트 탭을 누르세요.'},
      {target:'@agent',text:'파일을 맡길 AI를 누르세요. 그 AI와의 대화방이 열려요.'},
      {target:'@message',event:'input',text:'할 일을 적으세요. 예를 들어 ‘합계를 더해서 엑셀로 만들어 줘’라고 적어 보세요.'},
      {target:'@attach',text:'클립을 누르면 파일 고르는 창이 열려요. 끌어다 놓거나 붙여 넣어도 돼요. 고른 뒤 보내면 답장에 결과 파일이 붙어요. 지금은 창에서 취소를 눌러도 괜찮아요.'}
    ]},
    {title:'피클·뮤즈에 일정·메일 일 시키기',keywords:['일정','메일','캘린더','피클','뮤즈'],steps:[
      {target:'@agents',text:'연결하기 전에도 방법을 알아볼 수 있어요. 에이전트 탭을 누르세요.'},
      {target:'@offline',text:'박주임 도우미를 누르세요. 외부로 보내지 않고 연습해요.'},
      {target:'@message',event:'input',text:'‘비서에게 일정 맡기는 방법’이라고 적어 보세요.'},
      {target:'@send',text:'보내기를 누르면 앱 기능을 골라 일정을 확인하는 방법을 알려 줘요.',until:'@sent'}
    ]},
    {title:'연결된 비서의 앱 기능 고르기',keywords:['커넥터','일정','메일','캘린더','드라이브','피클','뮤즈','깃허브'],steps:[
      {target:'@agents',text:'에이전트 탭을 누르세요.'},
      {target:'#connected-assistant',text:'연결된 비서를 누르세요. 아직 연결하지 않았다면 먼저 ‘비서 앱 연결’을 이용하세요.'},
      {target:'@abilities',text:'입력칸 위의 앱 기능을 누르세요.'},
      {target:'@direct-tools',text:'목록 확인으로 비서가 쓸 수 있는 도구를 물어볼 수 있어요. 예약 실행에서 제한되는 도구는 개인 대화를 눌러 보세요.'},
      {target:'@close',text:'개인 대화에서는 보낸 뒤 문구를 복사해 비서 앱에 붙여 넣어야 답이 와요. 자동으로 확인할 때는 기본 수신함을 쓰세요. 지금은 닫기를 눌러 마쳐요.'}
    ]},
    {title:'대화 내용 검색하기',keywords:['검색','찾기'],steps:[
      {target:'@chats',text:'대화 탭을 누르세요.'},
      {target:'@room',text:'검색할 대화방을 고르세요.'},
      {target:'@find',text:'대화방 위의 돋보기를 누르세요.'},
      {target:'@keyword',event:'input',text:'찾을 단어를 입력하면 해당 메시지가 보여요.'},
      {target:'@close-find',text:'검색을 닫고 전체 대화로 돌아오세요.'}
    ]},
    {title:'1:1 대화 열기',keywords:['개인','시작','에이전트'],steps:[
      {target:'@new',text:'새 대화를 누르세요.'},
      {target:'@choose',text:'대화할 에이전트 한 명을 고르세요.'},
      {target:'@create',text:'대화 열기를 누르면 실제 대화방이 열려요. 전송은 메시지를 보낼 때 시작돼요.',until:'@created'}
    ]},
    {title:'그룹 대화 만들기',keywords:['그룹','단체','여러 명'],steps:[
      {target:'@new',text:'새 대화를 누르세요.'},
      {target:'@choose',text:'첫 번째로 답할 에이전트를 고르세요.'},
      {target:'@second',text:'두 번째로 답할 에이전트를 고르세요.'},
      {target:'@title',event:'input',text:'그룹 이름을 입력하세요. 예를 들어 ‘아이디어 회의’로 지어 보세요.'},
      {target:'@create',text:'누르면 실제 그룹이 만들어져요. 한 명을 지정할 때는 @이름 뒤에 질문을 쓰세요.',until:'@created'}
    ]},
    {title:'대화방 이름 바꾸기와 지우기',keywords:['이름','삭제','지우기','정리'],steps:[
      {target:'@chats',text:'대화 탭을 누르세요.'},
      {target:'@room',text:'바꿀 대화방을 고르세요. PC에서는 목록에서 오른쪽 클릭해도 돼요.'},
      {target:'@info',text:'오른쪽 위 대화방 정보를 누르세요.'},
      {target:'@close',text:'여기서 이름을 바꾸고 저장하거나, ‘대화방 지우기’로 완전히 지울 수 있어요. 지우면 되돌릴 수 없어요. 지금은 닫기를 눌러 안내를 마치세요.'}
    ]},
    {title:'비서가 답하지 않을 때',keywords:['답장','응답','부르기','대화 모드'],steps:[
      {target:'@agents',text:'에이전트 탭을 누르세요.'},
      {target:'@offline',text:'박주임 도우미를 누르세요.'},
      {target:'@message',event:'input',text:'‘비서 답장이 없어요’라고 적어 보세요. 비서 앱은 불러야 보러 와서 답해요.'},
      {target:'@send',text:'보내기를 누르면 부르는 방법을 알려 드려요. 비서가 있는 대화방에서는 입력칸 위의 ‘부르기’를 누르면 돼요.',until:'@sent'}
    ]},
    {title:'AI 팀 만들기',keywords:['팀','역할','협업','듀엣','닷츠'],steps:[
      {target:'@agents',text:'에이전트 탭으로 이동하세요.'},
      {target:'@team',text:'팀 만들기를 누르세요.'},
      {target:'@team-name',event:'input',text:'팀 이름을 입력하세요. 예를 들어 ‘기획팀’이라고 적어 보세요.'},
      {target:'@team-pick',text:'첫 번째 팀원을 고르세요. 고르면 역할을 정할 수 있어요.'},
      {target:'@team-pick',text:'두 번째 팀원을 고르세요.'},
      {target:'@team-create',text:'누르면 실제 팀 대화방이 만들어져요. 질문은 메시지를 보낼 때 전달돼요.',until:'@created'}
    ]},
    {title:'설치된 에이전트 확인하기',keywords:['설치','확인','연결'],steps:[
      {target:'@agents',text:'에이전트 탭을 열어 주세요.'},
      {target:'@rescan',text:'다시 찾기를 눌러 이 PC의 설치 상태를 확인하세요. 로그인 상태는 첫 답변에서 확인할 수 있어요.'},
      {target:'@chats',text:'대화 탭으로 돌아가세요.'}
    ]},
    {title:'비서 앱 연결 준비하기',keywords:['피클','뮤즈','비서','초대'],steps:[
      {target:'@agents',text:'에이전트 탭으로 이동하세요.'},
      {target:'@assist-list',text:'비서 앱 연결을 누르세요. 피클이나 뮤즈 외에 HTTP 요청이 가능한 다른 비서도 연결할 수 있어요.'},
      {target:'@pick-muse',text:'예시로 뮤즈를 골라 보세요. 이 단계에서는 아직 외부에 연결하지 않아요.'},
      {target:'@close',text:'실제로 연결할 때는 PC에서 Tailscale에 로그인하고 ‘Tailscale 연결 켜기’를 누르세요. 비서톡 연결 주소가 인터넷에 공개돼요. 연결 문구는 해당 비서의 개인 대화에만 보내세요. 받은 숫자 6자리로 승인하면 돼요. 문구로 안 되면 ‘커넥터 주소로 연결’(MCP)을 고르세요. 지금은 닫기를 눌러요.'}
    ]},
    {title:'휴대폰에서 쓰기 준비하기',pc:true,own:true,keywords:['휴대폰','핸드폰','아이폰','모바일','QR'],steps:[
      {target:'@settings',text:'톱니바퀴를 눌러 설정을 여세요.'},
      {target:'@phone-link',text:'휴대폰에서 쓰기를 누르세요.',until:'@phone-panel'},
      {target:'@close',text:'휴대폰에 Tailscale을 설치하고 PC와 같은 계정으로 로그인한 뒤, 연결 켜기를 누르고 QR 코드를 찍으면 돼요. 지금은 닫기를 눌러 안내를 마치세요.'}
    ]},
    {title:'앱 업데이트 확인하기',pc:true,own:true,keywords:['업데이트','새 버전','다운로드'],steps:[
      {target:'@settings',text:'톱니바퀴를 눌러 설정을 여세요.'},
      {target:'@app-updates',text:'앱 업데이트를 누르면 현재 버전과 새 버전을 확인할 수 있어요.',until:'@version-info'},
      {target:'@close',text:'새 버전이 있으면 다운로드한 뒤 설치하고 다시 시작할 수 있어요. 지금은 오른쪽 위 닫기를 눌러 안내를 마치세요.'}
    ]},
    {title:'내 표시 이름 바꾸기',keywords:['설정','이름'],steps:[
      {target:'@settings',text:'톱니바퀴를 눌러 설정을 여세요.'},
      {target:'@name',event:'input',text:'대화에 쓸 별명을 입력하세요.'},
      {target:'@update',text:'저장을 누르면 내 표시 이름이 변경돼요.',until:'@updated'}
    ]}
  ]
  const guides=all.filter(g=>!(phone&&g.pc)&&!(office&&g.own)).map(({pc,own,...g})=>g)
  await window.Giljebi.mount({scope:'agent-talk-pc',label:'사용법',ai:false,edit:false,guides})
  const shadow=document.querySelector('[data-giljebi]').shadowRoot
  const css=document.createElement('style')
  css.textContent='.bubble{display:none!important}'
  shadow.append(css)
}
