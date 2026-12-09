// 업무 비서별 도트(픽셀) 캐릭터. Claude 느낌의 주황 캐릭터를 바탕으로 업무마다 색·소품을 달리했다(새로 그린 그림).
// 글자 격자를 SVG 사각형으로 그린다: '.' 투명, X 몸, D 몸 그림자, E 눈, H 반짝임, A·B 소품.
'use strict';

const BODY = [
  '....XXXX....',
  '..XXXXXXXX..',
  '.XXHXXXXXXX.',
  'XXXXXXXXXXXX',
  'XXXEEXXEEXXX',
  'XXXEEXXEEXXX',
  'XXXXXXXXXXXX',
  'DXXXXXXXXXXD',
  '.DDDDDDDDDD.',
  '.DD..DD..DD.',
];

// 소품: 머리 위 3줄
const ACCESSORIES = {
  spark: ['.....A......', '....AAA.....', '.....A......'],
  chart: ['........A...', '......A.A...', '....A.A.A...'],
  calendar: ['....AAAA....', '....BBBB....', '....BABB....'],
  palm: ['...AA.AA....', '....AAA.....', '.....B......'],
  pen: ['........AB..', '.......AB...', '......AB....'],
  clock: ['....AAAA....', '...AB.BA....', '....AAAA....'],
  heart: ['...AA.AA....', '...AAAAA....', '.....A......'],
  camera: ['.....AA.....', '...AAAAAA...', '...AABBAA...'],
};

const CHARACTERS = {
  default: { name: '사례관리 비서', body: '#d97757', shade: '#b4583b', acc: 'spark', a: '#ffd27a', b: '#ffffff' },
  'performance-entry': { name: '실적이', body: '#4fbf8a', shade: '#2f8f63', acc: 'chart', a: '#ffe08a', b: '#ffffff' },
  'calendar-entry': { name: '일정이', body: '#5b9df0', shade: '#3a72c2', acc: 'calendar', a: '#f26d6d', b: '#ffffff' },
  attendance: { name: '근태이', body: '#3fc1c9', shade: '#2a8f96', acc: 'palm', a: '#5fd068', b: '#a8743f' },
  'form-fill': { name: '양식이', body: '#9b7bf0', shade: '#7055c7', acc: 'pen', a: '#ffd27a', b: '#4b4b5c' },
  'gallery-post': { name: '사진이', body: '#f2a13b', shade: '#c47a1f', acc: 'camera', a: '#4b4b5c', b: '#9fd8ff' },
  'case-note': { name: '상담이', body: '#f07aa6', shade: '#c4507d', acc: 'heart', a: '#ff4f7b', b: '#ffffff' },
};

// 설정 → 이름에서 바꾼 비서 이름 (없으면 위의 기본 이름)
let NAME_OVERRIDES = {};
function setCharacterNames(map) {
  NAME_OVERRIDES = map && typeof map === 'object' ? { ...map } : {};
}
function defaultCharacterName(skillName) {
  return (CHARACTERS[skillName] || CHARACTERS.default).name;
}

function characterFor(skillName) {
  const key = CHARACTERS[skillName] ? skillName : 'default';
  const base = CHARACTERS[key];
  const custom = NAME_OVERRIDES[skillName] || (key === 'default' ? NAME_OVERRIDES.default : '');
  return custom ? { ...base, name: custom } : base;
}

/** 캐릭터 SVG 요소를 만든다. size = 화면 픽셀 크기(가로) */
function renderSprite(skillName, size) {
  const c = characterFor(skillName);
  const rows = [...ACCESSORIES[c.acc], ...BODY];
  const colors = { X: c.body, D: c.shade, E: '#1b1d2b', H: '#fff4e8', A: c.a, B: c.b };
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 12 ${rows.length}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(Math.round((size * rows.length) / 12)));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('sprite');
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (!colors[ch]) return;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', '1');
      r.setAttribute('height', '1');
      r.setAttribute('fill', colors[ch]);
      svg.appendChild(r);
    });
  });
  return svg;
}

if (typeof module !== 'undefined') module.exports = { CHARACTERS, ACCESSORIES, BODY, characterFor, setCharacterNames, defaultCharacterName };
