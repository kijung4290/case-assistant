import assert from 'node:assert/strict';import {join} from 'node:path';import {open,at,guard,chromium,devices,shots} from './lib.mjs'
guard(85000);const {app,pc,errors,talkPage,log}=await open({remote:{enabled:true,port:18795,devices:[]}});let b
try{
  b=await chromium.launch({channel:'msedge'})
  let s;for(let i=0;i<40&&!s?.urls?.length;i++){s=await pc.evaluate(()=>window.office.remoteStatus());await pc.waitForTimeout(400)}
  const base=s.urls[0],{code}=await pc.evaluate(()=>window.office.remoteNewCode())
  const m=await (await b.newContext({...devices['iPhone 13'],ignoreHTTPSErrors:false})).newPage();m.setDefaultTimeout(15000);m.on('pageerror',e=>errors.push('휴대폰 '+e.message))
  await m.goto(base+'/talk/dist/');await m.locator('#pairCode').waitFor();assert.equal(new URL(m.url()).pathname,'/')
  await m.locator('#pairCode').fill(code);await m.locator('.pair-form .btn').click();await m.locator('#tabTalk').waitFor()
  await m.waitForTimeout(600);await m.screenshot({path:join(shots,'4-phone-office.png')});log('비서실 휴대폰 승인 한 번')
  await m.locator('#tabTalk').click();await m.waitForURL(/\/talk\/dist\/$/);await at(m,'chats').waitFor();assert.equal(await m.title(),'비서톡')
  await m.screenshot({path:join(shots,'5-phone-talk.png')})
  await m.locator('.line').first().click();await at(m,'message').fill('그룹은 어떻게 만드나요?');await at(m,'send').click();await m.locator('article:not(.mine)').first().waitFor()
  await m.screenshot({path:join(shots,'6-phone-chat.png')});assert.equal(await pc.locator('#talkBadge:not([hidden])').count(),0)
  // 목록을 보고 있을 때 온 답장은 아직 읽지 않은 글이다
  await at(m,'back').click();await m.evaluate(async()=>{const s=(await window.talk.request('state')).value;await window.talk.request('send',{id:s.rooms.find(r=>r.pinned).id,text:'그룹 사용법'})})
  await pc.locator('#talkBadge:not([hidden])').waitFor();assert.equal(await pc.locator('#talkBadge').textContent(),'1');await pc.screenshot({path:join(shots,'7-badge.png')});log('휴대폰 대화, 읽지 않은 글만 PC 탭에 표시')
  await m.locator('.line').first().click()
  await pc.locator('#tabTalk').click();const talk=await talkPage();await talk.locator('article').nth(3).waitFor()
  await at(talk,'message').fill('저장 위치');await at(talk,'send').click();await m.locator('article').nth(5).waitFor();log('PC 글이 휴대폰에 바로 보임')
  const call=(action,params)=>m.evaluate(([action,params])=>window.talk.request(action,params),[action,params])
  for(const a of ['folder','export','bridge','register','revoke','constructor'])assert.match((await call(a,{})).error,/PC에서만/,a)
  assert(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await at(m,'back').click();await at(m,'settings').click();for(const k of ['folder','api','phone-link'])assert.equal(await at(m,k).count(),0);await at(m,'close').click()
  await m.locator('.office-tabs a').first().click();await m.locator('#composer').waitFor();assert.equal(new URL(m.url()).pathname,'/')
  await m.goto(base+'/talk/dist/');await at(m,'chats').waitFor()
  await pc.evaluate(async()=>{const s=await window.office.remoteStatus();await window.office.remoteRemoveDevice(s.devices[0].id)})
  await m.locator('#pairCode').waitFor();assert.deepEqual(errors,[]);log('통과 · 탭 오가기, PC 전용 작업 거절, 기기 해제')
}catch(e){console.log('오류 기록',errors);throw e}finally{await b?.close();await Promise.race([app.close(),new Promise(r=>setTimeout(r,6000))])}
process.exit(0)
