## 사례관리 비서실 v0.8.1 — Claude 구독 전용 비서 안내

- **일정이·상담이 안내**: 구글 캘린더·시트(claude.ai 커넥터)를 쓰는 두 비서는 지금 Claude 구독 연결에서만 동작합니다. 다른 연결(ChatGPT·Gemini·API)을 고르면 비서 목록에 "Claude 구독 전용"이 표시되고, 사용 방법 맨 위에 안내가 나옵니다.

### v0.8.0
- **ChatGPT 구독 연결**: 설정 → AI 연결 → "ChatGPT 구독 (Codex)". 이 PC에 ChatGPT 계정으로 로그인된 Codex CLI로 비서가 일합니다(추가 요금 없음).
- **OpenAI API 키 · Gemini API 키 연결**: 그 회사 API 키로 Codex·Gemini CLI를 실행합니다. 키는 Windows 자격 증명 관리자에만 저장합니다.
- **Gemini · Google 계정 로그인 연결**: Gemini CLI에 로그인한 Google 계정으로 실행합니다. 무료 개인용(Gemini Code Assist)은 Google이 지원을 끝내 안 될 수 있으니 [연결 시험]으로 확인하세요.
- ChatGPT·Gemini 연결에서도 실적 입력·근태 신청·홈페이지 포토·양식 작성 도구와 확인 창은 그대로입니다. 구글 캘린더·시트(일정·상담일지)는 Claude 구독에서만 됩니다.
- 설정 → AI 연결 목록을 구독(로그인) 먼저, API 키 다음 순서로 정리했습니다.
