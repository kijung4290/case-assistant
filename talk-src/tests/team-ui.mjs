// 팀 만들기와 커넥터 화면을 PC와 휴대폰 크기에서 확인한다. 가상 고정 주소를 쓰며 외부로 나가지 않는다.
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdirSync,mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
setTimeout(()=>{console.log('시간 초과');process.exit(1)},75000).unref()
const need=createRequire(join(import.meta.dirname,'../../app/package.json')),{_electron:electron}=need('playwright-core')
const project=join(import.meta.dirname,'shell'),tmp=join(tmpdir(),'office-talk-tests');mkdirSync(tmp,{recursive:true})
const app=await electron.launch({executablePath:need('electron'),cwd:project,args:[project],env:{...process.env,TALK_TEST_DIR:mkdtempSync(join(tmp,'team-ui-'))},timeout:40000})
const page=await app.firstWindow(),errors=[];page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message))
await app.evaluate(({clipboard})=>{let v='';clipboard.writeText=s=>{v=s};clipboard.readText=()=>v;clipboard.clear=()=>{v=''}})
// 비서 앱의 초대는 본체가, 개인 대화 문구는 화면이 복사한다. 실제 클립보드는 사용하지 않는다.
await page.evaluate(()=>{navigator.clipboard.writeText=async text=>{window.testCopy=text}})
const el=k=>page.locator('[data-guide="'+k+'"]:visible').first(),click=k=>el(k).click(),shot=n=>page.screenshot({path:join(tmp,n+'.png')})
const mcp=(url,method,params={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})}).then(r=>r.json())
try{
  await el('agents').waitFor({timeout:30000})
  await click('agents');await click('assist-list');await click('assistant-start');await el('assistant-invite').waitFor()
  const join1=async(kind,label)=>{
    await click('pick-'+kind);assert.equal(await el('way-connector').getAttribute('aria-pressed'),'true')
    await click('assistant-invite');await el('assistant-cancel').waitFor()
    const url=await app.evaluate(({clipboard})=>clipboard.readText());assert.match(url,/\/mcp\/[\w-]{32}$/)
    assert(!(await page.locator('dialog').innerText()).includes(url.split('/').pop()),'PC 화면에 열쇠가 보입니다')
    if(kind==='duet'){
      await click('assistant-key');await page.getByText('키만 복사했어요').waitFor();assert.equal(await app.evaluate(({clipboard})=>clipboard.readText()),url.split('/').pop())
      await mcp((await app.evaluate(()=>process.env.TALK_FAKE_ORIGIN))+'/mcp/'+'z'.repeat(32),'initialize');await page.getByText('키가 달랐어요').waitFor();await shot('connector')
    }
    const call=url.replace(/^https:\/\/[^/]+/,await app.evaluate(()=>process.env.TALK_FAKE_ORIGIN))
    await mcp(call,'initialize');await page.locator('.paired',{hasText:label}).waitFor();return call
  }
  const duet=await join1('duet','클로드 듀엣');await join1('dots','닷츠')
  await click('pick-muse');assert.equal(await el('way-text').getAttribute('aria-pressed'),'true');assert.match(await page.locator('dialog').innerText(),/문구로 안 되면/)
  // 문구로 막히면 그 자리에서 커넥터로 바꾼다
  await click('assistant-invite');await el('assistant-switch').waitFor();await shot('text-stuck')
  const note=await app.evaluate(({clipboard})=>clipboard.readText());assert.match(note,/커넥터로 바꾸기/)
  await click('assistant-switch');await el('assistant-key').waitFor();assert.match(await app.evaluate(({clipboard})=>clipboard.readText()),/\/mcp\/[\w-]{32}$/)
  const code=note.match(/코드 ([\w-]{32}) /)[1];assert.equal((await fetch(await app.evaluate(()=>process.env.TALK_FAKE_ORIGIN)+'/join',{method:'POST',body:JSON.stringify({code})})).status,401)
  await click('assistant-cancel');await el('pick-muse').waitFor();await click('pick-muse');await click('way-connector');await shot('assist-kinds')
  // 피클 전용 주소를 등록한 PC에서만 상태가 보이고, 창을 연 채로도 바뀐다
  assert.equal(await page.getByText('피클 전용 주소').count(),0)
  for(const [state,text] of [['starting','피클 전용 주소 다시 잇는 중'],['online','피클 전용 주소 연결됨']]){
    await app.evaluate((_,s)=>{process.env.TALK_FAKE_DEVICE=s;globalThis.talkChanged()},state);await page.getByText(text).waitFor();await shot('pickle-'+state)
  }
  await click('close')
  await click('team');await el('team-name').fill('기획팀')
  for(const name of ['클로드 듀엣','닷츠'])await page.locator('.teammate .line',{hasText:name}).click()
  await page.locator('.teammate',{hasText:'클로드 듀엣'}).locator('select').selectOption('검토하기');await page.locator('.teammate',{hasText:'닷츠'}).locator('select').selectOption('정리하기')
  await shot('team-new');await click('team-create');await page.locator('#room h2',{hasText:'기획팀'}).waitFor()
  assert.match(await page.locator('#room small').innerText(),/팀 · .*검토하기/)
  await el('message').fill('행사 이름을 정하자');await click('send')
  assert.match(await page.locator('dialog').innerText(),/최근 대화\(최대 12개\)와 파일도/);await click('approve');await page.locator('article.mine').first().waitFor()
  await page.locator('.late',{hasText:'클로드 듀엣'}).waitFor();await shot('late');await click('call-assistants');await el('copy-call-talk').waitFor();await shot('call');await click('close')
  assert.equal(await page.evaluate(()=>navigator.permissions.query({name:'clipboard-write'}).then(s=>s.state)),'granted')
  const {items:[q]}=JSON.parse((await mcp(duet,'tools/call',{name:'check_inbox',arguments:{}})).result.content[0].text);assert.equal(q.team.role,'검토하기')
  await mcp(duet,'tools/call',{name:'send_reply',arguments:{id:q.id,text:'이름 후보를 세 개로 줄이면 좋겠습니다.'}})
  await page.locator('article:not(.mine)').first().waitFor();await click('team-sum')
  assert.match(await el('message').inputValue(),/정리해 줘/);assert.match(await el('recipient').evaluate(e=>e.selectedOptions[0].text),/닷츠/);await shot('team-room')
  // 명시적으로 고른 한 비서에게만 목록을 묻는다. 작성 중이던 글은 그대로 둔다.
  await click('abilities');await el('tool-person').selectOption({label:'클로드 듀엣'})
  await click('ask-abilities');await click('confirm-abilities')
  await page.locator('article.mine',{hasText:'기능 목록'}).waitFor()
  assert.match(await el('message').inputValue(),/정리해 줘/)
  const pull=async()=>JSON.parse((await mcp(duet,'tools/call',{name:'check_inbox'})).result.content[0].text).items
  const [survey]=await pull();assert.equal(survey.task.kind,'discover');assert(!survey.recent&&!survey.team)
  const capabilities={connectors:['GitHub','Google Drive','Notion'],features:['PPT 만들기','웹 검색']}
  await mcp(duet,'tools/call',{name:'send_reply',arguments:{id:survey.id,text:'목록을 확인했어요.',capabilities}})
  await page.locator('article:not(.mine)',{hasText:'목록을 확인했어요.'}).waitFor()
  await click('abilities');await el('tool-person').selectOption({label:'클로드 듀엣'})
  const pick=name=>page.locator('[data-guide=pick-tool]',{hasText:name}).click()
  await pick('GitHub');await pick('PPT 만들기');await click('fresh-task');await shot('tools-pc')
  await click('apply-tools');assert.match(await el('recipient').evaluate(e=>e.selectedOptions[0].text),/듀엣/)
  await el('message').fill('공개 변경 사항 정리');await click('send')
  await page.locator('article.mine',{hasText:'공개 변경 사항'}).waitFor()
  const [job]=await pull();assert.deepEqual(job.task,{kind:'use',tools:['GitHub','PPT 만들기'],fresh:true})
  assert(!job.recent&&!job.team)
  await mcp(duet,'tools/call',{name:'send_reply',arguments:{id:job.id,text:'확인했어요.'}})
  await click('info');await page.locator('.members select').first().selectOption('자료 조사');await click('rename-room');await page.locator('#room small',{hasText:'자료 조사'}).waitFor()
  await page.locator('.line[data-room]',{hasText:'기획팀'}).click({button:'right'});await el('rename').fill('기획팀 정리');await shot('room-info');await click('rename-room');await page.locator('#room h2',{hasText:'기획팀 정리'}).waitFor()
  await page.locator('.line[data-room]',{hasText:'Codex'}).click();await page.locator('#room h2',{hasText:'Codex'}).waitFor();await click('info');await el('rename').fill('코드 상담');await click('rename-room');await page.locator('#room h2',{hasText:'코드 상담'}).waitFor()
  await click('info');await el('rename').fill('');await click('rename-room');await page.locator('#room h2',{hasText:'Codex'}).waitFor()
  await page.locator('.line[data-room]',{hasText:'기획팀 정리'}).click();await page.locator('#room h2',{hasText:'기획팀 정리'}).waitFor();await click('info');await click('delete-room');await shot('room-delete')
  await click('close');assert.equal(await page.locator('.line[data-room]',{hasText:'기획팀 정리'}).count(),1,'취소했는데 지워졌습니다.')
  await click('info');await click('delete-room');await click('confirm-delete');await page.locator('#room h2',{hasText:'박주임'}).waitFor();assert.equal(await page.locator('.line[data-room]',{hasText:'기획팀 정리'}).count(),0)
  for(const width of [390,1180]){
    await page.setViewportSize({width,height:780});if(await el('back').isVisible())await click('back')
    await click('help');await page.locator('[data-giljebi]').getByText('연결된 비서의 앱 기능 고르기',{exact:true}).first().click()
    for(const k of ['agents','connected-assistant','abilities','direct-tools','close']){
      await page.waitForTimeout(260)
      if(k==='connected-assistant')await page.locator('#connected-assistant').click()
      else await click(k)
    }
    await page.getByText('안내가 끝났어요',{exact:true}).waitFor();await page.locator('[data-act=close]').click()
    await click('abilities');await click('pick-tool');await shot('tools-'+width)
    assert(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth))
    await click('apply-tools');await click('drop-tools')
    await click('abilities');await click('direct-tools');await click('pick-tool');await click('apply-tools')
    await el('message').fill('공개 정보만 조회해 줘');await click('send')
    await el('direct-letter').waitFor()
    const prompt=await el('direct-letter').inputValue()
    assert.match(prompt,/request_id=msg_[a-f0-9]{32}/)
    assert(!prompt.includes('공개 정보만 조회해 줘')&&!prompt.includes('https://'))
    await click('copy-direct');assert.equal(await page.evaluate(()=>window.testCopy),prompt)
    await click('call-direct');await el('direct-letter').waitFor();await click('close')
    if(await el('back').isVisible())await click('back')
    await click('help');await page.locator('[data-giljebi]').getByText('AI 팀 만들기',{exact:true}).first().click()
    for(const s of ['agents','team','team-name=연습팀','team-pick','team-pick','team-create']){await page.waitForTimeout(180);const [k,v]=s.split('=');if(v){await el(k).fill(v);await page.locator('[data-act=next]').click()}else await click(k)}
    await page.getByText('안내가 끝났어요',{exact:true}).waitFor();await page.locator('[data-act=close]').click()
    if(width===390){assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await click('back');await click('agents');await click('assist-list');await shot('assist-mobile');await click('close')}
  }
  assert.deepEqual(errors,[]);console.log('통과 · 듀엣·닷츠 커넥터 연결 화면, 팀 만들기와 역할, 팀 대화 전송 확인, 의견 정리, 길제비 안내')
}catch(e){await shot('team-fail');console.log('오류 기록',errors);throw e}finally{await app.evaluate(({app})=>app.exit(0)).catch(()=>{})}
process.exit(0)
