// 비서실 잠금: 켤 때·바탕화면 캐릭터에서 다시 열 때 비밀번호를 묻는다 (아무나 못 쓰게).
// - 비밀번호는 저장하지 않고 scrypt 해시(+ 소금)만 설정에 둔다.
// - 잠겨 있는 동안은 앱 본체가 화면 요청(보내기·설정·대화 기록·승인)을 거절한다(화면만 가리는 게 아님).
// - 휴대폰 웹 화면은 기기 연결 코드로 따로 지키므로 이 잠금과 상관없이 쓴다.
'use strict';

const crypto = require('node:crypto');

const MIN_LEN = 4;
const MAX_FAILS = 5;
const COOLDOWN_MS = 30 * 1000;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, lock) {
  if (!lock || !/^[a-f0-9]{32}$/.test(String(lock.salt)) || !/^[a-f0-9]{64}$/.test(String(lock.hash))) return false;
  const got = Buffer.from(hashPassword(password, lock.salt).hash, 'hex');
  return crypto.timingSafeEqual(got, Buffer.from(lock.hash, 'hex'));
}

/** 설정 값 정리: 비밀번호가 없으면 켤 수 없다 */
function normalizeLock(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const has = /^[a-f0-9]{32}$/.test(String(r.salt)) && /^[a-f0-9]{64}$/.test(String(r.hash));
  return { enabled: has && r.enabled === true, salt: has ? r.salt : '', hash: has ? r.hash : '' };
}

function checkNewPassword(pw) {
  const p = String(pw || '');
  if (p.length < MIN_LEN) return `비밀번호는 ${MIN_LEN}자 이상으로 정해 주세요`;
  if (p.length > 64) return '비밀번호가 너무 깁니다';
  return '';
}

/** 틀린 횟수 세기: 5번 틀리면 30초 기다리게 */
class Attempts {
  constructor(now = () => Date.now()) {
    this.now = now;
    this.fails = 0;
    this.until = 0;
  }
  waitMs() {
    return Math.max(0, this.until - this.now());
  }
  fail() {
    this.fails += 1;
    if (this.fails >= MAX_FAILS) {
      this.until = this.now() + COOLDOWN_MS;
      this.fails = 0;
    }
  }
  reset() {
    this.fails = 0;
    this.until = 0;
  }
}

module.exports = { hashPassword, verifyPassword, normalizeLock, checkNewPassword, Attempts, MIN_LEN };
