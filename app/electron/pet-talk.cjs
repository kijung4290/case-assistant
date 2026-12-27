// 바탕화면 캐릭터가 가끔 거는 말 (사용자 요청 2026-12-15: "여러 말을 걸게").
// 시간대·요일·지금 대화창 비서·켜 둔 기능에 맞춰 한 줄을 고른다. 최근에 한 말은 되풀이하지 않는다.
// 이용자 정보는 쓰지 않는다 (고정된 문장만).
'use strict';

// 말 거는 간격 (분): 가장 짧게 ~ 가장 길게
const FREQ = { often: [3, 6], normal: [10, 20], rare: [30, 60] };
const QUIET = { from: 21, to: 7 }; // 밤 9시 ~ 아침 7시는 조용히

function normalizePetTalk(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  return { enabled: t.enabled !== false, freq: FREQ[t.freq] ? t.freq : 'normal' };
}

/** 다음에 말 걸 때까지 기다릴 시간 (ms) */
function nextDelayMs(freq, random = Math.random) {
  const [a, b] = FREQ[freq] || FREQ.normal;
  return Math.round((a + random() * (b - a)) * 60000);
}

// 지금 대화창 비서가 하는 말
const AGENT_LINES = {
  'performance-entry': ['실적 넣을 거 있으면 불러 주세요 📊', '오늘 만난 분들 실적, 한 번에 넣어 드릴게요'],
  'calendar-entry': ['약속 생기면 바로 말씀하세요. 캘린더에 넣을게요 📆', '이번 주 일정 정리해 드릴까요?'],
  'vehicle-log': ['운행 끝나면 시간이랑 km만 알려 주세요 🚗', '차 쓰셨어요? 차량일지는 제가 넣을게요'],
  'form-fill': ['양식 채울 거 있으면 맡겨 주세요 📄', '주간업무일지도 제가 써 드릴 수 있어요'],
  attendance: ['휴가 계획 있으세요? 신청서는 제가 채울게요 🌴', '출장 가시면 말씀만 해 주세요'],
  'gallery-post': ['행사 사진 있으면 홈페이지에 올려 드릴게요 🖼️', '사진 붙이고 "포토갤러리에 올려줘"라고 하세요'],
  'case-note': ['상담 끝나면 내용만 알려 주세요 📝', '상담일지 초안은 제가 맡을게요'],
};

const TIPS = [
  '저를 누르면 비서실이 열려요',
  '저를 끌어다 놓으면 원하는 자리로 옮길 수 있어요',
  '작성한 문서는 휴대폰에서도 내려받을 수 있어요 📱',
  '연차·출장도 "연차 신청해줘"라고 하면 돼요 🌴',
  '"오늘 일정 알려줘"라고 물어보셔도 돼요 📆',
  '오른쪽 버튼을 누르면 저를 잠깐 숨길 수 있어요',
  '설정 → 캐릭터·이름이나 오른쪽 버튼에서 안경도 씌워 줄 수 있어요 👓',
];

const CHEERS = [
  '오늘도 수고 많으세요!',
  '천천히 하셔도 괜찮아요 🙂',
  '필요하면 언제든 불러 주세요',
  '어깨 한 번 쭉 펴 볼까요?',
  '잘하고 계세요 👍',
];

/** 시간대·요일에 맞는 말 */
function timeLines(now) {
  const h = now.getHours() + now.getMinutes() / 60;
  const day = now.getDay(); // 0 일 ~ 6 토
  const weekday = day >= 1 && day <= 5;
  const out = [];
  if (h >= 8 && h < 10) out.push('좋은 아침이에요! 오늘 일정부터 볼까요?', '출근하셨군요. 오늘도 같이 힘내요 💪');
  if (h >= 11.5 && h < 13) out.push('점심 맛있게 드세요 🍚', '밥은 꼭 챙겨 드세요!');
  if (h >= 14 && h < 16.5) out.push('잠깐 일어나서 기지개 한 번 어때요?', '물 한 잔 마실 시간이에요 💧');
  if (weekday && h >= 17 && h < 19) {
    out.push('오늘 실적은 다 넣으셨어요? "오늘 실적 넣어줘"라고 하시면 돼요', '차 쓰셨으면 "차량일지 넣어줘"라고 말씀해 주세요 🚗', '오늘도 수고 많으셨어요!');
  }
  if (day === 5 && h >= 13 && h < 18) out.push('금요일이에요! 주간업무일지 같이 쓸까요? 📄');
  if (day === 1 && h >= 9 && h < 11) out.push('월요일이네요. 이번 주 일정 정리해 드릴까요?');
  if (!weekday && h >= 9 && h < 18) out.push('주말에도 일하시는군요. 무리하지 마세요');
  return out;
}

/**
 * 한 줄 고르기. 조용한 시간이면 null.
 * @param {{ now?: Date, agent?: string|null, voice?: { enabled?: boolean, hotkey?: string }, recent?: string[], random?: () => number, force?: boolean }} ctx
 *   force: 사용자가 "한마디 해 줘"를 눌렀을 때 (밤에도 대답)
 */
function pickLine(ctx = {}) {
  const now = ctx.now || new Date();
  const random = ctx.random || Math.random;
  const h = now.getHours();
  if (!ctx.force && (h >= QUIET.from || h < QUIET.to)) return null;
  const pool = [];
  const add = (lines, weight) => { for (const l of lines) for (let i = 0; i < weight; i += 1) pool.push(l); };
  add(timeLines(now), 3);
  add(AGENT_LINES[ctx.agent] || [], 2);
  const tips = [...TIPS];
  if (ctx.voice && ctx.voice.enabled && ctx.voice.hotkey) tips.push(`🎙️ ${ctx.voice.hotkey}를 누르고 말로 시켜 보세요`);
  add(tips, 1);
  add(CHEERS, 1);
  if (ctx.force && (h >= QUIET.from || h < QUIET.to)) add(['늦게까지 고생 많으세요. 얼른 쉬세요 🌙'], 4);
  const recent = new Set(ctx.recent || []);
  const fresh = pool.filter((l) => !recent.has(l));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(random() * list.length)] || null;
}

module.exports = { FREQ, normalizePetTalk, nextDelayMs, pickLine, timeLines };
