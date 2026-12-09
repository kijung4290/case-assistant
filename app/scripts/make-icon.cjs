// 앱 아이콘(build/icon.png·icon.ico)을 만든다. 실행: npx electron scripts/make-icon.cjs
// 화면 밖 창에 그린 그림을 여러 크기 PNG로 줄여 ICO 한 파일에 담는다(PNG 압축 ICO, Windows Vista 이상).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

const HTML = `<!doctype html><html><body style="margin:0;background:transparent">
<div style="width:512px;height:512px;border-radius:112px;background:linear-gradient(145deg,#3b82f6,#1e40af);
display:flex;align-items:center;justify-content:center;flex-direction:column;font-family:'Malgun Gothic',sans-serif;color:#fff">
<div style="width:250px;height:170px;background:#fff;border-radius:36px;position:relative;display:flex;align-items:center;justify-content:center">
<div style="font-size:120px;font-weight:800;color:#1e40af;letter-spacing:-6px">비서</div>
<div style="position:absolute;bottom:-40px;left:50px;width:0;height:0;border-left:30px solid transparent;border-right:30px solid transparent;border-top:44px solid #fff"></div>
</div>
<div style="margin-top:64px;font-size:56px;font-weight:700;letter-spacing:2px">사례관리</div>
</div></body></html>`;

function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(HTML)}`);
  await new Promise((r) => setTimeout(r, 800));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 512, height: 512 });
  const outDir = path.join(__dirname, '..', 'build');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'icon.png'), image.toPNG());
  const pngs = [16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, data: image.resize({ width: size, height: size, quality: 'best' }).toPNG() }));
  fs.writeFileSync(path.join(outDir, 'icon.ico'), ico(pngs));
  console.log('icon written');
  app.exit(0);
});
