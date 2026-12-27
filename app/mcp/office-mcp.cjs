// 사례관리 비서실 앱이 Claude Code에 붙여 주는 MCP 서버 (stdio, 줄 단위 JSON-RPC).
// 도구를 실제로 실행하지 않고, 앱 본체(electron main)의 로컬 다리(bridge)로 넘긴다.
//  - approve      : Claude Code의 권한 확인을 앱 화면의 [허용]/[거절] 창으로 받는다
//  - perf_*       : 실적 입력 웹앱을 조작한다 (승인 없이 바로 저장, 저장 내역은 앱 화면에 남김)
//  - vehicle_*    : 차량일지 웹앱(로그인 없는 공개 폼)에 운행 한 건을 채우고 제출한다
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
    description: '방금 perf_fill로 채운 실적 한 건을 저장한다. 설정 → 승인 방식의 "실적 저장"(기본: 자동 허용)에 따라 바로 저장하거나 사용자 확인 창을 띄운다. 비서가 대화창에서 따로 묻지 않는다. 채운 뒤 화면 값이 바뀌었으면 저장하지 않는다. 저장한 내역은 앱 화면에 남아 사용자가 나중에 시트에서 고친다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/perf/save',
  },
  {
    name: 'vehicle_open',
    description: '차량일지(차량 운행 데이터 입력) 웹앱을 창 없는 크롬으로 연다. 로그인은 필요 없다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/vehicle/open',
  },
  {
    name: 'vehicle_options',
    description: '차량일지 화면의 차량 목록과 앱 설정의 기본 운전원·기본 차량을 읽는다. 칸을 채우기 전에 반드시 먼저 부른다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/vehicle/options',
  },
  {
    name: 'vehicle_fill',
    description: '운행 한 건을 차량일지 칸에 채운다. 제출하지 않는다. 차량은 vehicle_options 목록 값과 정확히 같아야 한다. 운전원·차량을 비우면 앱 설정의 기본값이 들어간다. 이전주행거리 칸은 늘 비워 둔다.',
    inputSchema: {
      type: 'object',
      properties: {
        vehicle: { type: 'string', description: '차량. vehicle_options의 vehicles 값 그대로 (예: "레이(3333)"). 비우면 설정의 기본 차량' },
        driver: { type: 'string', description: '운전원 이름. 비우면 설정의 기본 운전원' },
        purpose: { type: 'string', description: '용무 (예: "가정방문", "물품 전달"). 이용자 이름·연락처 금지' },
        destination: { type: 'string', description: '목적지 (예: "단구동", "원주시청"). 상세 주소(번지·호수)는 쓰지 않는다' },
        startTime: { type: 'string', description: '출발시간 YYYY-MM-DDTHH:MM' },
        endTime: { type: 'string', description: '도착시간 YYYY-MM-DDTHH:MM' },
        distance: { type: 'string', description: '주행거리 km. 사용자가 말한 정수 그대로' },
        special: { type: 'string', description: '특이사항 (없으면 비움)' },
      },
      required: ['purpose', 'destination', 'startTime', 'endTime', 'distance'],
    },
    route: '/vehicle/fill',
  },
  {
    name: 'vehicle_save',
    description: '방금 vehicle_fill로 채운 운행 한 건을 차량일지에 제출한다. 설정 → 승인 방식의 "차량일지 제출"(기본: 자동)을 따른다. 채운 뒤 화면 값이 바뀌었으면 제출하지 않는다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/vehicle/save',
  },
  {
    name: 'hope_status',
    description: '희망이음(사회복지시설정보시스템) 연결·로그인 상태를 확인한다. 포털에 로그인돼 있으면 인사·회계 화면을 연다. 로그인이 필요하면 크롬 창을 띄우고 사용자에게 알린다(로그인은 사람이 공동인증서·간편인증으로 직접 한다).',
    inputSchema: { type: 'object', properties: {} },
    route: '/hope/status',
  },
  {
    name: 'hope_wait_login',
    description: '사용자가 희망이음에 로그인할 때까지 기다린다(최대 waitSeconds초, 기본 300). 로그인되면 인사·회계 화면까지 연다.',
    inputSchema: { type: 'object', properties: { waitSeconds: { type: 'integer', description: '최대 대기 초 (10~600)' } } },
    route: '/hope/wait_login',
  },
  {
    name: 'hope_fill_vacation',
    description: '희망이음 [나의업무>근태신청>휴가신청]을 열고 [신규]로 휴가신청서를 채운다. 저장하지 않는다. 비상연락처·기본 직무대행자는 비워 두면 앱 설정값이 들어간다(전화번호를 직접 넣지 않는다).',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: '년차·오전·오후·병가·경조사·특별 (오전/오후 = 반가)' },
        startDate: { type: 'string', description: 'YYYY-MM-DD' },
        endDate: { type: 'string', description: 'YYYY-MM-DD (반가는 시작일과 같게, 비우면 시작일)' },
        startTime: { type: 'string', description: 'HH:MM (비우면 년차 09:00, 오전 09:00, 오후 14:00)' },
        endTime: { type: 'string', description: 'HH:MM (비우면 년차 18:00, 오전 14:00, 오후 18:00)' },
        reason: { type: 'string', description: '휴가 사유' },
        proxy: { type: 'string', description: '직무대행자 이름 (비우면 설정의 기본 직무대행자)' },
      },
      required: ['type', 'startDate', 'reason'],
    },
    route: '/hope/fill_vacation',
  },
  {
    name: 'hope_fill_trip',
    description: '희망이음 [나의업무>근태신청>출장신청]을 열고 [신규]로 출장신청서를 채운다(동행 직원 추가·공문 첨부 포함). 저장하지 않는다.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: '국내·시내·해외·기타' },
        startDate: { type: 'string', description: 'YYYY-MM-DD' },
        endDate: { type: 'string', description: 'YYYY-MM-DD (비우면 시작일)' },
        startTime: { type: 'string', description: 'HH:MM (비우면 09:00)' },
        endTime: { type: 'string', description: 'HH:MM (비우면 18:00)' },
        place: { type: 'string', description: '출장 장소' },
        purpose: { type: 'string', description: '출장 목적' },
        edu: { type: 'string', description: '교육·연수·세미나면 Y, 아니면 N' },
        remark: { type: 'string', description: '비고' },
        members: { type: 'array', items: { type: 'string' }, description: '동행 직원 이름들 (본인 제외)' },
        attachPath: { type: 'string', description: '첨부할 공문 파일의 절대 경로 (pdf·hwp·hwpx·jpg·png 등, 20MB 이하)' },
      },
      required: ['type', 'startDate', 'place', 'purpose'],
    },
    route: '/hope/fill_trip',
  },
  {
    name: 'hope_save',
    description: '방금 채운 희망이음 휴가·출장 신청서를 저장한다. 설정 → 승인 방식의 "희망이음 신청 저장"에 따라 바로 저장하거나 사용자 확인을 받는다. 희망이음이 띄운 알림 문구를 돌려준다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/hope/save',
  },
  {
    name: 'gallery_status',
    description: '복지관 홈페이지 관리자(포토갤러리) 연결·로그인 상태를 확인한다. 로그인 화면이면 앱이 저장한 계정으로 로그인해 보고, 안 되면 크롬 창을 띄워 사용자에게 로그인을 부탁한다(비밀번호를 묻거나 받지 않는다).',
    inputSchema: { type: 'object', properties: {} },
    route: '/gallery/status',
  },
  {
    name: 'gallery_wait_login',
    description: '사용자가 홈페이지 관리자에 로그인할 때까지 기다린다(최대 waitSeconds초, 기본 300).',
    inputSchema: { type: 'object', properties: { waitSeconds: { type: 'integer', description: '최대 대기 초 (10~600)' } } },
    route: '/gallery/wait_login',
  },
  {
    name: 'gallery_fill',
    description: '홈페이지 [자료실>포토갤러리] 글쓰기 화면을 열어 제목·본문·사진을 채운다. 등록하지 않는다. 제목이 [로 시작하지 않으면 앞에 [설정 팀명]을 붙인다. 사진은 대화 끝의 [첨부 사진 N장] 줄에 있는 경로를 그대로 넘긴다(1~9장).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '글 제목. 예: "김장나눔 진행" 또는 "[행복2팀] 김장나눔 진행"' },
        body: { type: 'string', description: '본문 평문. 줄마다 "1. 프로그램명 : …" 형식, 빈 줄은 문단 사이. 이용자 이름·연락처 금지' },
        photos: { type: 'array', items: { type: 'string' }, description: '[첨부 사진] 줄의 절대 경로들 (첨부 순서대로)' },
      },
      required: ['title', 'body', 'photos'],
    },
    route: '/gallery/fill',
  },
  {
    name: 'gallery_post',
    description: '방금 gallery_fill로 채운 포토갤러리 글을 등록한다. 설정 → 승인 방식의 "홈페이지 갤러리 등록"이 자동 허용이면 바로 등록하고, 확인 후 허용이면 사용자 확인 창을 띄운다. 비서가 대화창에서 따로 묻지 않는다. 등록되면 글 번호·공개 주소를 돌려주고, 앱이 첨부 사진 임시 폴더를 지운다.',
    inputSchema: { type: 'object', properties: {} },
    route: '/gallery/post',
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
