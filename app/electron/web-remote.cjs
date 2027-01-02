// 휴대폰·다른 기기에서 쓰는 웹 화면 (Tailscale 전용).
// - 이 PC의 Tailscale 주소(100.x)에만 문을 연다. 일반 인터넷·같은 와이파이에서는 보이지 않는다.
// - 처음 쓰는 기기는 PC 설정 화면에 뜬 6자리 코드를 넣어야 한다. 통과하면 기기별 열쇠(쿠키)를 준다.
// - 승인한 휴대폰·태블릿은 Tailscale 기기 번호도 기억한다. 브라우저가 쿠키를 잃어도 코드를 다시 묻지 않는다.
// - 화면은 앱 창과 같은 renderer 파일을 그대로 보내고, window.office만 웹용(web-office.js)으로 바꾼다.
// - 실제 일(Claude 실행·브라우저 조작·비밀번호)은 모두 PC 안에서 하고, 웹으로는 대화 글과 승인 답만 오간다.
// - Tailscale 인증서를 받을 수 있으면 https로 연다(휴대폰 마이크는 https에서만 됨). 못 받으면 예전처럼 http.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');

const COOKIE = 'office_remote';
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_FAILS = 5;
const BODY_MAX = 40 * 1024 * 1024; // 사진 9장(휴대폰에서 줄여 보냄)
const MAX_DEVICES = 10;
const NODE_TTL_MS = 60 * 1000; // Tailscale에 물어본 기기 번호를 기억하는 시간
const CERT_REFRESH_MS = 24 * 3600e3; // 하루에 한 번 인증서를 다시 받아 본다 (만료가 가까우면 Tailscale이 새로 발급)

// 웹으로 내보내는 파일 (이 목록 밖은 보내지 않는다)
const STATIC = {
  'style.css': 'text/css; charset=utf-8',
  'web.css': 'text/css; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'sprites.js': 'text/javascript; charset=utf-8',
  'help-render.js': 'text/javascript; charset=utf-8',
  'md-render.js': 'text/javascript; charset=utf-8',
  'web-office.js': 'text/javascript; charset=utf-8',
  'tabs.js': 'text/javascript; charset=utf-8',
  'voice.js': 'text/javascript; charset=utf-8', // 휴대폰에서는 음성 모드가 꺼진 것으로 보여 마이크 버튼이 숨는다
  'pair.js': 'text/javascript; charset=utf-8',
  'clay-theme.css': 'text/css; charset=utf-8',
  'fonts/PretendardVariable.woff2': 'font/woff2',
};

// ── 주소 확인 (테스트 가능한 순수 함수) ───────────────────────────────
/** Tailscale 주소인지 (IPv4 100.64.0.0/10, IPv6 fd7a:115c:a1e0::/48) */
function isTailscaleAddress(addr) {
  const a = String(addr || '').replace(/^::ffff:/i, '');
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (m) return Number(m[1]) === 100 && Number(m[2]) >= 64 && Number(m[2]) <= 127;
  return /^fd7a:115c:a1e0:/i.test(a);
}

/** 이 PC의 Tailscale IPv4 주소 (없으면 null) */
function tailscaleIp(interfaces = os.networkInterfaces()) {
  for (const list of Object.values(interfaces)) {
    for (const i of list || []) {
      if (i.family === 'IPv4' && !i.internal && isTailscaleAddress(i.address)) return i.address;
    }
  }
  return null;
}

/** Host 머리글 검사: 이 PC의 Tailscale IP나 *.ts.net 이름으로 들어온 요청만 (다른 사이트가 주소를 흉내 내지 못하게) */
function allowedHost(hostHeader, ip, dnsName) {
  const host = String(hostHeader || '').toLowerCase().replace(/:\d+$/, '');
  if (!host) return false;
  if (host === ip) return true;
  if (dnsName && host === dnsName.toLowerCase()) return true;
  if (dnsName && host === dnsName.toLowerCase().split('.')[0]) return true; // MagicDNS 짧은 이름
  return false;
}

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // 다른 서비스가 심은 잘못된 쿠키는 무시
    }
  }
  return out;
}

/** 앱 창 index.html을 웹용으로: 휴대폰 화면 맞춤, web.css·web-office.js 추가 */
function webIndex(html) {
  return html
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">')
    .replace('<link rel="stylesheet" href="style.css">', '<link rel="stylesheet" href="style.css">\n  <link rel="stylesheet" href="web.css">')
    .replace('<script src="sprites.js"></script>', '<script src="web-office.js"></script>\n  <script src="sprites.js"></script>');
}

const tailscaleExe = () => ['C:\\Program Files\\Tailscale\\tailscale.exe', 'tailscale'].find((p) => p === 'tailscale' || fs.existsSync(p));

/** `tailscale cert` 표준 출력(인증서 묶음 + 개인 키)을 나눈다. 키는 파일로 쓰지 않고 메모리에만 둔다 */
function splitPem(text) {
  const str = String(text || '');
  const certs = str.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || [];
  const key = (str.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/) || [])[0];
  return certs.length && key ? { cert: `${certs.join('\n')}\n`, key: `${key}\n` } : null;
}

/** 이 PC 이름(*.ts.net)의 인증서를 받는다. 못 받으면 { error } */
function tailscaleCert(dnsName) {
  if (!/^[a-z0-9-]+\.[a-z0-9-]+\.ts\.net$/i.test(String(dnsName || ''))) return Promise.resolve({ error: 'MagicDNS 이름이 없습니다' });
  return new Promise((resolve) => {
    execFile(tailscaleExe(), ['cert', '--cert-file', '-', '--key-file', '-', dnsName], { windowsHide: true, timeout: 60000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      const pem = splitPem(stdout);
      if (pem) return resolve(pem);
      resolve({ error: String(stderr || (err && err.message) || '인증서를 받지 못했습니다').trim().split(/\r?\n/)[0].slice(0, 200) });
    });
  });
}

function tailscaleDnsName() {
  const exe = tailscaleExe();
  return new Promise((resolve) => {
    execFile(exe, ['status', '--json'], { windowsHide: true, timeout: 5000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) return resolve('');
      try {
        resolve(String(JSON.parse(stdout).Self.DNSName || '').replace(/\.$/, ''));
      } catch {
        resolve('');
      }
    });
  });
}

/**
 * `tailscale whois --json` 답에서 휴대폰·태블릿의 기기 번호만 꺼낸다. 아니면 null.
 * 컴퓨터는 여러 사람·프로그램이 함께 쓸 수 있어 지금처럼 쿠키로만 확인한다.
 */
function phoneNode(info) {
  const n = info && info.Node;
  if (!n || !/^[A-Za-z0-9]{1,64}$/.test(String(n.StableID || ''))) return null;
  if (!['ios', 'android'].includes(String((n.Hostinfo && n.Hostinfo.OS) || '').toLowerCase())) return null;
  // 다른 기기의 통로(서브넷·출구)로 쓰는 기기는 그 뒤에 누가 있는지 알 수 없다
  const own = new Set(n.Addresses || []);
  return own.size && (n.AllowedIPs || []).every((a) => own.has(a)) ? n.StableID : null;
}

/** 이 Tailscale 주소를 쓰는 휴대폰의 기기 번호 (휴대폰이 아니거나 모르는 주소면 null, 물어보지 못했으면 오류) */
function tailscaleNode(addr) {
  return new Promise((resolve, reject) => {
    execFile(tailscaleExe(), ['whois', '--json', addr], { windowsHide: true, timeout: 5000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return err.code === 'ENOENT' || /not found/i.test(String(stderr)) ? resolve(null) : reject(err);
      try {
        resolve(phoneNode(JSON.parse(stdout)));
      } catch (e) {
        reject(e);
      }
    });
  });
}

/** 기기가 너무 많으면 가장 오래 안 쓴 것부터 뺀다 */
function keepRecent(list, max = MAX_DEVICES) {
  const byUse = [...list].sort((a, b) => String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')));
  const keep = new Set(byUse.slice(0, max));
  return list.filter((d) => keep.has(d));
}

class WebRemote {
  /**
   * @param {{ rendererDir: string, getDevices: () => Array, saveDevices: (list) => void,
   *           history: () => object, call: (method: string, args: any) => Promise<any>, onChange?: () => void,
   *           whois?: (addr: string) => Promise<string|null> }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.server = null;
    this.ip = null;
    this.dnsName = '';
    this.port = 0;
    this.clients = new Set();
    this.code = null; // { value, expires, fails }
    this.ping = null;
    this.secure = false; // https로 열었는지
    this.tlsError = ''; // https로 못 연 까닭 (화면에 보여 줌)
    this.certTimer = null;
    this.turn = 0; // 켜기·끄기 순번. 여는 데 오래 걸리는 동안 꺼졌으면 열지 않는다
    this.opening = 0; // 여는 중인 포트
    this.certTried = 0;
    this.nodes = new Map(); // Tailscale 주소 → { until, id: Promise<기기 번호|null> }
  }

  /** http로 열렸고 쓰는 기기가 없을 때 몇 분마다 인증서를 다시 받아 본다. 받을 수 있으면 true (부르는 쪽이 다시 연다) */
  async canUpgrade(every = 5 * 60 * 1000) {
    if (!this.server || this.secure || this.clients.size || Date.now() - this.certTried < every) return false;
    this.certTried = Date.now();
    const name = await tailscaleDnsName();
    return !!name && !(await tailscaleCert(name)).error;
  }

  running() {
    return !!this.server;
  }

  urls() {
    if (!this.server) return [];
    // https 인증서는 *.ts.net 이름에만 맞으므로 https일 때는 그 주소 하나만 알려 준다
    if (this.secure) return [`https://${this.dnsName}:${this.port}`];
    const list = [];
    if (this.dnsName) list.push(`http://${this.dnsName}:${this.port}`);
    list.push(`http://${this.ip}:${this.port}`);
    return list;
  }

  async start(port) {
    const stopped = this.stop();
    const { turn } = this; // 기다리기 전에 잡아야 그사이 끈 것을 알 수 있다
    this.opening = port;
    try {
      await stopped;
      return await this.open(port, () => turn !== this.turn);
    } finally {
      if (turn === this.turn) this.opening = 0;
    }
  }

  async open(port, cancelled) {
    const gone = { ok: false, cancelled: true, text: '여는 동안 설정이 바뀌어 열지 않았습니다.' };
    if (cancelled()) return gone;
    const ip = tailscaleIp();
    if (!ip) return { ok: false, text: 'Tailscale 주소를 찾지 못했습니다. 이 PC에서 Tailscale이 켜져 있는지 확인해 주세요.' };
    this.ip = ip;
    this.port = port;
    const dnsName = await tailscaleDnsName();
    if (cancelled()) return gone;
    this.dnsName = dnsName;
    const handler = (req, res) => this.handle(req, res).catch((err) => this.send(res, 500, { error: err.message }));
    const tls = await tailscaleCert(this.dnsName);
    if (cancelled()) return gone;
    this.certTried = Date.now();
    this.secure = !tls.error;
    this.tlsError = tls.error || '';
    const server = this.secure ? https.createServer({ cert: tls.cert, key: tls.key }, handler) : http.createServer(handler);
    server.requestTimeout = 120000;
    // 끌 때 모두 닫으려고 직접 센다. https에서 암호화 악수를 마치지 않은 연결(브라우저가 미리 열어 둔 것)은 closeAllConnections가 모른다
    const sockets = new Set();
    server.on('connection', (s) => {
      sockets.add(s);
      s.once('close', () => sockets.delete(s));
    });
    server.closeNow = () => new Promise((r) => {
      server.close(() => r());
      for (const s of sockets) s.destroy();
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, ip, resolve); // Tailscale 주소에만 연다
    }).catch((err) => {
      throw new Error(err.code === 'EADDRINUSE' ? `포트 ${port}를 다른 프로그램이 쓰고 있습니다. 설정에서 포트를 바꿔 주세요.` : err.message);
    });
    if (cancelled()) {
      await server.closeNow();
      return gone;
    }
    this.server = server;
    this.ping = setInterval(() => this.broadcastRaw(': ping\n\n'), 25000);
    if (this.secure) {
      // 열어 둔 채로 인증서만 바꾼다 (연결된 휴대폰이 끊기지 않게)
      this.certTimer = setInterval(async () => {
        const next = await tailscaleCert(this.dnsName);
        if (!next.error && this.server && this.server.setSecureContext) this.server.setSecureContext({ cert: next.cert, key: next.key });
      }, CERT_REFRESH_MS);
    }
    return {
      ok: true,
      text: this.secure ? '휴대폰 웹 화면을 https로 열었습니다.' : `휴대폰 웹 화면을 열었습니다 (https 아님: ${this.tlsError}. 휴대폰 음성은 쓸 수 없습니다).`,
      urls: this.urls(),
      secure: this.secure,
    };
  }

  async stop() {
    this.turn += 1;
    this.opening = 0;
    clearInterval(this.ping);
    clearInterval(this.certTimer);
    this.certTimer = null;
    this.code = null; // 끊고 다시 열면 예전 코드는 못 쓴다
    for (const c of this.clients) c.res.end();
    this.clients.clear();
    const { server } = this;
    this.server = null;
    if (server) await server.closeNow();
  }

  /** 새 연결 코드 (10분, 틀리면 5번까지) */
  newCode() {
    const value = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    this.code = { value, expires: Date.now() + CODE_TTL_MS, fails: 0 };
    return { code: value, expires: this.code.expires };
  }

  broadcast(channel, payload) {
    this.broadcastRaw(`data: ${JSON.stringify({ channel, payload })}\n\n`);
  }

  broadcastRaw(text) {
    // 보낼 때마다 그 기기가 아직 연결돼 있는지 본다 (PC에서 끊은 기기에는 보내지 않고 닫는다)
    const ids = new Set(this.opts.getDevices().map((d) => d.id));
    for (const c of [...this.clients]) {
      if (!ids.has(c.deviceId)) {
        c.res.end();
        this.clients.delete(c);
      } else c.res.write(text);
    }
  }

  /** 한 기기의 열린 연결 닫기 */
  dropDevice(id) {
    for (const c of [...this.clients]) {
      if (c.deviceId === id) {
        c.res.end();
        this.clients.delete(c);
      }
    }
  }

  /** 지금 Tailscale 주소가 연 주소와 같은지 (바뀌었으면 다시 열어야 함) */
  currentIpMatches() {
    return tailscaleIp() === this.ip;
  }

  // ── 요청 처리 ──────────────────────────────────────────────────
  send(res, status, body, headers = {}) {
    const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
    res.writeHead(status, {
      'content-type': isJson ? 'application/json; charset=utf-8' : headers['content-type'] || 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      ...headers,
    });
    res.end(isJson ? JSON.stringify(body) : body);
  }

  /** 이 주소를 쓰는 휴대폰의 Tailscale 기기 번호. 물어보지 못했으면 오류 (아닌 것과 모르는 것을 나눈다) */
  node(addr) {
    const key = String(addr || '').replace(/^::ffff:/i, '');
    const known = this.nodes.get(key);
    if (known && Date.now() < known.until) return known.id;
    const entry = { until: Date.now() + NODE_TTL_MS, id: (this.opts.whois || tailscaleNode)(key) };
    this.nodes.set(key, entry);
    entry.id.catch(() => { entry.until = Date.now() + 2000; }); // 실패는 오래 기억하지 않는다
    return entry.id;
  }

  /** 승인된 기기: 쿠키가 맞거나, 쿠키는 없어도 코드로 승인했던 그 휴대폰. 없으면 null */
  async device(req) {
    const devices = this.opts.getDevices();
    const token = parseCookies(req.headers.cookie)[COOKIE];
    const hash = /^[a-f0-9]{64}$/.test(token || '') ? sha256(token) : '';
    const dev = hash && devices.find((d) => d.hash === hash);
    if (dev) {
      if (!dev.node) this.learn(dev.id, req.socket.remoteAddress).catch(() => {});
      return dev;
    }
    if (!devices.some((d) => d.node)) return null;
    const node = await this.node(req.socket.remoteAddress);
    return (node && this.opts.getDevices().find((d) => d.node === node)) || null; // 묻는 사이 PC에서 끊었을 수 있어 다시 읽는다
  }

  /** 예전에 코드로 승인한 휴대폰의 기기 번호를 기억한다. 같은 휴대폰이 여러 번 등록돼 있으면 하나로 합친다 */
  async learn(id, addr) {
    const node = await this.node(addr);
    const list = this.opts.getDevices();
    if (!node || !list.some((d) => d.id === id && !d.node)) return;
    this.opts.saveDevices(list.filter((d) => d.id === id || d.node !== node).map((d) => (d.id === id ? { ...d, node } : d)));
  }

  /** 열쇠 쿠키. Lax: 메신저·메모의 링크로 열어도 보내진다 (다른 사이트가 몰래 부르는 것은 handle이 막는다) */
  cookie(token, maxAge = 31536000) {
    return { 'set-cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${this.secure ? '; Secure' : ''}` };
  }

  /** 화면을 열 때마다 쿠키 기한을 1년으로 다시 늘린다 */
  renewed(req, dev) {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    return token && sha256(token) === dev.hash ? this.cookie(token) : {};
  }

  readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > BODY_MAX) {
          reject(new Error('보낸 내용이 너무 큽니다'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch {
          reject(new Error('잘못된 요청'));
        }
      });
      req.on('error', reject);
    });
  }

  async handle(req, res) {
    // 1) Tailscale 기기에서, 2) 이 PC 이름으로 들어온 요청만
    if (!isTailscaleAddress(req.socket.remoteAddress)) return this.send(res, 403, { error: 'Tailscale 기기에서만 열 수 있습니다' });
    if (!allowedHost(req.headers.host, this.ip, this.dnsName)) return this.send(res, 403, { error: '잘못된 주소' });
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const isPost = req.method === 'POST';
    // 다른 사이트가 몰래 보내는 요청 막기: POST는 우리 화면만 붙이는 머리글이 있어야 한다
    if (isPost && req.headers['x-office'] !== '1') return this.send(res, 403, { error: '잘못된 요청' });

    // 같은 PC의 다른 포트나 다른 사이트에서 부르는 GET도 막는다 (주소창에 직접 넣은 것은 none)
    if (p.startsWith('/api/') && ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) return this.send(res, 403, { error: '잘못된 요청' });

    if (p === '/api/pair' && isPost) return this.pair(req, res);
    let unsure = false; // 승인된 기기인지 물어보지 못함: 끊긴 것(401)으로 알리면 휴대폰이 코드 화면으로 가 버린다
    const dev = await this.device(req).catch(() => {
      unsure = true;
      return null;
    });
    const refuse = () => (unsure ? this.send(res, 503, { error: '휴대폰을 확인하지 못했습니다. 잠시 뒤 다시 해 주세요' }) : this.send(res, 401, { error: '연결 코드가 필요합니다' }));

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      if (!dev) return this.sendFile(res, 'pair.html', 'text/html; charset=utf-8');
      const html = webIndex(fs.readFileSync(path.join(this.opts.rendererDir, 'index.html'), 'utf8'));
      return this.send(res, 200, html, { 'content-type': 'text/html; charset=utf-8', ...this.renewed(req, dev) });
    }
    if (req.method === 'GET' && Object.hasOwn(STATIC, p.slice(1))) return this.sendFile(res, p.slice(1), STATIC[p.slice(1)]);
    if (p === '/favicon.ico') return this.send(res, 204, '');

    // 비서톡 화면: 승인된 기기에만 보낸다 (승인 전이면 코드 화면으로)
    if (req.method === 'GET' && p.startsWith('/talk/')) {
      const item = this.opts.talkFile ? this.opts.talkFile(p.slice(6)) : null;
      if (!item) return this.send(res, 404, { error: '없는 주소' });
      if (!dev) return item.type.startsWith('text/html') ? this.send(res, 302, '', { location: '/' }) : refuse();
      if (p === '/talk/') return this.send(res, 302, '', { location: '/talk/dist/' });
      return this.send(res, 200, fs.readFileSync(item.file), { 'content-type': item.type, ...(/\.(?:woff2|png)$/.test(item.file) ? { 'cache-control': 'private, max-age=86400' } : {}) });
    }

    if (!p.startsWith('/api/')) return this.send(res, 404, { error: '없는 주소' });
    if (!dev) return refuse();
    this.touch(dev);

    if (p === '/api/paired' && req.method === 'GET') return this.send(res, 200, { ok: true }); // 코드 화면이 묻는다: 이미 승인한 기기인지
    if (p === '/api/events' && req.method === 'GET') return this.events(req, res, dev.id);
    if (p === '/api/history' && req.method === 'GET') return this.send(res, 200, this.opts.history());
    // 작성한 문서 내려받기 (output 폴더의 문서만 — 검사는 앱 본체 readDocument가 한다)
    if (p === '/api/file' && req.method === 'GET') {
      const doc = this.opts.readDocument ? this.opts.readDocument(url.searchParams.get('name')) : null;
      if (!doc) return this.send(res, 404, { error: '그 문서를 찾지 못했습니다' });
      const ascii = doc.name.replace(/[^\w.-]/g, '_');
      return this.send(res, 200, doc.data, {
        'content-type': 'application/octet-stream',
        'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
      });
    }
    if (p === '/api/logout' && isPost) {
      this.opts.saveDevices(this.opts.getDevices().filter((d) => d.id !== dev.id));
      this.dropDevice(dev.id);
      return this.send(res, 200, { ok: true }, this.cookie('', 0));
    }
    if (p === '/api/call' && isPost) {
      const body = await this.readBody(req);
      try {
        const result = await this.opts.call(String(body.method || ''), body.args);
        return this.send(res, 200, { ok: true, result: result === undefined ? null : result });
      } catch (err) {
        return this.send(res, 200, { ok: false, error: err.message });
      }
    }
    return this.send(res, 404, { error: '없는 주소' });
  }

  sendFile(res, name, type) {
    const file = path.join(this.opts.rendererDir, name);
    return this.send(res, 200, fs.readFileSync(file), { 'content-type': type });
  }

  async pair(req, res) {
    const body = await this.readBody(req);
    const c = this.code;
    if (!c || Date.now() > c.expires) return this.send(res, 401, { error: 'PC에서 연결 코드를 먼저 만들어 주세요 (설정 → 휴대폰 연결)' });
    if (c.fails >= CODE_MAX_FAILS) return this.send(res, 401, { error: '코드를 여러 번 틀렸습니다. PC에서 새 코드를 만들어 주세요' });
    const given = String(body.code || '').replace(/\D/g, '');
    const ok = given.length === 6 && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(c.value));
    if (!ok) {
      c.fails += 1;
      return this.send(res, 401, { error: `코드가 맞지 않습니다 (${CODE_MAX_FAILS - c.fails}번 남음)` });
    }
    this.code = null; // 한 번 쓰면 끝
    const token = crypto.randomBytes(32).toString('hex');
    const name = String(body.name || '').replace(/[^\w가-힣 .()/-]/g, '').slice(0, 40) || '기기';
    const node = await this.node(req.socket.remoteAddress).catch(() => null); // 모르면 다음에 열 때 기억한다
    const now = new Date().toISOString();
    const others = this.opts.getDevices().filter((d) => !node || d.node !== node); // 같은 휴대폰은 한 줄만
    this.opts.saveDevices(keepRecent([...others, { id: crypto.randomUUID(), name, hash: sha256(token), created: now, lastSeen: now, ...(node ? { node } : {}) }]));
    if (this.opts.onChange) this.opts.onChange();
    return this.send(res, 200, { ok: true }, this.cookie(token));
  }

  touch(dev) {
    // 마지막 접속 시각은 10분에 한 번만 저장
    if (Date.now() - Date.parse(dev.lastSeen || 0) < 10 * 60 * 1000) return;
    this.opts.saveDevices(this.opts.getDevices().map((d) => (d.id === dev.id ? { ...d, lastSeen: new Date().toISOString() } : d)));
  }

  events(req, res, deviceId) {
    if (res.destroyed) return; // 확인하는 사이 휴대폰이 끊음
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-content-type-options': 'nosniff',
    });
    res.write(': hello\n\n');
    const client = { res, deviceId };
    this.clients.add(client);
    res.on('close', () => this.clients.delete(client));
  }
}

module.exports = { WebRemote, isTailscaleAddress, tailscaleIp, allowedHost, webIndex, parseCookies, sha256, splitPem, phoneNode, keepRecent };
