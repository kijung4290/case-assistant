// AI 연결 방식: Claude 구독(기본)·API 키, ChatGPT 구독·OpenAI API(Codex), Google 계정·Gemini API(Gemini CLI).
// Claude 쪽(subscription·anthropic·compatible)은 엔진이 Claude Code 그대로라 넘기는 환경 변수와 모델 이름만 바뀐다.
// codex·gemini 쪽은 engines.cjs가 그 CLI를 돌리고 화면에는 같은 사건으로 보낸다(구글 캘린더·시트 커넥터는 없음).
// - API 키는 Windows 자격 증명 관리자에 연결 방식별로 둔다(credential-store.cjs). 설정 파일·기록에는 남기지 않는다.
// - 다른 회사 모델은 각 회사가 공개한 'Anthropic 호환 주소'로 붙는다(ANTHROPIC_BASE_URL + ANTHROPIC_AUTH_TOKEN).
'use strict';

/** 연결 방식 목록 (화면에 보이는 순서). models는 예시일 뿐, 사용자가 직접 적을 수 있다 */
const PROVIDERS = [
  {
    id: 'subscription',
    label: 'Claude 구독 (기본 · 추가 요금 없음)',
    kind: 'subscription',
    hint: '이 PC에 로그인된 Claude Pro/Max 구독으로 실행합니다.',
  },
  {
    id: 'anthropic',
    label: 'Anthropic API 키 (Claude · 사용량 요금)',
    kind: 'anthropic',
    models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'],
    keyUrl: 'https://console.anthropic.com/settings/keys',
    hint: 'console.anthropic.com에서 만든 API 키. 쓴 만큼 요금이 나갑니다.',
  },
  {
    id: 'upstage',
    label: 'Upstage Solar API 키 (국내 회사 · 사용량 요금)',
    kind: 'compatible',
    baseUrl: 'https://api.upstage.ai',
    models: ['solar-pro4', 'solar-mini-4'],
    keyUrl: 'https://console.upstage.ai/api-keys',
    modelsUrl: 'https://console.upstage.ai/docs/models',
    hint: '국내 회사 업스테이지의 Solar 모델. 크레딧(결제 수단)을 등록해야 하고 쓴 만큼 요금이 나갑니다. 이름에 contributor가 붙은 모델은 요청 내용을 1년 보관하고 학습에 쓰므로 고르지 마세요. 구글 캘린더·시트 비서는 쓸 수 없습니다.',
    // Upstage 공식 Claude Code 연결 스크립트(console.upstage.ai/claude-solar.sh)와 같은 값: 문맥 256K·출력 128K, 긴 응답 대기
    env: {
      API_TIMEOUT_MS: '600000',
      CLAUDE_STREAM_IDLE_TIMEOUT_MS: '600000',
      CLAUDE_CODE_AUTO_COMPACT_WINDOW: '262144',
      CLAUDE_CODE_MAX_OUTPUT_TOKENS: '131072',
      // 앱 도구(mcp__office__*)를 처음부터 모두 싣는다. 기본값(도구 검색)은 도구를 숨겨 두고 Claude 전용 방식으로 찾게 해
      // 다른 회사 모델이 실적·차량일지 도구를 못 볼 수 있다
      ENABLE_TOOL_SEARCH: 'false',
    },
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (GPT·Gemini·Claude 등 여러 모델)',
    kind: 'compatible',
    baseUrl: 'https://openrouter.ai/api',
    models: ['anthropic/claude-sonnet-5.5', 'openai/gpt-5', 'google/gemini-2.5-pro'],
    keyUrl: 'https://openrouter.ai/keys',
    modelsUrl: 'https://openrouter.ai/models',
    hint: '한 키로 여러 회사 모델을 씁니다. 모델 이름은 openrouter.ai/models에서 복사하세요.',
  },
  {
    id: 'zai',
    label: 'Z.ai GLM',
    kind: 'compatible',
    baseUrl: 'https://api.z.ai/api/anthropic',
    models: ['glm-4.6'],
    keyUrl: 'https://z.ai/manage-apikey/apikey-list',
    hint: 'GLM 모델. 해외(중국) 업체라 개인정보가 들어가는 업무는 기관 기준을 꼭 확인하세요.',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    kind: 'compatible',
    baseUrl: 'https://api.deepseek.com/anthropic',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    hint: '해외(중국) 업체라 개인정보가 들어가는 업무는 기관 기준을 꼭 확인하세요.',
  },
  {
    id: 'moonshot',
    label: 'Moonshot Kimi',
    kind: 'compatible',
    baseUrl: 'https://api.moonshot.ai/anthropic',
    models: ['kimi-k2-turbo-preview'],
    keyUrl: 'https://platform.moonshot.ai/console/api-keys',
    hint: '해외(중국) 업체라 개인정보가 들어가는 업무는 기관 기준을 꼭 확인하세요.',
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT 구독 (Codex · 추가 요금 없음)',
    kind: 'codex',
    auth: 'login',
    models: ['gpt-5.5', 'gpt-5.4'],
    hint: '이 PC에 ChatGPT 계정으로 로그인된 Codex CLI(codex login)로 실행합니다. 모델은 비우면 Codex 기본값. 구글 캘린더·시트 비서는 쓸 수 없습니다.',
  },
  {
    id: 'openai',
    label: 'OpenAI API 키 (GPT · 사용량 요금)',
    kind: 'codex',
    auth: 'key',
    models: ['gpt-5.5', 'gpt-5.4', 'gpt-5.4-mini'],
    keyUrl: 'https://platform.openai.com/api-keys',
    modelsUrl: 'https://platform.openai.com/docs/models',
    hint: 'OpenAI API 키로 Codex CLI를 실행합니다. 쓴 만큼 요금이 나갑니다. 구글 캘린더·시트 비서는 쓸 수 없습니다.',
  },
  {
    id: 'gemini-login',
    label: 'Gemini · Google 계정 로그인 (Gemini CLI)',
    kind: 'gemini',
    auth: 'login',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    hint: '이 PC에서 Gemini CLI에 로그인한 Google 계정으로 실행합니다. 무료 개인용(Gemini Code Assist)은 Google이 지원을 끝내 안 될 수 있으니 [연결 시험]으로 확인하세요. 구글 캘린더·시트 비서는 쓸 수 없습니다.',
  },
  {
    id: 'gemini',
    label: 'Gemini API 키 (Google AI Studio)',
    kind: 'gemini',
    auth: 'key',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
    keyUrl: 'https://aistudio.google.com/app/apikey',
    modelsUrl: 'https://ai.google.dev/gemini-api/docs/models',
    hint: 'Google AI Studio의 API 키로 Gemini CLI를 실행합니다(무료 한도 뒤에는 요금). 구글 캘린더·시트 비서는 쓸 수 없습니다.',
  },
  {
    id: 'custom',
    label: '직접 입력 (Anthropic 호환 주소 · LiteLLM 등)',
    kind: 'compatible',
    hint: 'Anthropic 메시지 API와 같은 형식을 받는 주소. 예: LiteLLM 프록시 http://127.0.0.1:4000',
  },
];
const IDS = PROVIDERS.map((p) => p.id);
const SUBSCRIPTION_MODELS = ['', 'opus', 'sonnet', 'haiku'];
const MODEL_RE = /^[\w.:/@+-]{1,100}$/;

const providerOf = (id) => PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];
const credentialName = (id) => `사례관리비서실-ai-${id}`;

/** 주소 검사: https만, 내 PC(localhost·127.0.0.1)만 http 허용 */
function validBaseUrl(u) {
  try {
    const url = new URL(String(u || ''));
    if (url.username || url.password) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

/** 저장된 값 정리 (모르는 값은 구독으로) */
function normalizeAi(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const provider = IDS.includes(r.provider) ? r.provider : 'subscription';
  const clean = (v) => (typeof v === 'string' && MODEL_RE.test(v.trim()) ? v.trim() : '');
  const baseUrl = typeof r.baseUrl === 'string' && validBaseUrl(r.baseUrl.trim()) ? r.baseUrl.trim().replace(/\/+$/, '') : '';
  return { provider, model: clean(r.model), fastModel: clean(r.fastModel), baseUrl };
}

/** 저장 전 검사: 고칠 점 목록 (빈 배열이면 통과) */
function checkAi(ai) {
  const p = providerOf(ai.provider);
  const errors = [];
  if ((p.kind === 'anthropic' || p.kind === 'compatible') && !ai.model) errors.push('AI 연결: 모델 이름을 적어 주세요 (예: ' + ((p.models && p.models[0]) || 'model-name') + ')');
  if (p.id === 'custom' && !ai.baseUrl) errors.push('AI 연결: 주소는 https:// 로 시작해야 합니다 (내 PC는 http://127.0.0.1 허용)');
  return errors;
}

const baseUrlOf = (ai) => (ai.provider === 'custom' ? ai.baseUrl : providerOf(ai.provider).baseUrl || '');

// Claude Code가 읽는 인증·모델 환경 변수. 이 PC의 다른 설정이 섞이지 않도록 매번 모두 지우고 다시 넣는다
const CLEARED = [
  'OPENAI_API_KEY', 'CODEX_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_USE_VERTEXAI',
  'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL', 'ANTHROPIC_MODEL', 'ANTHROPIC_SMALL_FAST_MODEL',
  'ANTHROPIC_DEFAULT_OPUS_MODEL', 'ANTHROPIC_DEFAULT_SONNET_MODEL', 'ANTHROPIC_DEFAULT_HAIKU_MODEL',
  'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_SUBAGENT_MODEL',
];

/**
 * claude -p 에 넘길 환경 변수.
 * @param {object} baseEnv process.env
 * @param {{provider, model, fastModel, baseUrl}} ai normalizeAi 값
 * @param {string} key API 키 (구독이면 무시)
 */
function buildEnv(baseEnv, ai, key) {
  const env = { ...baseEnv };
  for (const k of CLEARED) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE;
  const p = providerOf(ai.provider);
  if (p.kind === 'subscription') return env; // API 키가 없어야 구독 한도로 실행된다
  if (p.kind === 'codex' || p.kind === 'gemini') {
    if (p.auth === 'login') return env; // 그 CLI의 로그인을 쓴다 (키 변수는 모두 뺀 상태)
    if (!key) throw new Error('API 키가 없습니다. 설정 → AI 연결에서 키를 저장해 주세요.');
    if (p.kind === 'codex') {
      env.CODEX_API_KEY = key; // codex exec가 읽는 키
      env.OPENAI_API_KEY = key;
    } else env.GEMINI_API_KEY = key;
    return env;
  }
  if (!key) throw new Error('API 키가 없습니다. 설정 → AI 연결에서 키를 저장해 주세요.');
  if (p.kind === 'anthropic') {
    env.ANTHROPIC_API_KEY = key;
  } else {
    env.ANTHROPIC_BASE_URL = baseUrlOf(ai);
    env.ANTHROPIC_AUTH_TOKEN = key;
    env.ANTHROPIC_API_KEY = ''; // 비워 두지 않으면 Anthropic 서버 인증으로 돌아가는 경우가 있다(OpenRouter 안내)
    env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
    Object.assign(env, p.env); // 그 회사 모델에 맞는 한도·대기 시간 (없으면 Claude Code 기본값)
  }
  // 하위 작업·빠른 작업도 같은 회사 모델로 (Claude 이름이 다른 회사로 가지 않게)
  const fast = ai.fastModel || ai.model;
  env.ANTHROPIC_MODEL = ai.model;
  env.ANTHROPIC_DEFAULT_OPUS_MODEL = ai.model;
  env.ANTHROPIC_DEFAULT_SONNET_MODEL = ai.model;
  env.ANTHROPIC_DEFAULT_HAIKU_MODEL = fast;
  env.ANTHROPIC_SMALL_FAST_MODEL = fast;
  return env;
}

/** --model 인자: 구독은 opus·sonnet·haiku(또는 기본), API는 설정한 모델 이름 */
function modelArg(ai, chosen) {
  if (providerOf(ai.provider).kind === 'subscription') return SUBSCRIPTION_MODELS.includes(chosen) ? chosen : '';
  if (['codex', 'gemini'].includes(providerOf(ai.provider).kind)) return ai.model; // 비면 그 CLI 기본값
  return ai.model;
}

/** 연결 시험용 요청 (Claude Code가 보내는 것과 같은 주소·인증 방식) */
function testRequest(ai, key) {
  const p = providerOf(ai.provider);
  if (p.kind === 'subscription' || p.auth === 'login') return null;
  if (p.id === 'openai') return { url: 'https://api.openai.com/v1/models', init: { method: 'GET', headers: { authorization: `Bearer ${key}` } } };
  if (p.id === 'gemini') return { url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', init: { method: 'GET', headers: { 'x-goog-api-key': key } } };
  const base = p.kind === 'anthropic' ? 'https://api.anthropic.com' : baseUrlOf(ai);
  const headers = { 'content-type': 'application/json', 'anthropic-version': '2023-06-01' };
  if (p.kind === 'anthropic') headers['x-api-key'] = key;
  else headers.authorization = `Bearer ${key}`;
  return {
    url: `${base.replace(/\/+$/, '')}/v1/messages`,
    init: { method: 'POST', headers, body: JSON.stringify({ model: ai.model, max_tokens: 16, messages: [{ role: 'user', content: '연결 시험입니다. "확인"이라고만 답해 주세요.' }] }) },
  };
}

/** 화면에 보여 줄 목록 (키는 넣지 않는다) */
// 화면 목록 순서: 구독(로그인) 먼저, 그다음 API 키
const SCREEN_ORDER = ['subscription', 'chatgpt', 'gemini-login', 'anthropic', 'openai', 'gemini', 'upstage', 'openrouter', 'zai', 'deepseek', 'moonshot', 'custom'];

function publicProviders() {
  return [...PROVIDERS].sort((x, y) => SCREEN_ORDER.indexOf(x.id) - SCREEN_ORDER.indexOf(y.id)).map(({ id, label, kind, auth, models, keyUrl, modelsUrl, hint, baseUrl }) => ({
    id, label, kind, needsKey: !(kind === 'subscription' || auth === 'login'), models: models || [], keyUrl: keyUrl || '', modelsUrl: modelsUrl || '', hint, baseUrl: baseUrl || '',
  }));
}

module.exports = { PROVIDERS, SUBSCRIPTION_MODELS, providerOf, credentialName, normalizeAi, checkAi, buildEnv, modelArg, testRequest, publicProviders, validBaseUrl };
