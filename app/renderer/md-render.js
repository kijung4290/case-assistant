// 비서 답변(마크다운)을 안전하게 화면 요소로 바꾼다.
// innerHTML은 전혀 쓰지 않고 createElement·textContent만 사용하며, 링크는 https:// 만 연다.
// 지원: 제목(#~###), 표(|...|), 목록(-/*/1.), 코드 블록(```), 인용(>), 구분선(---),
//       인라인 **굵게**, `코드`, [링크](https://...), https://... 자동 링크
'use strict';

const SAFE_URL = /^https:\/\/[^\s<>()]+$/i;

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

function isTableDivider(line) {
  const t = line.trim();
  if (!t.includes('-')) return false;
  const cells = splitTableRow(t);
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function isTableRow(line) {
  const t = line.trim();
  return t.includes('|') && splitTableRow(t).length >= 2;
}

/** 인라인 텍스트를 안전한 토큰 배열로 분해 (테스트 가능) */
function parseInline(text) {
  const tokens = [];
  const s = String(text || '');
  // 우선순위: `코드`, [이름](https://...), **굵게**, 일반 https://... 주소
  const re = /`([^`\n]+)`|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|\*\*([^*\n]+)\*\*|(https:\/\/[^\s<>"')\]]+)/g;
  let last = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) tokens.push({ type: 'text', text: s.slice(last, m.index) });
    if (m[1] !== undefined) {
      tokens.push({ type: 'code', text: m[1] });
    } else if (m[2] !== undefined && m[3] !== undefined) {
      tokens.push(SAFE_URL.test(m[3]) ? { type: 'link', text: m[2], href: m[3] } : { type: 'text', text: m[0] });
    } else if (m[4] !== undefined) {
      tokens.push({ type: 'strong', text: m[4] });
    } else if (m[5] !== undefined) {
      // 문장 끝 마침표·쉼표·괄호는 주소에서 떼어 낸다
      let url = m[5];
      let trail = '';
      while (/[.,;:!?)]$/.test(url)) {
        trail = url.slice(-1) + trail;
        url = url.slice(0, -1);
      }
      if (SAFE_URL.test(url)) tokens.push({ type: 'link', text: url, href: url });
      else tokens.push({ type: 'text', text: url });
      if (trail) tokens.push({ type: 'text', text: trail });
    }
    last = re.lastIndex;
  }
  if (last < s.length) tokens.push({ type: 'text', text: s.slice(last) });
  return tokens;
}

/** 마크다운 본문을 블록 배열로 분해 (순수 함수) */
function parseMarkdown(text) {
  const blocks = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let para = [];

  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', lines: para.slice() });
    para = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // 코드 블록
    if (/^\s*```/.test(line)) {
      flushPara();
      const body = [];
      for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) body.push(lines[i]);
      blocks.push({ type: 'code', text: body.join('\n') });
      continue;
    }

    // 빈 줄
    if (!line.trim()) {
      flushPara();
      continue;
    }

    // 구분선
    if (/^\s*([-*_])\s*\1\s*\1[\s-*_]*$/.test(line)) {
      flushPara();
      blocks.push({ type: 'hr' });
      continue;
    }

    // 제목
    const h = line.match(/^\s*(#{1,3})\s+(.+)$/);
    if (h) {
      flushPara();
      blocks.push({ type: 'heading', level: h[1].length, text: h[2].trim() });
      continue;
    }

    // 표: 머리글 줄 + 구분선(---|---) + 본문 줄들
    if (i + 1 < lines.length && isTableRow(line) && isTableDivider(lines[i + 1])) {
      flushPara();
      const headers = splitTableRow(line);
      const rows = [];
      for (i += 2; i < lines.length && isTableRow(lines[i]) && lines[i].trim(); i += 1) {
        const cells = splitTableRow(lines[i]);
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, headers.length));
      }
      i -= 1;
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // 인용문
    if (/^\s*>\s?/.test(line)) {
      flushPara();
      const q = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        q.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'quote', lines: q });
      continue;
    }

    // 글머리 목록
    if (/^\s*[-*•]\s+/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*•]\s+/, '').trim());
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'ul', items });
      continue;
    }

    // 번호 목록
    if (/^\s*\d+\.\s+/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i += 1;
      }
      i -= 1;
      blocks.push({ type: 'ol', items });
      continue;
    }

    para.push(line);
  }
  flushPara();
  return blocks;
}

function appendInline(parent, text) {
  for (const t of parseInline(text)) {
    if (t.type === 'text') {
      parent.appendChild(document.createTextNode(t.text));
    } else if (t.type === 'strong') {
      const b = document.createElement('strong');
      b.textContent = t.text;
      parent.appendChild(b);
    } else if (t.type === 'code') {
      const c = document.createElement('code');
      c.className = 'md-code-inline';
      c.textContent = t.text;
      parent.appendChild(c);
    } else if (t.type === 'link') {
      const a = document.createElement('a');
      a.className = 'md-link';
      a.href = t.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = t.text;
      parent.appendChild(a);
    }
  }
}

/** 마크다운 글을 안전한 DOM 요소로 채운다 */
function renderMarkdown(container, text) {
  container.textContent = '';
  container.classList.add('md-body');
  for (const b of parseMarkdown(text)) {
    if (b.type === 'heading') {
      const h = document.createElement(b.level === 1 ? 'h3' : 'h4');
      h.className = `md-h md-h${b.level}`;
      appendInline(h, b.text);
      container.appendChild(h);
    } else if (b.type === 'p') {
      const p = document.createElement('p');
      p.className = 'md-p';
      b.lines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement('br'));
        appendInline(p, line);
      });
      container.appendChild(p);
    } else if (b.type === 'ul' || b.type === 'ol') {
      const list = document.createElement(b.type);
      list.className = 'md-list';
      for (const item of b.items) {
        const li = document.createElement('li');
        appendInline(li, item);
        list.appendChild(li);
      }
      container.appendChild(list);
    } else if (b.type === 'table') {
      const wrap = document.createElement('div');
      wrap.className = 'md-table-wrap';
      const table = document.createElement('table');
      table.className = 'md-table';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (const h of b.headers) {
        const th = document.createElement('th');
        appendInline(th, h);
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      table.appendChild(thead);
      if (b.rows.length) {
        const tbody = document.createElement('tbody');
        for (const r of b.rows) {
          const tr = document.createElement('tr');
          for (const cell of r) {
            const td = document.createElement('td');
            appendInline(td, cell);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
      }
      wrap.appendChild(table);
      container.appendChild(wrap);
    } else if (b.type === 'code') {
      const pre = document.createElement('pre');
      pre.className = 'md-pre';
      const code = document.createElement('code');
      code.textContent = b.text;
      pre.appendChild(code);
      container.appendChild(pre);
    } else if (b.type === 'quote') {
      const bq = document.createElement('blockquote');
      bq.className = 'md-quote';
      b.lines.forEach((line, idx) => {
        if (idx > 0) bq.appendChild(document.createElement('br'));
        appendInline(bq, line);
      });
      container.appendChild(bq);
    } else if (b.type === 'hr') {
      const hr = document.createElement('hr');
      hr.className = 'md-hr';
      container.appendChild(hr);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { parseMarkdown, parseInline, renderMarkdown };
