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
| `funnel-client.mjs` | 고정 주소를 이 PC의 Tailscale Funnel로 여는 부분 |
| `relay-client.mjs`, `relay/` | 고정 주소용 Cloudflare Worker `office-talk-bridge`와 PC 쪽 연결 |
| `allowed.mjs` | 휴대폰에서 할 수 있는 작업 목록 |
| `ui/` | 화면. `Index.html`의 길제비 부분은 직접 고치지 않음 |
| `office/` | 비서실에 끼우는 부분(본체 연결, 휴대폰 화면, 중계 등록) |
| `engine/` | 메시지 엔진. [AgentPeerChat](https://github.com/AgenticsWorks/AgentPeerChat) 커밋 `9edfadf`에서 쓰는 파일만 가져옴(MIT) |
| `tests/` | 검사 |

## 비서실과의 관계

비서톡은 비서실과 같은 앱에서 켜지지만 화면, 대화 저장 위치, AI 호출이 따로입니다. 비서실에서 받는 것은 창 자리, 잠금과 낮·밤 상태, 휴대폰 승인, 개인정보 검사 규칙(`../scripts/pii-check.mjs`)뿐입니다.

## 고정 주소

비서 앱 연결을 계속 유지하려면 아래 둘 중 하나로 PC를 등록합니다. 등록하지 않으면 임시 주소를 씁니다.

### Tailscale Funnel (권장)

1. Tailscale이 켜진 PC에서 `node office/setup-funnel.cjs`를 실행합니다.
2. 비서실을 다시 켜면 `https://<PC 이름>.ts.net:10000`이 열립니다. 비서 앱에는 바뀐 주소만 알려 주면 되고, 예전 중계에서 받은 키는 그대로 씁니다.
3. `node office/setup-funnel.cjs --undo`를 실행하면 이전 주소로 돌아갑니다.

Funnel은 계정 안의 기기뿐 아니라 **인터넷 전체에 열리는 주소**입니다. 비서 앱의 서버가 인터넷 쪽에서 들어오기 때문에 필요합니다. 비서톡의 비서용 통로만 열리고, 키가 없는 요청은 거절합니다. 대화 화면과 휴대폰 화면은 이 주소로 열 수 없습니다. 비서톡에서 연결을 끄면 주소도 닫힙니다. 10000번만 쓰며 443·8443 설정은 바꾸지 않습니다.

### 표준 포트만 쓸 수 있는 비서 앱

피클처럼 바깥으로 443번만 나갈 수 있는 앱은 10000번 주소에 닿지 못합니다. 아래 Cloudflare 중계에 `TARGET`을 정해 올리면 받은 요청을 Tailscale 주소로 넘기기만 하며, 그 앱에는 `workers.dev` 주소를 알려 줍니다.

`npx wrangler deploy --keep-vars --var TARGET:https://<PC 이름>.ts.net:10000`

### Cloudflare 중계

1. `node office/setup-relay.cjs`로 장치 키를 만들고 `PC_HASH` 값을 얻습니다. 키는 Windows 자격 증명 관리자에 보관됩니다.
2. `relay/`를 영문 경로에 복사해 `npx wrangler deploy --secrets-file <PC_HASH를 적은 JSON>`으로 배포합니다. 한글 경로에서는 wrangler가 종료 중 멈출 수 있습니다.
3. `node office/setup-relay.cjs https://office-talk-bridge.<계정>.workers.dev`로 주소를 등록하고 비서실을 다시 켭니다.

중계는 PC 한 대만 받습니다. `tests/office/relay.mjs`는 실제 중계에 붙으므로 비서실이 고정 연결을 쓰는 동안에는 실행하지 않습니다.
