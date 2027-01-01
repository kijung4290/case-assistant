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
        // 이 비서가 쓰는 웹앱 (설정 → 연결에 링크 칸이 생김). 예: {"label":"차량일지 웹앱","hint":"…"}
        webapp: app.webapp && typeof app.webapp.label === 'string'
          ? { label: app.webapp.label.slice(0, 40), hint: typeof app.webapp.hint === 'string' ? app.webapp.hint.slice(0, 120) : '' }
          : null,
        // 전체 대화창에서 이 비서 대화창으로 넘길 때 보는 낱말
        keywords: Array.isArray(app.keywords) ? app.keywords.filter((k) => typeof k === 'string' && k.trim()).map((k) => k.trim().toLowerCase()).slice(0, 30) : [],
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/**
 * 전체 대화창에서 보낸 요청을 맞는 비서로 보낸다 (AI 없이 낱말로 바로 판단).
 * 사진을 붙였으면 홈페이지 포토. 낱말이 가장 많이 맞는 비서, 같으면 더 긴 낱말이 맞은 비서, 그것도 같으면 목록 앞쪽. 아무것도 안 맞으면 null(전체에 그대로).
 */
function routeSkill(text, hasImages, skills) {
  const list = Array.isArray(skills) ? skills : [];
  if (hasImages && list.some((s) => s.name === 'gallery-post')) return 'gallery-post';
  const t = String(text || '').toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const s of list) {
    const hits = (s.keywords || []).filter((k) => t.includes(k));
    const score = hits.length + Math.max(0, ...hits.map((k) => k.length)) / 1000;
    if (score > bestScore) {
      best = s.name;
      bestScore = score;
    }
  }
  return best;
}

module.exports = { routeSkill,  listSkills, parseFrontmatter };
