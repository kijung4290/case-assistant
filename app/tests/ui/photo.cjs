// 화면 검사: 폰으로 세워 찍은 큰 사진이 눕지 않고 줄어든다 / 오래돼 사라진 대화는 새로 이어 간다
const fs = require('node:fs');
const path = require('node:path');
const { nativeImage } = require('electron');
const check = require('./check.cjs');
exports.onRun = (run, qa) => {
  if (qa.lost && run.opts.sessionId) { run.closed = true; run.say({ kind: 'done', ok: false, text: 'Claude Code가 끝났습니다(종료 코드 1). No conversation found with session ID: x' }); run.emit('close'); return; }
  run.say({ kind: 'session', sessionId: '55555555-5555-4555-8555-555555555555' });
  run.say({ kind: 'text', text: '확인했습니다' });
  run.sid = '55555555-5555-4555-8555-555555555555';
  run.end(true);
};
exports.test = async ({ js, until, qa }) => {
  // 가로 2400×1200 그림에 '오른쪽으로 90도 돌려 보기'(방향 6)를 적는다 → 바로 보면 1200×2400
  await js(`const c=document.createElement('canvas'); c.width=2400; c.height=1200; const x=c.getContext('2d'); x.fillStyle='#f00'; x.fillRect(0,0,1200,1200); x.fillStyle='#00f'; x.fillRect(1200,0,1200,1200);
    const b=new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/jpeg',.9))).arrayBuffer());
    const exif=new Uint8Array([0xFF,0xE1,0,34,0x45,0x78,0x69,0x66,0,0,0x4D,0x4D,0,42,0,0,0,8,0,1,1,0x12,0,3,0,0,0,1,0,6,0,0,0,0,0,0]);
    addFiles([new File([b.slice(0,2),exif,b.slice(2)],'IMG_0001.jpg',{type:'image/jpeg'})]); $('input').value='포토갤러리에 올려줘'; $('composer').requestSubmit();`);
  await until(`!state.busy && $('messages').textContent.includes('확인했습니다')`, 8000);
  const root = path.join(qa.office, 'inbox', '갤러리');
  const dir = path.join(root, fs.readdirSync(root)[0]);
  const img = nativeImage.createFromBuffer(fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0])));
  const size = img.getSize();
  check('세로 사진이 세로로 저장됨', size.width === 960 && size.height === 1920, JSON.stringify(size));
  const px = img.toBitmap(); // BGRA
  const at = (x, y) => { const i = (y * size.width + x) * 4; return px[i + 2] > 128 ? '빨강' : '파랑'; };
  check('위아래가 바르게 보임', at(480, 200) === '빨강' && at(480, 1700) === '파랑', at(480, 200) + at(480, 1700));
  // 대화 기록이 사라진 경우
  qa.lost = true;
  const before = qa.runs.length;
  await js(`$('input').value='이어서 해줘'; $('composer').requestSubmit();`);
  await until(`!state.busy && $('messages').textContent.includes('오래된 대화라')`);
  check('사라진 대화는 새로 이어 보냄', qa.runs.length === before + 2 && !qa.runs.at(-1).opts.sessionId && qa.runs.at(-1).opts.prompt.includes('이어서 해줘'), String(qa.runs.length - before));
  check('실패로 끝나지 않고 입력창이 열림', await js(`return !state.busy && !document.querySelector('.msg-error')`));
};
