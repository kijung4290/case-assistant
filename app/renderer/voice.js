// 음성 모드 (화면 쪽): 🎙️·단축키 → 녹음 → 말을 멈추면 받아 적어 바로 보내기 → 대답을 소리로 읽기 → (대화 모드) 다시 듣기.
// ElevenLabs 요청과 API 키는 앱 본체(main)에만 있다. 여기서는 마이크와 소리만 다룬다.
// app.js 뒤에 불러오므로 $, el, state, send, addMessage, cleanError를 그대로 쓴다.
'use strict';

const voice = { status: null, phase: 'off', rec: null, stream: null, ctx: null, timer: null, audio: null, fromVoice: false, lastText: '', cancelled: false };
const VOICE_SILENCE_MS = 1400; // 말이 끝나고 이만큼 조용하면 보낸다
const VOICE_NO_SPEECH_MS = 8000; // 이만큼 아무 말이 없으면 멈춘다
const VOICE_MAX_MS = 60000; // 한 번에 최대 1분
const VOICE_LEVEL = 0.02; // 이보다 크면 말소리로 본다
const VOICE_STOP_WORDS = /^(그만|그만해|그만할게|그만하자|끝|끝내|끝내자|종료|멈춰)[.!?요\s]*$/;

let voiceHideTimer = null;
function voiceSay(text, hideAfterMs) {
  clearTimeout(voiceHideTimer);
  const box = $('voiceState');
  box.textContent = text || '';
  box.hidden = !text;
  if (text && hideAfterMs) voiceHideTimer = setTimeout(() => { if (voice.phase === 'off') voiceSay(''); }, hideAfterMs);
}

function setPhase(phase, text, hideAfterMs) {
  voice.phase = phase;
  const mic = $('mic');
  mic.classList.toggle('listening', phase === 'listening');
  mic.classList.toggle('working', phase === 'transcribing' || phase === 'waiting' || phase === 'speaking');
  mic.setAttribute('aria-pressed', String(phase === 'listening'));
  voiceSay(text, hideAfterMs);
}

async function refreshVoice() {
  try {
    voice.status = await window.office.voiceStatus();
  } catch {
    voice.status = null;
  }
  const s = voice.status;
  const mic = $('mic');
  mic.hidden = !(s && s.enabled);
  const blocked = !!(s && s.enabled && !(s.allowed && s.allowed.ok));
  mic.disabled = blocked;
  if (!s || !s.enabled) mic.title = '';
  else if (blocked) mic.title = s.allowed.reason;
  else if (!s.hasKey) mic.title = '설정 → 음성에서 ElevenLabs API 키를 먼저 저장해 주세요';
  else mic.title = s.mobile ? '말로 시키기' : `말로 시키기 (${s.hotkey})`; // 휴대폰에는 단축키가 없다
  return s;
}

// 아이폰 Safari: 소리 처리(AudioContext)와 재생은 사용자가 누른 순간에만 열린다.
// 🎙️를 누를 때 한 번 열어 두고 계속 같은 것을 쓴다 (대화 모드에서 다시 들을 때·대답을 읽을 때도 되도록)
function silentWavUrl() {
  const buf = new ArrayBuffer(46);
  const v = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i += 1) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 38, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, 2, true); v.setInt16(44, 0, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function unlockAudio() {
  if (!voice.ctx) voice.ctx = new AudioContext();
  if (voice.ctx.state === 'suspended') voice.ctx.resume().catch(() => {});
  if (!voice.player) {
    voice.player = new Audio();
    voice.player.setAttribute('playsinline', '');
  }
  if (!voice.unlocked) {
    voice.unlocked = true;
    const url = silentWavUrl();
    voice.player.src = url;
    voice.player.play().catch(() => {}).finally(() => URL.revokeObjectURL(url));
  }
}

function releaseMic() {
  clearInterval(voice.timer);
  voice.timer = null;
  if (voice.source) voice.source.disconnect();
  voice.source = null;
  if (voice.stream) voice.stream.getTracks().forEach((t) => t.stop());
  voice.stream = null;
}

function stopListening() {
  clearInterval(voice.timer);
  voice.timer = null;
  if (voice.rec && voice.rec.state === 'recording') voice.rec.stop();
  else releaseMic();
}

// 마이크가 열리는 동안 또 누르면 마이크가 두 개 열려 하나가 켜진 채 남는다
async function startListening() {
  if (voice.opening) return;
  voice.opening = true;
  voice.cancelled = false;
  try {
    await openMic();
  } finally {
    voice.opening = false;
  }
}

async function openMic() {
  const s = await refreshVoice();
  if (!s || !s.enabled) return;
  if (!s.allowed.ok) {
    addMessage('system', `🎙️ ${s.allowed.reason}`);
    return;
  }
  if (!s.hasKey) {
    addMessage('system', '🎙️ 설정 → 음성에서 ElevenLabs API 키를 먼저 저장해 주세요.');
    return;
  }
  if (state.busy) {
    voiceSay('비서가 일하는 중입니다. 끝난 뒤 다시 눌러 주세요.', 2500);
    return;
  }
  stopSpeaking();
  try {
    voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (err) {
    setPhase('off');
    addMessage('error', `마이크를 열지 못했습니다 (${err.message}). Windows 설정 → 개인 정보 및 보안 → 마이크에서 앱 접근을 확인해 주세요.`);
    return;
  }
  if (voice.cancelled || state.locked) { // 여는 사이에 취소했거나 잠김
    releaseMic();
    setPhase('off');
    return;
  }
  // PC·안드로이드는 webm, 아이폰 Safari는 mp4만 된다
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const rec = new MediaRecorder(voice.stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  let spoke = false;
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => finishRecording(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }), spoke);
  voice.rec = rec;
  rec.start(250);
  setPhase('listening', s.mobile
    ? '🎙️ 듣는 중… 말을 멈추면 보냅니다 (🎙️ 바로 보내기)'
    : `🎙️ 듣는 중… 말을 멈추면 보냅니다 (🎙️·${s.hotkey} 바로 보내기 · Esc 취소)`);

  // 소리 크기로 말이 끝났는지 본다
  if (!voice.ctx) voice.ctx = new AudioContext();
  if (voice.ctx.state === 'suspended') await voice.ctx.resume().catch(() => {});
  const analyser = voice.ctx.createAnalyser();
  analyser.fftSize = 1024;
  voice.source = voice.ctx.createMediaStreamSource(voice.stream);
  voice.source.connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  const started = Date.now();
  let lastLoud = started;
  voice.timer = setInterval(() => {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const x of data) sum += x * x;
    const now = Date.now();
    if (Math.sqrt(sum / data.length) > VOICE_LEVEL) {
      spoke = true;
      lastLoud = now;
    }
    if (spoke && now - lastLoud > VOICE_SILENCE_MS) stopListening();
    else if (!spoke && now - started > VOICE_NO_SPEECH_MS) stopListening();
    else if (now - started > VOICE_MAX_MS) stopListening();
  }, 100);
}

async function finishRecording(blob, spoke) {
  releaseMic();
  voice.rec = null;
  if (voice.cancelled) {
    setPhase('off');
    return;
  }
  if (!spoke || blob.size < 2000) {
    setPhase('off', '말소리가 들리지 않아 멈췄습니다.', 2500);
    return;
  }
  setPhase('transcribing', '✍️ 받아 적는 중…');
  let text = '';
  try {
    text = await window.office.voiceTranscribe(new Uint8Array(await blob.arrayBuffer()), blob.type);
  } catch (err) {
    setPhase('off');
    addMessage('error', cleanError(err));
    return;
  }
  if (voice.phase !== 'transcribing') return; // 받아 적는 동안 Esc로 취소함
  if (!text) {
    setPhase('off', '알아듣지 못했습니다. 다시 말해 주세요.', 2500);
    return;
  }
  if (VOICE_STOP_WORDS.test(text.trim())) {
    setPhase('off', '음성 대화를 멈췄습니다.', 2500);
    return;
  }
  setPhase('waiting', '💬 비서가 일하는 중… (끝나면 대답을 읽어 드립니다)');
  voice.fromVoice = true;
  voice.lastText = '';
  await send(text);
  if (!state.busy) {
    // 보내지 못함 (오류는 send가 대화창에 남김)
    voice.fromVoice = false;
    setPhase('off');
  }
}

function playAudio(bytes) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    // 🎙️를 누를 때 열어 둔 같은 재생기를 쓴다 (아이폰은 새 재생기를 누르지 않고 틀 수 없음)
    if (!voice.player) voice.player = new Audio();
    const a = voice.player;
    a.onended = null;
    a.onerror = null;
    a.src = url;
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      if (voice.audio === a) voice.audio = null;
      resolve(ok);
    };
    a.onended = () => done(true);
    a.onerror = () => done(false);
    a.stopNow = () => {
      a.pause();
      done(false);
    };
    voice.audio = a;
    a.play().catch(() => done(false));
  });
}

function stopSpeaking() {
  if (voice.audio) voice.audio.stopNow();
}

// 비서가 끝나면: 마지막 대답을 읽고, 대화 모드면 다시 듣는다
async function speakThenListen(text) {
  const s = await refreshVoice();
  // 진행 중에 실적·상담일지 대화창으로 넘어갔으면 읽지 않는다 (앱 본체도 한 번 더 막음)
  if (!s || !s.enabled || !s.allowed.ok) {
    setPhase('off');
    return;
  }
  if (s.speak && text) {
    setPhase('speaking', '🔊 읽는 중… (🎙️ 누르면 멈춤)');
    let audio = null;
    try {
      audio = await window.office.voiceSpeak(text);
    } catch (err) {
      addMessage('error', cleanError(err));
    }
    if (voice.phase !== 'speaking') return; // 기다리는 동안 사용자가 멈춤
    if (audio && audio.length && !(await playAudio(audio))) return; // 읽는 중에 멈춤
  }
  setPhase('off');
  if (s.autoListen && !state.busy) startListening();
}

function cancelVoice() {
  voice.cancelled = true;
  if (voice.phase === 'listening') stopListening();
  stopSpeaking();
  voice.fromVoice = false; // 비서는 계속 일하지만 대답을 읽지는 않는다
  setPhase('off');
}

function toggleVoice() {
  unlockAudio(); // 누른 순간에 소리 처리·재생을 열어 둔다 (아이폰)
  if (voice.phase === 'listening') return stopListening(); // 바로 보내기
  if (voice.phase === 'speaking') return cancelVoice();
  if (voice.phase === 'transcribing' || voice.phase === 'waiting') return undefined;
  return startListening();
}

$('mic').addEventListener('click', toggleVoice);
window.office.onVoiceHotkey(toggleVoice);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && (voice.phase !== 'off' || voice.opening)) cancelVoice();
});
window.office.onEvent((ev) => {
  if (ev.kind === 'room') refreshVoice();
  if (!voice.fromVoice) return;
  if (ev.kind === 'text') voice.lastText = ev.text;
  else if (ev.kind === 'idle') {
    voice.fromVoice = false;
    speakThenListen(voice.lastText);
  }
});
$('settings').addEventListener('close', refreshVoice);
refreshVoice();

// ── 설정 → 음성 ────────────────────────────────────────────────────
const DEFAULT_VOICE_LABEL = 'Anna Kim (한국어, 기본)';

function setVoiceOptions(list, currentId, currentName) {
  const sel = $('setVoiceId');
  sel.textContent = '';
  const add = (id, name) => {
    const o = el('option', '', name);
    o.value = id;
    sel.appendChild(o);
  };
  const items = Array.isArray(list) ? list.slice() : [];
  if (currentId && !items.some((x) => x.id === currentId)) items.unshift({ id: currentId, name: currentName || DEFAULT_VOICE_LABEL });
  // 한국어 목소리를 앞으로
  items.sort((a, b) => Number(/ko|korean|한국/i.test(b.language || b.name)) - Number(/ko|korean|한국/i.test(a.language || a.name)));
  for (const x of items) add(x.id, x.language ? `${x.name} · ${x.language}` : x.name);
  sel.value = currentId;
}

async function refreshVoiceKey() {
  $('voiceKey').value = '';
  try {
    const r = await window.office.voiceKeyStatus();
    $('voiceKeyState').textContent = r.saved ? '저장된 키가 있습니다 (보이지 않습니다). 바꾸려면 새 키를 넣고 저장하세요.' : '저장된 키가 없습니다.';
  } catch (err) {
    $('voiceKeyState').textContent = cleanError(err);
  }
}

function collectVoice() {
  const sel = $('setVoiceId');
  const opt = sel.options[sel.selectedIndex];
  return {
    enabled: $('setVoiceEnabled').checked,
    speak: $('setVoiceSpeak').checked,
    autoListen: $('setVoiceAutoListen').checked,
    allowPrivate: $('setVoiceAllowPrivate').checked,
    quality: $('setVoiceQuality').value,
    voiceId: sel.value,
    voiceName: opt ? opt.textContent.split(' · ')[0] : '',
    hotkey: $('setVoiceHotkey').value.trim(),
  };
}

$('settings').addEventListener('settings:open', (e) => {
  const s = (e && e.detail) || {};
  const v = s.voice || {};
  $('setVoiceEnabled').checked = !!v.enabled;
  $('setVoiceSpeak').checked = v.speak !== false;
  $('setVoiceAutoListen').checked = v.autoListen !== false;
  $('setVoiceAllowPrivate').checked = !!v.allowPrivate;
  $('setVoiceQuality').value = v.quality || 'fast';
  $('setVoiceHotkey').value = v.hotkey || 'Ctrl+Alt+Space';
  setVoiceOptions([], v.voiceId, v.voiceName);
  $('voiceMsg').textContent = '';
  $('voiceKeyMsg').textContent = '';
  refreshVoiceKey();
});
$('voiceKeySave').addEventListener('click', async () => {
  const key = $('voiceKey').value.trim();
  if (!key) {
    $('voiceKeyMsg').textContent = '키를 붙여 넣어 주세요.';
    return;
  }
  try {
    await window.office.voiceKeySave(key);
    $('voiceKeyMsg').textContent = '저장했습니다.';
  } catch (err) {
    $('voiceKeyMsg').textContent = cleanError(err);
  }
  refreshVoiceKey();
});
$('voiceKeyRemove').addEventListener('click', async () => {
  try {
    await window.office.voiceKeyRemove();
    $('voiceKeyMsg').textContent = '지웠습니다.';
  } catch (err) {
    $('voiceKeyMsg').textContent = cleanError(err);
  }
  refreshVoiceKey();
});
$('voiceLoadVoices').addEventListener('click', async () => {
  $('voiceMsg').textContent = '불러오는 중…';
  try {
    const cur = collectVoice();
    const list = await window.office.voiceVoices();
    setVoiceOptions(list, cur.voiceId, cur.voiceName);
    $('voiceMsg').textContent = `목소리 ${list.length}개를 불러왔습니다. 한국어 목소리가 위에 있습니다.`;
  } catch (err) {
    $('voiceMsg').textContent = cleanError(err);
  }
});
$('voiceTest').addEventListener('click', async () => {
  $('voiceMsg').textContent = '만드는 중…';
  try {
    const audio = await window.office.voiceTest(collectVoice());
    $('voiceMsg').textContent = '🔊 재생 중';
    await playAudio(audio);
    $('voiceMsg').textContent = '';
  } catch (err) {
    $('voiceMsg').textContent = cleanError(err);
  }
});
