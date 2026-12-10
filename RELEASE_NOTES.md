## 사례관리 비서실 v0.8.0 — ChatGPT·Gemini 연결

- **ChatGPT 구독 연결**: 설정 → AI 연결 → "ChatGPT 구독 (Codex)". 이 PC에 ChatGPT 계정으로 로그인된 Codex CLI로 비서가 일합니다(추가 요금 없음).
- **OpenAI API 키 · Gemini API 키 연결**: 그 회사 API 키로 Codex·Gemini CLI를 실행합니다. 키는 Windows 자격 증명 관리자에만 저장합니다.
- **Gemini · Google 계정 로그인 연결**: Gemini CLI에 로그인한 Google 계정으로 실행합니다. 무료 개인용(Gemini Code Assist)은 Google이 지원을 끝내 안 될 수 있으니 [연결 시험]으로 확인하세요.
- ChatGPT·Gemini 연결에서도 실적 입력·근태 신청·홈페이지 포토·양식 작성 도구와 확인 창은 그대로입니다. 구글 캘린더·시트(일정·상담일지)는 Claude 구독에서만 됩니다.
- 설정 → AI 연결 목록을 구독(로그인) 먼저, API 키 다음 순서로 정리했습니다.

### v0.7.0
- **📱 휴대폰에서 쓰기 (Tailscale 웹 화면)**: 설정 → 휴대폰 연결에서 켜면, 내 Tailscale 기기(아이폰·노트북)의 브라우저로 앱과 같은 화면을 씁니다. 대화·진행 상황·확인 창 승인·사진 첨부(휴대폰 카메라·사진첩)까지 되고, 실제 일은 PC가 합니다. 처음 쓰는 기기는 PC에 뜬 6자리 코드로 연결하고, 설정에서 기기별로 끊을 수 있습니다. Tailscale 주소에만 열려 일반 인터넷에서는 보이지 않습니다.
- **🤖 AI 연결 선택**: 설정 → AI 연결에서 Claude 구독(기본) 말고도 Anthropic API 키, OpenRouter(GPT·Gemini 등), Z.ai GLM, DeepSeek, Moonshot Kimi, 직접 입력(LiteLLM 등)을 고를 수 있습니다. API 키는 Windows 자격 증명 관리자에만 저장하고, [연결 시험]으로 확인합니다. 비서·스킬·확인 창은 그대로입니다.
- 앱 창과 휴대폰이 같은 대화를 보고, 한쪽에서 승인·새 대화를 하면 다른 쪽에도 바로 반영됩니다.
