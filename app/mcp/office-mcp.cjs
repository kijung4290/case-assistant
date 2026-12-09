// 사례관리 비서실 앱이 Claude Code에 붙여 주는 MCP 서버 (stdio, 줄 단위 JSON-RPC).
// 도구를 실제로 실행하지 않고, 앱 본체(electron main)의 로컬 다리(bridge)로 넘긴다.
//  - approve      : Claude Code의 권한 확인을 앱 화면의 [허용]/[거절] 창으로 받는다
//  - perf_*       : 실적 입력 웹앱을 조작한다 (승인 없이 바로 저장, 저장 내역은 앱 화면에 남김)
'use strict';

const http = require('node:http');
const readline = require('node:readline');

const BRIDGE_URL = process.env.OFFICE_BRIDGE_URL || '';
const BRIDGE_TOKEN = process.env.OFFICE_BRIDGE_TOKEN || '';

const RECORD_SCHEMA = {
  type: 'object',
  properties: {
    participant: { type: 'string', description: '대상자 이름 (대상자 명단에 등록된 이름 그대로)' },
    date: { type: 'string', description: '활동 날짜 YYYY-MM-DD' },
    gender: { type: 'string', description: '남성 또는 여성' },
    care: { type: 'string', description: '보호구분. perf_options의 care 목록 값 그대로' },
    work: { type: 'string', description: '업무구분. perf_options의 work 목록 값 그대로' },
    manager: { type: 'string', description: '담당자. perf_options의 manager 목록 값 그대로' },
    counselingType: { type: 'string', description: '대면 또는 비대면' },
    notes: { type: 'string', description: '비고(활동 내용). 사용자가 말한 내용만' },
  },
  required: ['participant', 'date', 'gender'],
};

const TOOLS = [
  {
    name: 'approve',
    description: '권한 확인용(Claude Code가 자동으로 부름). 직접 부르지 않는다.',
    inputSchema: {
      type: 'object',
      properties: { tool_name: { type: 'string' }, input: { type: 'object' }, tool_use_id: { type: 'string' } },
      required: ['tool_name', 'input'],
    },
    route: '/approve',
  },
  {
    name: 'perf_open',
    description: '실적 입력 웹앱을 크롬으로 열고 실적 입력 탭을 준비한다. 로그인이 필요하면 그렇다고 알려 준다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/perf/open',
  },
  {
    name: 'perf_options',
    description: '실적 입력 화면의 선택 목록(성별·보호구분·업무구분·담당자·상담 유형)을 읽는다. 칸을 채우기 전에 반드시 먼저 부른다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/perf/options',
  },
  {
    name: 'perf_fill',
    description: '실적 한 건을 입력 화면 칸에 채운다. 저장하지 않는다. 선택 칸은 perf_options 값과 정확히 같아야 한다.',
    inputSchema: RECORD_SCHEMA,
    route: '/perf/fill',
  },
  {
    name: 'perf_save',
    description: '방금 perf_fill로 채운 실적 한 건을 바로 저장한다(따로 묻지 않음). 채운 뒤 화면 값이 바뀌었으면 저장하지 않는다. 저장한 내역은 앱 화면에 남아 사용자가 나중에 시트에서 고친다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/perf/save',
  },
];

function callBridge(route, body) {
  return new Promise((resolve, reject) => {
    if (!BRIDGE_URL) return reject(new Error('앱과 연결되어 있지 않습니다 (사례관리 비서실 앱에서만 쓸 수 있는 도구)'));
    const data = Buffer.from(JSON.stringify(body || {}), 'utf8');
    const req = http.request(BRIDGE_URL + route, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': data.length, 'x-office-token': BRIDGE_TOKEN },
      timeout: 15 * 60 * 1000, // 사람의 승인을 기다릴 수 있다
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (res.statusCode !== 200) reject(new Error(parsed.error || `앱 응답 ${res.statusCode}`));
          else resolve(parsed);
        } catch (err) {
          reject(new Error('앱 응답을 읽지 못했습니다'));
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('앱 응답 시간 초과')));
    req.on('error', reject);
    req.end(data);
  });
}

async function callTool(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { content: [{ type: 'text', text: `없는 도구: ${name}` }], isError: true };
  try {
    const result = await callBridge(tool.route, args);
    // approve는 Claude Code가 정한 모양({behavior, ...})의 JSON 글자로 돌려줘야 한다
    const text = name === 'approve' ? JSON.stringify(result) : (typeof result.text === 'string' ? result.text : JSON.stringify(result, null, 2));
    return { content: [{ type: 'text', text }], isError: name !== 'approve' && result.ok === false };
  } catch (err) {
    if (name === 'approve') {
      // 앱과 연결이 끊기면 허용하지 않는다 (fail-closed)
      return { content: [{ type: 'text', text: JSON.stringify({ behavior: 'deny', message: `승인 창을 띄우지 못했습니다: ${err.message}` }) }] };
    }
    return { content: [{ type: 'text', text: err.message }], isError: true };
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

async function handle(msg) {
  const { id, method, params } = msg;
  if (id === undefined || id === null) return; // 알림은 답하지 않는다
  try {
    if (method === 'initialize') {
      send({ jsonrpc: '2.0', id, result: {
        protocolVersion: (params && params.protocolVersion) || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'office', version: '0.1.0' },
      } });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } });
    } else if (method === 'tools/call') {
      send({ jsonrpc: '2.0', id, result: await callTool(params.name, params.arguments || {}) });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `지원하지 않는 요청: ${method}` } });
    }
  } catch (err) {
    send({ jsonrpc: '2.0', id, error: { code: -32603, message: err.message } });
  }
}

if (require.main === module) {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    handle(msg);
  });
}

module.exports = { TOOLS, handle, callTool };
