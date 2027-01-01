// Claude Code 말고 다른 엔진으로 비서를 돌린다.
// - Codex CLI: ChatGPT 구독 로그인(codex login) 또는 OpenAI API 키
// - Gemini CLI: Google 계정 로그인 또는 Gemini API 키
// 화면에는 Claude Code와 같은 사건(session·text·tool·tool_result·done)으로 바꿔 보낸다(AgentRun과 같은 모양).
// 이 엔진들은 .claude/skills·settings.json(허용·차단)·훅을 모르므로, 첫 요청 앞에 비서실 지침을 붙이고
// 저장·등록 같은 중요한 일의 승인은 앱 쪽 도구(perf_save·vehicle_save·hope_save·gallery_post)가 그대로 지킨다.
'use strict';

const { spawn, execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { toolLabel } = require('./stream-parser.cjs');

const NPM_GLOBAL = path.join(process.env.APPDATA || '', 'npm', 'node_modules');
const ENTRIES = {
  codex: path.join(NPM_GLOBAL, '@openai', 'codex', 'bin', 'codex.js'),
  gemini: path.join(NPM_GLOBAL, '@google', 'gemini-cli', 'bundle', 'gemini.js'),
};
const INSTALL = {
  codex: 'npm install -g @openai/codex 후 codex login (ChatGPT 계정)',
  gemini: 'npm install -g @google/gemini-cli 후 gemini 실행해 로그인',
};

let nodePath;
function findNode() {
  if (nodePath !== undefined) return nodePath;
  nodePath = null;
  try {
    const found = execFileSync('where', ['node.exe'], { encoding: 'utf8', windowsHide: true }).split(/\r?\n/).find(Boolean);
    if (found) nodePath = found.trim();
  } catch {
    // 없으면 Electron을 node처럼 쓴다
  }
  return nodePath;
}

/** 엔진 실행 파일 (없으면 null) */
function findEngine(engine) {
  const entry = ENTRIES[engine];
  return entry && fs.existsSync(entry) ? entry : null;
}

// ── 첫 요청 앞에 붙이는 비서실 지침 (테스트 가능한 순수 함수) ─────────────
function preamble(skills) {
  const list = (skills || []).map((s) => `- ${s.name} (${s.label}): .claude/skills/${s.name}/SKILL.md`).join('\n');
  return [
    '[사례관리 비서실 앱 지침 — 매 대화 첫 요청에만 붙음]',
    '- 지금 폴더는 사례관리 비서실이다. CLAUDE.md가 공통 규칙이다. 일을 시작하기 전에 CLAUDE.md를 읽고 그대로 지킨다(개인정보 규칙이 가장 중요).',
    '- 업무별 절차는 아래 SKILL.md에 있다. 요청에 맞는 파일을 먼저 읽고 그 절차대로 한다. 절차에 나오는 `mcp__office__perf_fill` 같은 이름은 지금 연결된 office 서버의 perf_fill 도구, `mcp__kordoc__…`는 kordoc 서버 도구를 말한다.',
    list,
    '- 구글 캘린더·구글 시트 도구는 이 연결에서 쓸 수 없다. 그런 요청이면 "Claude 구독 연결에서만 됩니다"라고 알린다.',
    '- inbox/ 의 상담 메모는 사용자가 요청한 것만 읽는다. config/·logs/·.claude/·scripts/·CLAUDE.md는 고치지 않는다. 인터넷 검색·외부 전송을 하지 않는다.',
    '- 답은 한국어 존댓말로 짧게.',
    '[요청]',
  ].join('\n');
}

// ── Codex ─────────────────────────────────────────────────────────
const tomlStr = (s) => JSON.stringify(String(s)); // TOML 기본 문자열은 JSON 문자열과 같은 이스케이프를 쓴다

/**
 * @param {{ resumeId?: string, model?: string, office: {command, args}, kordoc?: {command, args} }} o
 */
function codexArgs(o) {
  const args = ['exec'];
  if (o.resumeId) args.push('resume', o.resumeId);
  args.push('--json', '--skip-git-repo-check', '-c', 'approval_policy="never"');
  // 샌드박스는 -c로 (resume에도 그대로 적용됨). 연결 시험은 읽기만
  args.push('-c', `sandbox_mode="${o.readOnly ? 'read-only' : 'workspace-write'}"`);
  // 에이전트가 돌리는 셸 명령에는 다리 열쇠·API 키를 물려주지 않는다
  args.push('-c', 'shell_environment_policy.exclude=["OFFICE_BRIDGE_*","*_API_KEY","ELECTRON_RUN_AS_NODE","GEMINI_CLI_SYSTEM_SETTINGS_PATH"]');
  if (o.noMcp) {
    if (o.model) args.push('-m', o.model);
    args.push('-');
    return args;
  }
  // MCP 도구는 앱 쪽에서 승인 방식을 지키므로 Codex의 승인 질문은 건너뛴다 (exec는 질문하면 거절해 버림)
  const mcp = (name, server, envVars) => {
    args.push('-c', `mcp_servers.${name}.command=${tomlStr(server.command)}`);
    args.push('-c', `mcp_servers.${name}.args=[${server.args.map(tomlStr).join(',')}]`);
    args.push('-c', `mcp_servers.${name}.default_tools_approval_mode="approve"`);
    // 다리 열쇠는 명령줄에 쓰지 않고 환경 변수로만 넘긴다 (다른 프로그램이 프로세스 목록에서 못 보게)
    if (envVars) args.push('-c', `mcp_servers.${name}.env_vars=[${envVars.map(tomlStr).join(',')}]`);
  };
  mcp('office', o.office, ['OFFICE_BRIDGE_URL', 'OFFICE_BRIDGE_TOKEN', 'ELECTRON_RUN_AS_NODE']);
  // 로그인 기다리기(최대 10분)·확인 창(10분) 중에 Codex만 먼저 실패로 여기면 나중에 저장된 것을 또 넣게 된다
  args.push('-c', 'mcp_servers.office.tool_timeout_sec=900');
  if (o.kordoc) mcp('kordoc', o.kordoc);
  if (o.model) args.push('-m', o.model);
  args.push('-'); // 요청은 표준 입력으로 (한글 깨짐 방지)
  return args;
}

/** codex exec --json 한 줄 → 화면 사건 */
function parseCodexLine(line, state = {}) {
  let j;
  try {
    j = JSON.parse(line);
  } catch {
    return [];
  }
  switch (j.type) {
    case 'thread.started':
      return [{ kind: 'session', sessionId: j.thread_id }];
    case 'item.started': {
      const it = j.item || {};
      if (it.type === 'command_execution') return [{ kind: 'tool', id: it.id, name: 'Bash', label: toolLabel('Bash', { command: it.command }) }];
      if (it.type === 'mcp_tool_call') return [{ kind: 'tool', id: it.id, name: `mcp__${it.server}__${it.tool}`, label: toolLabel(`mcp__${it.server}__${it.tool}`, it.arguments) }];
      if (it.type === 'file_change') return [{ kind: 'tool', id: it.id, name: 'Edit', label: '파일 고치는 중' }];
      return [];
    }
    case 'item.completed': {
      const it = j.item || {};
      if (it.type === 'agent_message' && it.text && it.text.trim()) {
        state.lastText = it.text;
        return [{ kind: 'text', text: it.text }];
      }
      if (['command_execution', 'mcp_tool_call', 'file_change'].includes(it.type)) {
        const isError = it.status === 'failed' || !!it.error || (typeof it.exit_code === 'number' && it.exit_code !== 0);
        return [{ kind: 'tool_result', id: it.id, isError }];
      }
      if (it.type === 'error' && it.message) return [{ kind: 'text', text: `⚠️ ${it.message}` }];
      return [];
    }
    case 'turn.completed':
      return [{ kind: 'done', ok: true, text: state.lastText || '', sessionId: state.sessionId || null, subtype: 'success' }];
    case 'turn.failed':
      return [{ kind: 'done', ok: false, text: (j.error && j.error.message) || 'Codex가 요청을 끝내지 못했습니다.', sessionId: null, subtype: 'error' }];
    case 'error':
      state.lastError = j.message || 'Codex 오류'; // 잠깐 끊겼다 다시 붙는 알림도 여기로 온다
      return [];
    default:
      return [];
  }
}

// ── Gemini ────────────────────────────────────────────────────────
/** Gemini CLI가 읽을 시스템 설정 (MCP 서버·인증 방식). 파일로 써서 GEMINI_CLI_SYSTEM_SETTINGS_PATH로 넘긴다 */
function geminiSettings(o) {
  if (!o.office) return { security: { auth: { selectedType: o.auth === 'key' ? 'gemini-api-key' : 'oauth-personal' } } }; // 연결 시험용
  const servers = {
    // trust: 이 서버 도구는 묻지 않는다 (승인은 앱 쪽 도구가 지킴)
    office: { command: o.office.command, args: o.office.args, env: o.office.env || {}, trust: true },
  };
  if (o.kordoc) servers.kordoc = { command: o.kordoc.command, args: o.kordoc.args, trust: true };
  return {
    mcpServers: servers,
    security: { auth: { selectedType: o.auth === 'key' ? 'gemini-api-key' : 'oauth-personal' } },
  };
}

function geminiArgs(o) {
  // 요청은 표준 입력으로 넘기고 -p는 비워 둔다 (Gemini는 표준 입력 뒤에 -p 글을 붙인다)
  const args = ['-p', ' ', '--output-format', 'stream-json', '--skip-trust'];
  if (o.noMcp) {
    if (o.model) args.push('-m', o.model);
    return args;
  }
  args.push('--allowed-mcp-server-names', 'office', 'kordoc');
  // 읽기 도구와 정해진 스크립트만 묻지 않고 쓴다 (그 밖의 명령은 헤드리스에서 거절됨)
  args.push('--allowed-tools', 'read_file', 'read_many_files', 'list_directory', 'glob', 'search_file_content',
    'run_shell_command(node scripts/log.mjs)', 'run_shell_command(node scripts/pii-check.mjs)');
  if (o.resumeId) args.push('--resume', o.resumeId);
  if (o.model) args.push('-m', o.model);
  return args;
}

/** gemini --output-format stream-json 한 줄 → 화면 사건 (말은 조각으로 오므로 모아서 낸다) */
function parseGeminiLine(line, state = {}) {
  let j;
  try {
    j = JSON.parse(line);
  } catch {
    return [];
  }
  const flush = () => {
    const text = (state.buf || '').trim();
    state.buf = '';
    if (!text) return [];
    state.lastText = text;
    return [{ kind: 'text', text }];
  };
  switch (j.type) {
    case 'init':
      state.sessionId = j.session_id;
      return [{ kind: 'session', sessionId: j.session_id }];
    case 'message':
      if (j.role === 'assistant' && typeof j.content === 'string') {
        if (j.delta) state.buf = (state.buf || '') + j.content;
        else return [...flush(), ...(j.content.trim() ? [{ kind: 'text', text: j.content }] : [])];
      }
      return [];
    case 'tool_use': {
      const raw = String(j.tool_name || '');
      // MCP 도구는 이름만 오거나 'office__perf_fill' 꼴일 수 있다 → Claude 이름으로 맞춰 진행 문구를 고른다
      const m = /^(?:mcp_)?(office|kordoc)(?:__|_)(.+)$/.exec(raw);
      const name = m ? `mcp__${m[1]}__${m[2]}` : /^(perf_|vehicle_|hope_|gallery_)/.test(raw) ? `mcp__office__${raw}` : raw === 'run_shell_command' ? 'Bash' : raw;
      const input = raw === 'run_shell_command' ? { command: j.parameters && j.parameters.command } : j.parameters;
      return [...flush(), { kind: 'tool', id: j.tool_id, name, label: toolLabel(name, input) }];
    }
    case 'tool_result':
      return [{ kind: 'tool_result', id: j.tool_id, isError: j.status === 'error' }];
    case 'error':
      return [...flush(), { kind: 'text', text: `⚠️ ${j.message || 'Gemini 오류'}` }];
    case 'result': {
      const out = flush();
      if (j.status === 'success') out.push({ kind: 'done', ok: true, text: state.lastText || '', sessionId: state.sessionId || null, subtype: 'success' });
      else out.push({ kind: 'done', ok: false, text: (j.error && j.error.message) || 'Gemini가 요청을 끝내지 못했습니다.', sessionId: null, subtype: 'error' });
      return out;
    }
    default:
      return [];
  }
}

// ── 실행 (AgentRun과 같은 모양) ─────────────────────────────────────
class EngineRun extends EventEmitter {
  /**
   * @param {{ engine: 'codex'|'gemini', cwd: string, args: string[], env: object, prompt: string }} opts
   */
  constructor(opts) {
    super();
    this.opts = opts;
    this.child = null;
    this.finished = false;
    this.stopped = false;
    this.stderrTail = '';
    this.state = {};
  }

  start() {
    const { engine, cwd, args, env, prompt } = this.opts;
    const entry = findEngine(engine);
    if (!entry) {
      setImmediate(() => {
        this.finish(`${engine === 'codex' ? 'Codex' : 'Gemini'} CLI를 찾을 수 없습니다. (${INSTALL[engine]})`);
        this.emit('close');
      });
      return this;
    }
    const node = findNode();
    const runEnv = { ...env };
    let exe = node;
    if (!node) {
      exe = process.execPath; // Electron을 node처럼
      runEnv.ELECTRON_RUN_AS_NODE = '1';
    }
    this.child = spawn(exe, [entry, ...args], { cwd, env: runEnv, windowsHide: true });
    this.child.stdin.end(prompt, 'utf8');
    const parse = engine === 'codex' ? parseCodexLine : parseGeminiLine;
    readline.createInterface({ input: this.child.stdout }).on('line', (line) => {
      for (const ev of parse(line, this.state)) {
        if (ev.kind === 'session') this.state.sessionId = ev.sessionId;
        if (ev.kind === 'done') {
          if (this.finished) continue;
          this.finished = true;
        }
        this.emit('event', ev);
      }
    });
    this.child.stderr.on('data', (d) => {
      this.stderrTail = (this.stderrTail + d.toString('utf8')).slice(-3000);
    });
    this.child.on('error', (err) => this.finish(`엔진을 실행하지 못했습니다: ${err.message}`));
    this.child.on('close', (code) => {
      if (!this.finished) this.finish(this.stopped ? (this.stopReason || '멈췄습니다.') : `끝났습니다(종료 코드 ${code}). ${this.state.lastError || summarizeError(this.stderrTail)}`);
      this.emit('close');
    });
    return this;
  }

  finish(text) {
    if (this.finished) return;
    this.finished = true;
    this.emit('event', { kind: 'done', ok: false, text, sessionId: null, subtype: 'app_error' });
  }

  stop(reason) {
    if (!this.child || this.child.exitCode !== null) return;
    this.stopped = true;
    if (reason) this.stopReason = reason;
    try {
      execFileSync('taskkill', ['/pid', String(this.child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } catch {
      this.child.kill();
    }
  }
}

/**
 * Codex·Gemini 대화 기록 지우기 (실명이 들어갈 수 있음). 폴더는 한 번만 훑고 ID 집합과 맞춘다.
 * - Codex: ~/.codex/sessions/<연>/<월>/<일>/rollout-…-<id>.jsonl
 * - Gemini: ~/.gemini/tmp/<프로젝트>/chats/session-*.json (안에 sessionId) + 같은 폴더의 logs.json(요청 원문)
 */
function deleteEngineSessions(home, ids) {
  const want = [...ids].filter((id) => /^[\w-]{8,64}$/.test(String(id)));
  if (!want.length) return 0;
  let removed = 0;
  const rm = (p) => {
    try {
      fs.rmSync(p, { force: true });
      removed += 1;
    } catch {
      // 다른 프로그램이 잡고 있으면 다음 기회에
    }
  };
  const walk = (dir, depth, visit) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of entries) {
      const p = path.join(dir, d.name);
      if (d.isDirectory() && depth > 0) walk(p, depth - 1, visit);
      else if (d.isFile()) visit(p, d.name);
    }
  };
  walk(path.join(home, '.codex', 'sessions'), 3, (p, name) => {
    if (want.some((id) => name.endsWith(`${id}.jsonl`))) rm(p);
  });
  let projects = [];
  try {
    projects = fs.readdirSync(path.join(home, '.gemini', 'tmp'), { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    // Gemini를 쓴 적 없음
  }
  for (const proj of projects) {
    const chats = path.join(home, '.gemini', 'tmp', proj.name, 'chats');
    let hit = false;
    walk(chats, 0, (p, name) => {
      if (!/^session-.*\.jsonl?$/.test(name)) return; // 최근 판은 .jsonl
      let head = '';
      try {
        head = fs.readFileSync(p, 'utf8').slice(0, 4000);
      } catch {
        return;
      }
      if (want.some((id) => head.includes(id))) {
        rm(p);
        hit = true;
      }
    });
    if (hit) rm(path.join(home, '.gemini', 'tmp', proj.name, 'logs.json'));
  }
  return removed;
}

/** 엔진 오류 글에서 사람이 알아볼 줄만 (로그인 필요·지원 종료 등) */
function summarizeError(tail) {
  const lines = String(tail || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const important = lines.find((l) => /IneligibleTier|no longer supported|login|log in|auth|API key|api_key|401|403|quota|rate limit/i.test(l));
  const pick = important || lines.filter((l) => !/^\s*at |^WARNING|Skill conflict|Ripgrep/.test(l)).slice(-1)[0] || '';
  return pick.slice(0, 300);
}

module.exports = { EngineRun, findEngine, findNode, preamble, codexArgs, parseCodexLine, geminiSettings, geminiArgs, parseGeminiLine, summarizeError, deleteEngineSessions, ENTRIES };
