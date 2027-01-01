// 대화창에 첨부한 사진을 비서실 inbox/갤러리/<YYYYMMDD_HHmmss>/01.jpg … 로 저장하고,
// 에이전트에게 넘길 "[첨부 사진 N장] 경로 | 경로" 줄을 만든다.
// - 파일 이름은 앱이 새로 붙인다(원래 이름에 이용자 이름이 들어 있을 수 있어서).
// - 큰 사진은 긴 변 1920px JPEG로 줄인다(홈페이지 전송량을 줄이려고). GIF는 그대로 둔다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MAX_IMAGES = 9;
const IMAGE_MAX = 20 * 1024 * 1024;
const LONG_SIDE = 1920;
const EXT_BY_TYPE = { 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/gif': '.gif' };
const EXTS = ['.jpg', '.jpeg', '.png', '.gif'];

/** 첨부 값 검사 (순수 함수). images = [{ name, type, data(Uint8Array|Buffer|ArrayBuffer) }] */
function checkImages(images) {
  const list = Array.isArray(images) ? images : [];
  const errors = [];
  if (list.length > MAX_IMAGES) errors.push(`사진은 ${MAX_IMAGES}장까지 첨부할 수 있습니다 (지금 ${list.length}장)`);
  const items = [];
  for (const [i, img] of list.slice(0, MAX_IMAGES).entries()) {
    const name = String((img && img.name) || `사진${i + 1}`).slice(0, 80);
    const type = String((img && img.type) || '').toLowerCase();
    const extFromName = path.extname(name).toLowerCase();
    const ext = EXT_BY_TYPE[type] || (EXTS.includes(extFromName) ? (extFromName === '.jpeg' ? '.jpg' : extFromName) : null);
    const data = img && img.data;
    const size = data ? data.byteLength : 0;
    if (!ext) errors.push(`${name}: jpg·png·gif 사진만 첨부할 수 있습니다`);
    else if (!size) errors.push(`${name}: 빈 파일입니다`);
    else if (size > IMAGE_MAX) errors.push(`${name}: 사진 한 장은 20MB 이하만 됩니다`);
    else items.push({ name, ext, buffer: Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data) });
  }
  return { ok: !errors.length, errors, items };
}

const pad = (n) => String(n).padStart(2, '0');
function stamp(date) {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/**
 * 사진을 저장한다.
 * @param {string} officeDir 비서실 폴더
 * @param {Array} images
 * @param {{ now?: Date, encode?: (item) => {buffer: Buffer, ext: string} }} opts encode: 크기 줄이기 (Electron nativeImage, 테스트에서는 생략)
 * @returns {{ dir: string, files: string[] }}
 */
function savePhotos(officeDir, images, opts = {}) {
  const checked = checkImages(images);
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  if (!checked.items.length) return { dir: null, files: [] };
  const root = path.join(officeDir, 'inbox', '갤러리');
  const base = stamp(opts.now || new Date());
  let dir = path.join(root, base);
  for (let n = 2; fs.existsSync(dir); n++) dir = path.join(root, `${base}_${n}`);
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  try {
    checked.items.forEach((item, i) => {
      const out = opts.encode ? opts.encode(item) : item;
      const file = path.join(dir, `${pad(i + 1)}${out.ext}`);
      fs.writeFileSync(file, out.buffer);
      files.push(file);
    });
  } catch (err) {
    // 도중에 실패하면 먼저 저장한 사진도 남기지 않는다
    for (const file of files) fs.unlinkSync(file); // fs.rmSync는 Node 23에서 한글 경로에 죽는다
    if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
    throw err;
  }
  return { dir, files };
}

/** 에이전트에게 넘기는 줄 */
function attachmentLine(files) {
  return files.length ? `[첨부 사진 ${files.length}장] ${files.join(' | ')}` : '';
}

/** Electron nativeImage로 큰 사진을 줄인다 (GIF·읽을 수 없는 그림은 그대로) */
function makeEncoder(nativeImage) {
  return (item) => {
    if (item.ext === '.gif') return item;
    const img = nativeImage.createFromBuffer(item.buffer);
    if (img.isEmpty()) throw new Error(`${item.name}: 사진을 읽을 수 없습니다`);
    const { width, height } = img.getSize();
    const scale = Math.min(1, LONG_SIDE / Math.max(width, height));
    if (scale === 1 && item.ext === '.jpg') return item; // 이미 작은 JPEG는 그대로
    const resized = scale < 1 ? img.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'best' }) : img;
    return { ...item, ext: '.jpg', buffer: resized.toJPEG(88) };
  };
}

module.exports = { checkImages, savePhotos, attachmentLine, makeEncoder, MAX_IMAGES };
