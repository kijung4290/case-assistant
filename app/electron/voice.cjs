// 음성 모드: ElevenLabs로 말 → 글(받아 적기), 글 → 말(읽어 주기).
// API 키는 Windows 자격 증명 관리자에만 두고 화면(renderer)으로 보내지 않는다. 요청은 앱 본체(main)만 한다.
// 사용자 결정(2026-12-15): 이름이 들어가는 비서(실적 입력·상담일지)에서는 기본으로 음성을 막는다.
'use strict';

const API = 'https://api.elevenlabs.io';
const CREDENTIAL = '사례관리비서실-elevenlabs';
const STT_MODEL = 'scribe_v2';
// 공유 라이브러리 한국어 음성 Anna Kim - Tender, Calm and Clear (계정에 추가해 둔 음성)
const DEFAULT_VOICE = 'uyVNoMrnUku1dZyVEXwD';
const TTS_MODELS = { fast: 'eleven_flash_v2_5', natural: 'eleven_multilingual_v2' };
// 대상자 실명이 오가는 비서: 'allowPrivate'를 켜기 전에는 음성을 쓰지 않는다 (fail-closed)
const PRIVATE_SKILLS = ['performance-entry', 'case-note'];
const DEFAULT_HOTKEY = 'Ctrl+Alt+Space';
const AUDIO_MAX_BYTES = 10 * 1024 * 1024;
const SPEAK_MAX_CHARS = 600;

const clean = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');

function normalizeVoice(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const voiceId = clean(v.voiceId, 40);
  const hotkey = clean(v.hotkey, 40);
  return {
    enabled: v.enabled === true, // 기본 꺼짐
    speak: v.speak !== false, // 대답을 소리로 읽기
    autoListen: v.autoListen !== false, // 읽고 나면 다시 듣기 (대화 모드)
    allowPrivate: v.allowPrivate === true, // 실적·상담일지에서도 쓰기 (기본 꺼짐)
    quality: v.quality === 'natural' ? 'natural' : 'fast',
    voiceId: /^[A-Za-z0-9]{10,40}$/.test(voiceId) ? voiceId : DEFAULT_VOICE,
    voiceName: clean(v.voiceName, 60),
    hotkey: /^[A-Za-z0-9+ ]{1,40}$/.test(hotkey) ? hotkey : DEFAULT_HOTKEY,
  };
}

/** 지금 대화창(agent)에서 음성을 쓸 수 있는지 */
function voiceAllowed(voice, agent) {
  if (!voice.enabled) return { ok: false, reason: '설정 → 음성에서 음성 모드를 켜 주세요.' };
  if (!voice.allowPrivate && PRIVATE_SKILLS.includes(String(agent || ''))) {
    return { ok: false, private: true, reason: '이 비서는 이용자 이름이 오가서 음성을 쓰지 않습니다 (설정 → 음성에서 바꿀 수 있음).' };
  }
  return { ok: true };
}

/** 화면에 보이는 대답을 읽기 좋은 말로: 표·코드는 빼고 기호를 지운 뒤 길면 문장 끝에서 자른다 */
function speakableText(markdown) {
  let s = String(markdown || '');
  let hadTable = false;
  s = s.replace(/```[\s\S]*?```/g, ' ');
  s = s.split(/\r?\n/).filter((line) => {
    if (/^\s*\|.*\|\s*$/.test(line)) { hadTable = true; return false; }
    return true;
  }).join('\n');
  s = s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~>#|]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (s.length > SPEAK_MAX_CHARS) {
    const cut = s.slice(0, SPEAK_MAX_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('다. '), cut.lastIndexOf('요. '), cut.lastIndexOf('? '));
    s = `${end > 100 ? cut.slice(0, end + 1) : cut} 나머지는 화면에서 확인해 주세요.`;
  }
  if (hadTable) s = `${s}${s ? ' ' : ''}자세한 내용은 화면의 표를 봐 주세요.`;
  return s.trim();
}

// ElevenLabs 오류를 사람이 알아듣는 말로 (키는 절대 담지 않는다)
async function apiError(res) {
  let detail = '';
  try {
    const j = await res.json();
    detail = (j && j.detail && (j.detail.message || j.detail.status || (typeof j.detail === 'string' ? j.detail : ''))) || '';
  } catch {
    // 본문이 JSON이 아님
  }
  // 잘못된 키는 401 말고 400 "API key is invalid"로 오기도 한다
  if (res.status === 401 || /api[ _]?key/i.test(String(detail))) return new Error('ElevenLabs API 키가 맞지 않습니다. 설정 → 음성에서 키를 다시 저장해 주세요.');
  if (res.status === 429) return new Error('ElevenLabs 사용량 한도에 걸렸습니다. 잠시 뒤 다시 해 주세요.');
  if (res.status === 404) return new Error('고른 목소리를 찾지 못했습니다. 설정 → 음성에서 목소리를 다시 골라 주세요.');
  return new Error(`ElevenLabs 요청 실패 (${res.status}${detail ? `: ${String(detail).slice(0, 120)}` : ''})`);
}

async function transcribe(key, bytes, mime) {
  const buf = Buffer.from(bytes || []);
  if (!buf.length) throw new Error('녹음된 소리가 없습니다.');
  if (buf.length > AUDIO_MAX_BYTES) throw new Error('녹음이 너무 깁니다. 짧게 나눠서 말해 주세요.');
  const type = /^audio\/[\w.+-]+(;\s*codecs=[\w.,-]+)?$/.test(String(mime || '')) ? String(mime) : 'audio/webm';
  const form = new FormData();
  form.append('model_id', STT_MODEL);
  form.append('language_code', 'ko');
  form.append('tag_audio_events', 'false');
  // 아이폰 Safari는 mp4(m4a)로 녹음한다
  const name = type.includes('ogg') ? 'voice.ogg' : /mp4|m4a|aac/.test(type) ? 'voice.m4a' : 'voice.webm';
  form.append('file', new Blob([buf], { type }), name);
  const res = await fetch(`${API}/v1/speech-to-text`, {
    method: 'POST',
    headers: { 'xi-api-key': key },
    body: form,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw await apiError(res);
  const j = await res.json();
  return String((j && j.text) || '').trim();
}

async function synthesize(key, text, voice) {
  const say = String(text || '').trim().slice(0, 2500);
  if (!say) throw new Error('읽을 글이 없습니다.');
  const v = normalizeVoice(voice);
  const res = await fetch(`${API}/v1/text-to-speech/${encodeURIComponent(v.voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({
      text: say,
      model_id: TTS_MODELS[v.quality],
      language_code: 'ko',
      voice_settings: { stability: 0.55, similarity_boost: 0.8, style: 0 },
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw await apiError(res);
  return new Uint8Array(await res.arrayBuffer());
}

async function listVoices(key) {
  const res = await fetch(`${API}/v1/voices`, { headers: { 'xi-api-key': key }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw await apiError(res);
  const j = await res.json();
  return (Array.isArray(j && j.voices) ? j.voices : [])
    .map((x) => ({ id: String(x.voice_id || ''), name: String(x.name || '').slice(0, 60), language: String((x.labels && (x.labels.language || x.labels.accent)) || '') }))
    .filter((x) => /^[A-Za-z0-9]{10,40}$/.test(x.id));
}

module.exports = {
  CREDENTIAL, DEFAULT_VOICE, DEFAULT_HOTKEY, PRIVATE_SKILLS, TTS_MODELS,
  normalizeVoice, voiceAllowed, speakableText, transcribe, synthesize, listVoices,
};
