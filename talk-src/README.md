# 비서톡 원본

사례관리 비서실 위쪽의 **비서톡** 탭을 만드는 원본입니다. 결과물은 `../app/talk`에 만들어지고, 비서실 설치 파일에는 결과물만 들어갑니다.

## 고치고 다시 만들기

```powershell
cd ..\app; npm install          # 검사에 비서실의 Electron을 씁니다
cd ..\talk-src; npm install
npm run build                    # ../app/talk 을 새로 만듦
npm test                         # 본체 검사
npm run test:ui                  # 화면 검사까지 (창이 뜨고, 다른 일을 쉬는 게 좋음)
```

Node.js 23 이상이 필요합니다. 라이브러리 버전은 같은 결과가 나오도록 고정해 두었습니다. `app/talk`을 고쳤으면 함께 커밋합니다.

## 폴더

| 위치 | 내용 |
| --- | --- |
| `service.mjs` | 대화방, 메시지, 팀, 이름 바꾸기와 지우기, 명령줄 AI 호출 순서 |
| `runners.mjs` | Codex·Claude Code·Antigravity·Gemini 실행과 박주임 도우미의 답 |
| `assistant-gateway.mjs`, `assistant-mcp.mjs` | 비서 앱의 연결 문구, 수신함, 대화 모드, 커넥터(MCP) |
| `relay-client.mjs`, `relay/` | 고정 주소용 Cloudflare Worker `office-talk-bridge`와 PC 쪽 연결 |
| `allowed.mjs` | 휴대폰에서 할 수 있는 작업 목록 |
| `ui/` | 화면. `Index.html`의 길제비 부분은 직접 고치지 않음 |
| `office/` | 비서실에 끼우는 부분(본체 연결, 휴대폰 화면, 중계 등록) |
| `engine/` | 메시지 엔진. [AgentPeerChat](https://github.com/AgenticsWorks/AgentPeerChat) 커밋 `9edfadf`에서 쓰는 파일만 가져옴(MIT) |
| `tests/` | 검사 |

## 비서실과의 관계

비서톡은 비서실과 같은 앱에서 켜지지만 화면, 대화 저장 위치, AI 호출이 따로입니다. 비서실에서 받는 것은 창 자리, 잠금과 낮·밤 상태, 휴대폰 승인, 개인정보 검사 규칙(`../scripts/pii-check.mjs`)뿐입니다.

## 고정 중계

비서 앱 연결을 계속 유지하려면 자기 Cloudflare 계정에 중계를 올리고 PC를 등록합니다. 등록하지 않으면 임시 주소를 씁니다.

1. `node office/setup-relay.cjs`로 장치 키를 만들고 `PC_HASH` 값을 얻습니다. 키는 Windows 자격 증명 관리자에 보관됩니다.
2. `relay/`를 영문 경로에 복사해 `npx wrangler deploy --secrets-file <PC_HASH를 적은 JSON>`으로 배포합니다. 한글 경로에서는 wrangler가 종료 중 멈출 수 있습니다.
3. `node office/setup-relay.cjs https://office-talk-bridge.<계정>.workers.dev`로 주소를 등록하고 비서실을 다시 켭니다.

중계는 PC 한 대만 받습니다. `tests/office/relay.mjs`는 실제 중계에 붙으므로 비서실이 고정 연결을 쓰는 동안에는 실행하지 않습니다.
