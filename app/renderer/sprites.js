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
  car: ['....BBBB....', '..AAAAAAAA..', '..A.B..B.A..'],
};

const CHARACTERS = {
  default: { name: '사례관리 비서', body: '#d97757', shade: '#b4583b', acc: 'spark', a: '#ffd27a', b: '#ffffff' },
  'performance-entry': { name: '실적이', body: '#4fbf8a', shade: '#2f8f63', acc: 'chart', a: '#ffe08a', b: '#ffffff' },
  'calendar-entry': { name: '일정이', body: '#5b9df0', shade: '#3a72c2', acc: 'calendar', a: '#f26d6d', b: '#ffffff' },
  attendance: { name: '근태이', body: '#3fc1c9', shade: '#2a8f96', acc: 'palm', a: '#5fd068', b: '#a8743f' },
  'form-fill': { name: '양식이', body: '#9b7bf0', shade: '#7055c7', acc: 'pen', a: '#ffd27a', b: '#4b4b5c' },
  'vehicle-log': { name: '차량이', body: '#ea6a5b', shade: '#be4538', acc: 'car', a: '#ffd27a', b: '#9fd8ff' },
  'gallery-post': { name: '사진이', body: '#f2a13b', shade: '#c47a1f', acc: 'camera', a: '#4b4b5c', b: '#9fd8ff' },
  'case-note': { name: '상담이', body: '#f07aa6', shade: '#c4507d', acc: 'heart', a: '#ff4f7b', b: '#ffffff' },
};

const GLASSES_OPTIONS = [
  { id: '', label: '안 씀' },
  { id: 'black', label: '검정 뿔테' },
  { id: 'round', label: '둥근 금테' },
  { id: 'blue', label: '파란 뿔테' },
  { id: 'sun', label: '선글라스' },
];
const GLASSES_IDS = GLASSES_OPTIONS.map((g) => g.id);

// 설정 → 캐릭터·이름에서 바꾼 비서 이름·안경 (없으면 위의 기본값)
let NAME_OVERRIDES = {};
let GLASSES_OVERRIDES = {};
function setCharacterNames(map) {
  NAME_OVERRIDES = map && typeof map === 'object' ? { ...map } : {};
}
function setCharacterGlasses(map) {
  GLASSES_OVERRIDES = {};
  if (!map || typeof map !== 'object') return;
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === 'string' && v && GLASSES_IDS.includes(v)) GLASSES_OVERRIDES[k] = v;
  }
}
function defaultCharacterName(skillName) {
  return (CHARACTERS[skillName] || CHARACTERS.default).name;
}
function glassesFor(skillName) {
  const key = skillName || 'default';
  return GLASSES_OVERRIDES[key] || '';
}

function characterFor(skillName) {
  const key = CHARACTERS[skillName] ? skillName : 'default';
  const base = CHARACTERS[key];
  const custom = NAME_OVERRIDES[skillName] || (key === 'default' ? NAME_OVERRIDES.default : '');
  const glasses = glassesFor(skillName);
  return { ...base, ...(custom ? { name: custom } : {}), glasses };
}

/** 0.5 단위 도트 안경 조각을 SVG에 그린다 (머리 위 소품 3줄 아래, 몸통 눈 위치 y=6~10 기준) */
function appendGlasses(svg, NS, style) {
  const addRect = (x, y, w, h, fill, opacity) => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', String(x));
    r.setAttribute('y', String(y));
    r.setAttribute('width', String(w));
    r.setAttribute('height', String(h));
    r.setAttribute('fill', fill);
    if (opacity !== undefined) r.setAttribute('fill-opacity', String(opacity));
    svg.appendChild(r);
  };

  if (style === 'sun') {
    // 선글라스: 두꺼운 어두운 테 + 짙은 렌즈 + 흰 반사광
    const frame = '#111522';
    const lens = '#232a40';
    const shine = '#ffffff';
    // 안경다리·브리지
    addRect(0, 7, 1.5, 0.5, frame);
    addRect(10.5, 7, 1.5, 0.5, frame);
    addRect(5.5, 7, 1, 0.5, frame);
    // 왼쪽·오른쪽 렌즈 테두리
    for (const lx of [1.5, 6.5]) {
      addRect(lx, 6.5, 4, 0.5, frame);
      addRect(lx, 9, 4, 0.5, frame);
      addRect(lx, 7, 0.5, 2, frame);
      addRect(lx + 3.5, 7, 0.5, 2, frame);
      addRect(lx + 0.5, 9.5, 3, 0.5, frame);
      // 어두운 렌즈
      addRect(lx + 0.5, 7, 3, 2, lens);
      // 대각선 반사광
      addRect(lx + 0.5, 7, 1, 0.5, shine, 0.9);
      addRect(lx + 0.5, 7.5, 0.5, 0.5, shine, 0.75);
      addRect(lx + 2.5, 8.5, 0.5, 0.5, shine, 0.35);
    }
    return;
  }

  if (style === 'round') {
    // 둥근 금테: 모서리를 깎은 둥근 도트 테 + 밝은 렌즈 + 눈 + 반짝임 (노란 캐릭터 위에서도 또렷한 앤틱 골드)
    const frame = '#b37a12';
    const hi = '#f5cb5c';
    const shade = '#784c08';
    // 안경다리·브리지
    addRect(0, 7.5, 1.5, 0.5, shade);
    addRect(10.5, 7.5, 1.5, 0.5, shade);
    addRect(5.5, 7.5, 1, 0.5, frame);
    for (const lx of [1.5, 6.5]) {
      // 밝은 렌즈 바탕
      addRect(lx + 0.5, 6.5, 3, 3, '#f3f9ff', 0.8);
      // 눈(2x2)
      addRect(lx + 1, 7, 2, 2, '#1b1d2b');
      // 렌즈 반사광
      addRect(lx + 0.5, 6.5, 0.5, 0.5, '#ffffff', 0.92);
      // 둥근 금테 (모서리 4칸 비워 둥글게)
      addRect(lx + 0.5, 6, 3, 0.5, frame);
      addRect(lx + 1, 6, 1.5, 0.5, hi);
      addRect(lx + 0.5, 9.5, 3, 0.5, shade);
      addRect(lx, 6.5, 0.5, 3, frame);
      addRect(lx + 3.5, 6.5, 0.5, 3, shade);
    }
    return;
  }

  // 뿔테 안경 (검정 뿔테 / 파란 뿔테)
  const palette = style === 'blue'
    ? { frame: '#2568cf', hi: '#5ea0ff', lens: '#eef6ff' }
    : { frame: '#1e2230', hi: '#4a526b', lens: '#f4f9ff' };
  // 안경다리·브리지
  addRect(0, 7, 1.5, 0.5, palette.frame);
  addRect(10.5, 7, 1.5, 0.5, palette.frame);
  addRect(5.5, 7.5, 1, 0.5, palette.frame);
  for (const lx of [1.5, 6.5]) {
    // 밝은 렌즈 바탕
    addRect(lx + 0.5, 6.5, 3, 3, palette.lens, 0.82);
    // 눈(2x2)
    addRect(lx + 1, 7, 2, 2, '#1b1d2b');
    // 렌즈 반사광
    addRect(lx + 0.5, 6.5, 1, 0.5, '#ffffff', 0.92);
    addRect(lx + 0.5, 7, 0.5, 0.5, '#ffffff', 0.7);
    // 사각 뿔테
    addRect(lx, 6, 4, 0.5, palette.frame);
    addRect(lx + 0.5, 6, 1.5, 0.5, palette.hi);
    addRect(lx, 9.5, 4, 0.5, palette.frame);
    addRect(lx, 6.5, 0.5, 3, palette.frame);
    addRect(lx + 3.5, 6.5, 0.5, 3, palette.frame);
  }
}

/** 캐릭터 SVG 요소를 만든다. size = 화면 픽셀 크기(가로), opts.glasses로 미리보기 지정 가능 */
function renderSprite(skillName, size, opts) {
  const c = characterFor(skillName);
  const glasses = opts && opts.glasses !== undefined ? (GLASSES_IDS.includes(opts.glasses) ? opts.glasses : '') : c.glasses;
  const rows = [...ACCESSORIES[c.acc], ...BODY];
  const colors = { X: c.body, D: c.shade, E: glasses ? c.body : '#1b1d2b', H: '#fff4e8', A: c.a, B: c.b };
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
  if (glasses) appendGlasses(svg, NS, glasses);
  return svg;
}

if (typeof module !== 'undefined') {
  module.exports = {
    CHARACTERS, ACCESSORIES, BODY, GLASSES_OPTIONS,
    characterFor, setCharacterNames, setCharacterGlasses, glassesFor, defaultCharacterName, renderSprite,
  };
}
