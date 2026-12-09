// 앱 본체와 MCP 서버(office-mcp.cjs)를 잇는 로컬 HTTP 다리.
// 127.0.0.1에서만 듣고, 실행마다 바뀌는 토큰이 맞는 요청만 받는다.
'use strict';

const http = require('node:http');
const crypto = require('node:crypto');

const MAX_BODY = 256 * 1024;

function startBridge(routes) {
  const token = crypto.randomBytes(24).toString('hex');
  const server = http.createServer((req, res) => {
    const reply = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    };
    const given = Buffer.from(String(req.headers['x-office-token'] || ''));
    const expected = Buffer.from(token);
    if (req.method !== 'POST' || given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return reply(403, { error: '허용되지 않은 요청' });
    }
    const handler = routes[req.url];
    if (!handler) return reply(404, { error: '없는 경로' });
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) req.destroy();
      else chunks.push(c);
    });
    req.on('end', async () => {
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch {
        return reply(400, { error: '잘못된 요청' });
      }
      try {
        reply(200, await handler(body));
      } catch (err) {
        reply(500, { error: err.message });
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, token, close: () => server.close() });
    });
  });
}

module.exports = { startBridge };
