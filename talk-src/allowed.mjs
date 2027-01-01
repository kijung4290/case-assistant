// 휴대폰에서 쓸 수 있는 작업만 적는다. 로컬 API 키, 저장 폴더, 기기 관리는 PC에서만 한다.
export const allowed=new Set(['state','start','team-create','team-update','rename-room','delete-room','send','see','modify','history','stop','file-add','file-drop','file-read','rescan','rename',
  'assistant-start','assistant-stop','assistant-status','assistant-cancel','assistant-reset','assistant-invite','assistant-approve','assistant-revoke'])
