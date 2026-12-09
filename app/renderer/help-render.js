// HELP.md(고정된 사용 방법 글)를 화면 요소로 바꾼다. HTML로 해석하지 않고 textContent만 쓴다.
// 지원: # 제목, ## 소제목, - 목록, ``` 예시 블록(입력창에 넣기 버튼), 빈 줄 = 문단 구분
'use strict';

/** 글을 블록 목록으로 나눈다 (화면과 분리해 테스트할 수 있게) */
function parseHelp(text) {
  const blocks = [];
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ type: 'ul', items: list });
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flushPara();
      flushList();
      const body = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) body.push(lines[i]);
      blocks.push({ type: 'example', text: body.join('\n') });
      continue;
    }
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      flushPara();
      flushList();
      blocks.push({ type: h[1].length === 1 ? 'h1' : 'h2', text: h[2] });
      continue;
    }
    const li = line.match(/^\s*[-*]\s+(.*)$/);
    if (li) {
      flushPara();
      if (!list) list = [];
      list.push(li[1]);
      continue;
    }
    if (!line.trim()) {
      flushPara();
      flushList();
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  // **굵게**, `코드` 표시는 글자만 남긴다
  const plain = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
  return blocks.map((b) => (b.type === 'ul' ? { ...b, items: b.items.map(plain) } : b.type === 'example' ? b : { ...b, text: plain(b.text) }));
}

/** 블록을 화면 요소로. onUseExample(text)는 예시를 입력창에 넣을 때 부른다 */
function renderHelp(container, text, onUseExample) {
  container.textContent = '';
  for (const b of parseHelp(text)) {
    if (b.type === 'h1' || b.type === 'h2') {
      const h = document.createElement(b.type === 'h1' ? 'h2' : 'h3');
      h.textContent = b.text;
      container.appendChild(h);
    } else if (b.type === 'p') {
      const p = document.createElement('p');
      p.textContent = b.text;
      container.appendChild(p);
    } else if (b.type === 'ul') {
      const ul = document.createElement('ul');
      for (const item of b.items) {
        const li = document.createElement('li');
        li.textContent = item;
        ul.appendChild(li);
      }
      container.appendChild(ul);
    } else if (b.type === 'example') {
      const box = document.createElement('div');
      box.className = 'example';
      const pre = document.createElement('pre');
      pre.textContent = b.text;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-small';
      btn.textContent = '입력창에 넣기';
      btn.addEventListener('click', () => onUseExample(b.text));
      box.appendChild(pre);
      box.appendChild(btn);
      container.appendChild(box);
    }
  }
}

if (typeof module !== 'undefined') module.exports = { parseHelp };
