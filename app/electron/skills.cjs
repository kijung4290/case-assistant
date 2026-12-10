// 비서실 폴더의 .claude/skills/*/SKILL.md 를 읽어 앱 버튼 목록을 만든다.
// 스킬 폴더에 app.json({label, icon, order})이 있으면 버튼 모양에 쓰고,
// HELP.md가 있으면 버튼을 눌렀을 때 보여 줄 사용 방법(AI가 아니라 고정된 글)으로 쓴다.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

function parseFrontmatter(text) {
  const m = String(text).match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

function listSkills(officeDir) {
  const root = path.join(officeDir, '.claude', 'skills');
  let dirs = [];
  try {
    dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch {
    return [];
  }
  return dirs
    .map((dir) => {
      let text;
      try {
        text = fs.readFileSync(path.join(root, dir, 'SKILL.md'), 'utf8');
      } catch {
        return null;
      }
      const fm = parseFrontmatter(text);
      const app = readJson(path.join(root, dir, 'app.json'));
      const name = fm.name || dir;
      let help = '';
      try {
        help = fs.readFileSync(path.join(root, dir, 'HELP.md'), 'utf8').slice(0, 12000);
      } catch {
        help = `# ${typeof app.label === 'string' ? app.label : name}\n\n${fm.description || '사용 방법이 아직 없습니다.'}`;
      }
      return {
        name,
        label: typeof app.label === 'string' ? app.label : name,
        icon: typeof app.icon === 'string' ? app.icon : '🧩',
        description: (fm.description || '').slice(0, 300),
        help,
        order: Number.isFinite(app.order) ? app.order : 100,
        // 'claude-subscription': 구글 캘린더·시트(claude.ai 커넥터)가 필요해 Claude 구독 연결에서만 동작
        requires: app.requires === 'claude-subscription' ? 'claude-subscription' : '',
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

module.exports = { listSkills, parseFrontmatter };
