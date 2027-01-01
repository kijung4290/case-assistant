// 대화 기록 (ChatGPT 채팅 목록처럼): 대화마다 화면에 보인 내용을 이 PC에만 암호화해 둔다.
// - 실명·상담 내용이 들어갈 수 있어 Windows 보호(Electron safeStorage, DPAPI)로 암호화해 저장한다.
// - 목록(제목·시각)도 암호화한 색인 파일에 둔다. 지우면 파일째 지운다.
// - 설정 → 대화 기록에서 '지우기'로 두면 이 저장소를 쓰지 않는다(예전처럼 새 대화·종료 때 지움).
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const MAX_CHATS = 200;
const TITLE_MAX = 40;

/** 대화 제목: 첫 요청 글 첫 줄 (사진 표시·지침 줄은 뺌) */
function titleFrom(text) {
  const line = String(text || '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/^📎 사진 \d+장$/.test(l)) || '';
  const t = line.replace(/\s+/g, ' ');
  return t.length > TITLE_MAX ? `${t.slice(0, TITLE_MAX)}…` : t || '새 대화';
}

class ChatStore {
  /**
   * @param {{ dir: string, encrypt: (s: string) => Buffer, decrypt: (b: Buffer) => string }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.index = null; // [{ id, title, createdAt, updatedAt }]
  }

  file(id) {
    if (!/^[a-f0-9-]{36}$/.test(String(id))) throw new Error('잘못된 대화');
    return path.join(this.opts.dir, `chat-${id}.bin`);
  }

  indexFile() {
    return path.join(this.opts.dir, 'index.bin');
  }

  readJson(file) {
    try {
      return JSON.parse(this.opts.decrypt(fs.readFileSync(file)));
    } catch {
      return null;
    }
  }

  writeJson(file, value) {
    fs.mkdirSync(this.opts.dir, { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, this.opts.encrypt(JSON.stringify(value)));
    fs.renameSync(tmp, file); // 쓰다가 꺼져도 예전 파일이 깨지지 않게
  }

  chatFiles() {
    try {
      return fs.readdirSync(this.opts.dir).filter((f) => /^chat-[a-f0-9-]{36}\.bin$/.test(f));
    } catch {
      return [];
    }
  }

  loadIndex() {
    if (!this.index) {
      const saved = this.readJson(this.indexFile());
      if (Array.isArray(saved)) {
        this.index = saved.filter((c) => c && /^[a-f0-9-]{36}$/.test(c.id));
      } else {
        // 색인이 없거나 못 읽으면 대화 파일에서 다시 만든다 (못 읽는 파일은 목록에서 빠지지만 '모두 지우기'로는 지워짐)
        this.index = [];
        const files = this.chatFiles();
        for (const f of files) {
          const rec = this.readJson(path.join(this.opts.dir, f));
          if (rec && rec.id) this.index.push({ id: rec.id, title: rec.title, agent: rec.agent || null, createdAt: rec.createdAt, updatedAt: rec.updatedAt });
        }
        // 파일은 있는데 하나도 못 읽었으면 잠깐의 암호화 오류일 수 있다. 이 상태의 목록으로 색인을 덮어쓰지 않는다
        this.unreadable = files.length > 0 && !this.index.length;
      }
    }
    return this.index;
  }

  saveIndex() {
    if (this.unreadable) {
      fs.rmSync(this.indexFile(), { force: true }); // 다음에 켤 때 대화 파일에서 다시 만든다 (그사이 만든 대화까지)
      return;
    }
    this.writeJson(this.indexFile(), this.index);
  }

  /** 최근 순 목록 */
  list() {
    return [...this.loadIndex()].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  create(title, extra = {}) {
    const now = new Date().toISOString();
    return { id: crypto.randomUUID(), title: titleFrom(title), createdAt: now, updatedAt: now, events: [], sessionIds: [], sessionId: null, providerKey: null, ...extra };
  }

  load(id) {
    const rec = this.readJson(this.file(id));
    return rec && rec.id === id ? rec : null;
  }

  save(rec) {
    rec.updatedAt = new Date().toISOString();
    this.writeJson(this.file(rec.id), rec);
    const idx = this.loadIndex();
    const entry = { id: rec.id, title: rec.title, agent: rec.agent || null, createdAt: rec.createdAt, updatedAt: rec.updatedAt };
    const i = idx.findIndex((c) => c.id === rec.id);
    if (i >= 0) idx[i] = entry;
    else idx.push(entry);
    // 너무 많으면 오래된 것부터 지운다 (지운 대화의 세션 ID를 돌려준다)
    const dropped = [];
    if (idx.length > MAX_CHATS) {
      const old = this.list().slice(MAX_CHATS);
      for (const c of old) dropped.push(...this.remove(c.id, { skipIndex: true }));
      this.index = idx.filter((c) => !old.some((o) => o.id === c.id));
    }
    this.saveIndex();
    return dropped;
  }

  /** 대화 하나 지우기 → 그 대화가 쓴 AI 세션 ID 목록 (AI 쪽 기록도 지우도록) */
  remove(id, { skipIndex = false } = {}) {
    const rec = this.readJson(this.file(id));
    try {
      fs.rmSync(this.file(id), { force: true });
    } catch {
      // 다음에
    }
    if (!skipIndex) {
      this.index = this.loadIndex().filter((c) => c.id !== id);
      this.saveIndex();
    }
    return rec && Array.isArray(rec.sessionIds) ? rec.sessionIds : [];
  }

  removeAll() {
    const ids = [];
    // 색인에 없는 파일(못 읽는 파일 포함)까지 대화 파일은 모두 지운다
    for (const f of this.chatFiles()) {
      const file = path.join(this.opts.dir, f);
      const rec = this.readJson(file);
      if (rec && Array.isArray(rec.sessionIds)) ids.push(...rec.sessionIds);
      try {
        fs.rmSync(file, { force: true });
      } catch {
        // 다음에
      }
    }
    this.index = [];
    this.unreadable = false;
    this.saveIndex();
    return ids;
  }
}

module.exports = { ChatStore, titleFrom, MAX_CHATS };
