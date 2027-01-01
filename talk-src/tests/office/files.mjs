import assert from 'node:assert/strict';import {existsSync,readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {open,at,guard,shots} from './lib.mjs'
// 비서톡 화면에서 파일을 붙이고, 확인하고, 결과 파일을 받는다. 실제 AI는 부르지 않는다(보내기 직전까지).
guard(85000);const {app,pc,dir,errors,talkPage,log}=await open()
try{
  await pc.locator('#tabTalk').click();const talk=await talkPage();talk.on('pageerror',e=>errors.push(e.message));await at(talk,'chats').waitFor()
  const choose=async list=>{const [c]=await Promise.all([talk.waitForEvent('filechooser'),at(talk,'attach').click()]);await c.setFiles(list)}
  const file=(name,text)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(text)}),chips=talk.locator('.chip')
  // 도우미에게는 붙일 수 없다
  await talk.locator('[data-guide=room]').first().click();await choose([file('a.txt','x')]);await talk.locator('#toast.show',{hasText:'도우미는 파일을'}).waitFor();assert.equal(await chips.count(),0)
  await at(talk,'agents').click();await talk.locator('[data-guide="agent"]',{hasText:'Codex'}).click();await talk.locator('#room h2',{hasText:'Codex'}).waitFor()
  await choose([file('행사목록.csv','행사,인원\n교육,12'),file('명단.txt','홍길동 010-1234-5678'),file('사진.png','\u0089PNG'),file('설치.exe','MZ')])
  await talk.locator('.chip.clean').waitFor();await talk.locator('.chip.block').waitFor();await talk.locator('.chip.busy').waitFor({state:'detached'});assert.equal(await chips.count(),2)
  assert.match(await talk.locator('.chip.block').innerText(),/휴대전화 모양이 있어/);await talk.screenshot({path:join(shots,'f1-attach.png')})
  await at(talk,'message').fill('정리해 줘');await at(talk,'send').click();await talk.locator('#toast.show',{hasText:'명단.txt'}).waitFor()
  await talk.locator('.chip.block [data-guide=drop-file]').click();assert.equal(await chips.count(),1)
  // 다른 방에 다녀와도 붙여 둔 파일과 글이 남는다
  await at(talk,'chats').click();await talk.locator('[data-guide=room]').first().click();await talk.locator('#room h2',{hasText:'박주임'}).waitFor();assert.equal(await chips.count(),0)
  await talk.locator('[data-guide=room]',{hasText:'Codex'}).click();await chips.first().waitFor();assert.equal(await at(talk,'message').inputValue(),'정리해 줘')
  // 끌어다 놓기, 붙여넣기
  const give=(type,target)=>talk.evaluate(([type,target])=>{const d=new DataTransfer();d.items.add(new File([Uint8Array.from([137,80,78,71,13,10,26,10])],type+'.png',{type:'image/png'}));document.querySelector(target).dispatchEvent(type==='paste'?new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}):new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))},[type,target])
  await give('drop','#stream');await give('paste','[data-guide=message]');await talk.waitForFunction(()=>document.querySelectorAll('.chip.ask').length===2)
  await at(talk,'send').click();await talk.getByText('이 파일을 보내도 될까요?').waitFor();assert.equal(await talk.locator('.checks li').count(),2);assert.match(await talk.locator('dialog').innerText(),/그림 속 글자와 얼굴/);await talk.screenshot({path:join(shots,'f2-check.png')})
  await at(talk,'files-ok').click();await talk.getByText('AI에게 보낼까요?').waitFor();assert.match(await talk.locator('dialog').innerText(),/최근 파일 최대 5개/);await at(talk,'close').click();assert.equal(await chips.count(),3)
  for(let i=0;i<3;i++)await chips.first().locator('[data-guide=drop-file]').click();assert.equal(await chips.count(),0);log('붙이기, 개인정보 막기, 방 옮겨도 유지, 끌어다 놓기·붙여넣기, 보내기 전 확인')
  // 답장에 붙은 결과 파일: 앱 본체에 바로 넣어 화면만 본다
  const {DatabaseSync}=await import('node:sqlite'),base=join(dir,'비서톡/기록'),db=new DatabaseSync(join(base,'talk.sqlite'))
  const room=await talk.evaluate(async()=>(await window.talk.request('state')).value.rooms.find(r=>r.title==='Codex').id),codex=db.prepare("SELECT principal FROM talk_builtin WHERE code='codex'").get().principal
  const made=await talk.evaluate(([id,data])=>window.talk.request('file-add',{id,name:'아주 긴 이름의 결과 보고서 정리본_2027년 1월_수정.xlsx',data}).then(r=>r.value||r),[room,readFileSync(join(import.meta.dirname,'sample.xlsx')).toString('base64')]);assert(made.id,JSON.stringify(made))
  db.prepare("INSERT INTO messages(id,thread_id,sender_id,type,content,idempotency_key,request_hash,mentions,created_at) VALUES(?,?,?,'text',?,?,?,'[]',?)").run('msg_'+'a'.repeat(32),room,codex,JSON.stringify('합계를 더한 엑셀이에요.\n깃허브 이슈: https://github.com/example/repo/issues/3?a=1&b=2. 확인하세요'),'k','h',new Date().toISOString());db.prepare('UPDATE talk_files SET message=?,sender=? WHERE id=?').run('msg_'+'a'.repeat(32),codex,made.id);db.close()
  await talk.evaluate(async()=>{await window.talk.request('rescan')});await talk.locator('.doc').waitFor();await talk.screenshot({path:join(shots,'f3-result.png')})
  const save=join(dir,'저장한 파일.xlsx');await app.evaluate(({dialog,shell},save)=>{dialog.showSaveDialog=async(_w,o)=>{globalThis.asked=o.defaultPath;return {canceled:false,filePath:save}};shell.openPath=async p=>{globalThis.opened=p;return ''}},save)
  await at(talk,'file-save').click();await talk.locator('#toast.show',{hasText:'저장했어요'}).waitFor();assert.deepEqual(readFileSync(save),readFileSync(join(import.meta.dirname,'sample.xlsx')));assert.match(await app.evaluate(()=>globalThis.asked),/정리본_2027년 1월_수정\.xlsx$/)
  await at(talk,'file-open').click();await talk.waitForTimeout(300);assert(existsSync(await app.evaluate(()=>globalThis.opened)));log('결과 파일 열기와 저장')
  // 답장 속 주소는 물어보고 연다
  await app.evaluate(({shell})=>{shell.openExternal=async u=>{globalThis.visited=u}});await talk.locator('.link').click();assert.equal(await talk.locator('.address').innerText(),'https://github.com/example/repo/issues/3?a=1&b=2');await at(talk,'link-ok').click();await talk.locator('dialog').waitFor({state:'hidden'})
  assert.equal(await app.evaluate(()=>globalThis.visited),'https://github.com/example/repo/issues/3?a=1&b=2');for(const url of ['file:///c:/windows','javascript:alert(1)','http://a.com','https://a@b.com'])assert.match((await talk.evaluate(u=>window.talk.request('open-link',{url:u}),url)).error,/https/);log('답장 속 주소 열기')
  // 사용법 안내를 끝까지
  const guide=async(name,steps)=>{await at(talk,'help').click();await talk.locator('[data-giljebi]').getByText(name,{exact:true}).first().click()
    for(const s of steps){await talk.waitForTimeout(170);const [k,x]=s.split('=');if(x){await at(talk,k).fill(x);await talk.locator('[data-act=next]').click()}else if(k==='attach')await choose([]);else await at(talk,k).click()}
    await talk.getByText('안내가 끝났어요',{exact:true}).waitFor();await talk.locator('[data-act=close]').click()}
  await guide('파일 보내고 일 맡기기',['agents','agent','message=합계를 더해서 엑셀로 만들어 줘','attach']);await guide('피클·뮤즈에 일정·메일 일 시키기',['agents','offline','message=비서에게 일정 맡기는 방법','send'])
  assert.match(await talk.locator('article:not(.mine)').last().innerText(),/메일 보내기·공유·깃허브/);log('사용법 안내 2개')
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(760,520));await talk.locator('[data-guide=room]',{hasText:'Codex'}).click().catch(()=>{});await talk.waitForTimeout(300)
  assert(await talk.evaluate(()=>{const s=document.querySelector('#stream');return document.documentElement.scrollWidth<=innerWidth&&s.scrollWidth<=s.clientWidth}),'좁은 창에서 파일이 밖으로 나갑니다');await talk.screenshot({path:join(shots,'f4-small.png')})
  assert.deepEqual(errors,[]);log('통과')
}catch(e){console.log('오류 기록',errors);throw e}finally{await Promise.race([app.close(),new Promise(r=>setTimeout(r,6000))])}
process.exit(0)
