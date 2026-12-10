// 메시지 하나마다 Claude Code(claude -p)를 비서실 폴더에서 실행하고, 진행 사건을 내보낸다.
// 인증 환경 변수는 main이 ai-provider.cjs로 만들어 넘긴다(구독이면 API 키를 모두 뺀다). 대화는 --resume 으로 이어 간다.
'use strict';

const { spawn, execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { parseStreamLine } = require('./stream-parser.cjs');

function findClaude(configured) {
  if (configured && fs.existsSync(configured)) return configured;
  const npmExe = path.join(process.env.APPDATA || '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
  if (fs.existsSync(npmExe)) return npmExe;
  try {
    const found = execFileSync('where', ['claude.exe'], { encoding: 'utf8', windowsHide: true }).split(/\r?\n/).find(Boolean);
    if (found) return found.trim();
  } catch {
    // 아래에서 안내
  }
  return null;
}

// 앱 설정에서 고를 수 있는 모델 (빈 값이면 Claude Code 기본 설정을 따름)
const MODELS = ['', 'opus', 'sonnet', 'haiku'];

// anyModel: API 연결일 때는 회사별 모델 이름(예: openai/gpt-5)을 그대로 넘긴다
const API_MODEL_RE = /^[\w.:/@+-]{1,100}$/;
function buildArgs({ mcpConfigPath, sessionId, model, anyModel }) {
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    // 다른 설정 파일의 defaultMode(acceptEdits·bypassPermissions 등)가 승인 창을 건너뛰지 못하게 고정한다
    '--permission-mode', 'default',
    '--mcp-config', mcpConfigPath,
    '--permission-prompt-tool', 'mcp__office__approve',
  ];
  if (model && (MODELS.includes(model) || (anyModel && API_MODEL_RE.test(model)))) args.push('--model', model);
  if (sessionId) args.push('--resume', sessionId);
  return args;
}

class AgentRun extends EventEmitter {
  constructor({ claudePath, cwd, mcpConfigPath, sessionId, prompt, model, anyModel, env }) {
    super();
    this.opts = { claudePath, cwd, mcpConfigPath, sessionId, prompt, model, anyModel, env };
    this.child = null;
    this.finished = false;
    this.stderrTail = '';
  }

  start() {
    const { claudePath, cwd, mcpConfigPath, sessionId, prompt, model, anyModel } = this.opts;
    let env = this.opts.env;
    if (!env) {
      env = { ...process.env };
      delete env.ANTHROPIC_API_KEY; // 있으면 API 요금으로 과금되므로 이 실행에서는 뺀다
      delete env.ELECTRON_RUN_AS_NODE;
    }
    this.child = spawn(claudePath, buildArgs({ mcpConfigPath, sessionId, model, anyModel }), { cwd, env, windowsHide: true });
    // 프롬프트는 표준 입력으로 넘긴다 (명령줄 인자의 한글 깨짐 방지)
    this.child.stdin.end(prompt, 'utf8');

    readline.createInterface({ input: this.child.stdout }).on('line', (line) => {
      for (const ev of parseStreamLine(line)) {
        if (ev.kind === 'done') this.finished = true;
        this.emit('event', ev);
      }
    });
    this.child.stderr.on('data', (d) => {
      this.stderrTail = (this.stderrTail + d.toString('utf8')).slice(-2000);
    });
    this.child.on('error', (err) => this.finish(`Claude Code를 실행하지 못했습니다: ${err.message}`));
    this.child.on('close', (code) => {
      if (!this.finished) this.finish(this.stopped ? '멈췄습니다.' : `Claude Code가 끝났습니다(종료 코드 ${code}). ${this.stderrTail.trim().slice(-300)}`);
      this.emit('close');
    });
    return this;
  }

  finish(text) {
    if (this.finished) return;
    this.finished = true;
    this.emit('event', { kind: 'done', ok: false, text, sessionId: null, subtype: 'app_error' });
  }

  stop() {
    if (!this.child || this.child.exitCode !== null) return;
    this.stopped = true;
    // 자식(MCP 서버 등)까지 함께 끝낸다
    try {
      execFileSync('taskkill', ['/pid', String(this.child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } catch {
      this.child.kill();
    }
  }
}

module.exports = { AgentRun, findClaude, buildArgs, MODELS };
