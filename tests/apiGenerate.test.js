// api/generate.js (Vercel Function) 보안 분기·정상 응답 단위 테스트.
// OpenAI fetch는 mock으로 가로채 외부 호출 없이 검증한다.
// netlify 3함수(generate/generate-background/result)를 동기 단일 함수로 합치면서
// 보안 게이트(405/403/400/413/502)와 정상 응답 스트리밍(text/plain delta)이 보존됐는지 고정한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/generate.js';
import { FINISH_MARK, splitFinishNotice } from '../src/ai/streamProtocol.js';

function mockRes() {
  return {
    statusCode: null,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
  };
}

// req/res를 만들어 handler를 호출. fetch·env는 호출 단위로 격리(원복).
async function call(req, { fetchImpl, env } = {}) {
  const origFetch = globalThis.fetch;
  const origEnv = {};
  if (env) for (const k of Object.keys(env)) { origEnv[k] = process.env[k]; process.env[k] = env[k]; }
  if (fetchImpl) globalThis.fetch = fetchImpl;
  const res = mockRes();
  try {
    await handler(req, res);
  } finally {
    globalThis.fetch = origFetch;
    if (env) for (const k of Object.keys(env)) {
      if (origEnv[k] === undefined) delete process.env[k]; else process.env[k] = origEnv[k];
    }
  }
  return res;
}

// 스트리밍 응답 캡처용 mock res (status/json + setHeader/write/end)
function mockStreamRes() {
  return {
    statusCode: 200, body: null, written: [], headers: {}, ended: false,
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
    setHeader(k, v) { this.headers[k] = v; },
    write(chunk) { this.written.push(chunk); },
    end() { this.ended = true; },
  };
}

// 라인 배열을 ReadableStream-유사(getReader) SSE 본문으로
function sseBody(lines) {
  const enc = new TextEncoder();
  let i = 0;
  return { getReader() { return { read: async () =>
    i < lines.length ? { done: false, value: enc.encode(lines[i++]) } : { done: true } }; } };
}
const sseOk = (lines) => async () => ({ ok: true, status: 200, body: sseBody(lines), text: async () => '' });

test('GET 등 비-POST는 405', async () => {
  const res = await call({ method: 'GET', headers: {}, body: {} });
  assert.equal(res.statusCode, 405);
});

test('prompt 없으면 400 (keep-warm 빈 요청도 OpenAI 호출 전 차단)', async () => {
  const res = await call({ method: 'POST', headers: {}, body: {} });
  assert.equal(res.statusCode, 400);
});

test('system이 문자열이 아니면 400', async () => {
  const res = await call({ method: 'POST', headers: {}, body: { prompt: 'x', system: 123 } });
  assert.equal(res.statusCode, 400);
});

test('프롬프트 길이 상한 초과는 413', async () => {
  const big = 'a'.repeat(400001);
  const res = await call({ method: 'POST', headers: {}, body: { prompt: big } });
  assert.equal(res.statusCode, 413);
});

test('앱 키 게이트: APP_KEY 설정 + 헤더 없음 → 401', async () => {
  const res = await call(
    { method: 'POST', headers: {}, body: { prompt: 'x' } },
    { env: { APP_KEY: 'sekrit' } },
  );
  assert.equal(res.statusCode, 401);
});

test('앱 키 게이트: APP_KEY 설정 + 올바른 헤더 → 401 아님(다음 검증까지 도달)', async () => {
  // prompt 없는 body로 호출 — 게이트를 통과했다면 400(prompt required)까지 도달한다
  const res = await call(
    { method: 'POST', headers: { 'x-app-key': 'sekrit' }, body: {} },
    { env: { APP_KEY: 'sekrit' } },
  );
  assert.equal(res.statusCode, 400);
});

test('앱 키 게이트: APP_KEY 미설정이면 비강제(헤더 없어도 게이트 통과)', async () => {
  const res = await call(
    { method: 'POST', headers: {}, body: {} },
    { env: { APP_KEY: '' } },
  );
  assert.equal(res.statusCode, 400); // prompt required — 게이트가 아니라 입력 검증에서 막힘
});

test('ALLOWED_ORIGINS 설정 시 비허용 origin은 403', async () => {
  const res = await call(
    { method: 'POST', headers: { origin: 'https://evil.example' }, body: { prompt: 'x' } },
    { env: { ALLOWED_ORIGINS: 'https://ok.example' } }, // 403은 origin에서 막혀 fetch 미도달
  );
  assert.equal(res.statusCode, 403);
});

test('스트리밍: OpenAI SSE delta를 plain-text 청크로 write한다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk([
    'data: {"choices":[{"delta":{"content":"안"}}]}\n',
    'data: {"choices":[{"delta":{"content":"녕하"}}]}\n',
    'data: {"choices":[{"delta":{"content":"세요"}}]}\n',
    'data: [DONE]\n',
  ]);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }
  assert.equal(res.written.join(''), '안녕하세요');
  assert.equal(res.ended, true);
  assert.match(res.headers['Content-Type'] || '', /text\/plain/);
});

test('스트리밍: OpenAI length 종료는 본문 끝 통지로 전달한다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk([
    'data: {"choices":[{"delta":{"content":"잘린"}}]}\n',
    'data: {"choices":[{"delta":{"content":"본문"}}]}\n',
    'data: {"choices":[{"delta":{},"finish_reason":"length"}]}\n',
    'data: [DONE]\n',
  ]);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }

  assert.deepEqual(splitFinishNotice(res.written.join('')), {
    content: '잘린본문',
    finishReason: 'length',
    usage: null,
  });
});

test('OpenAI 요청은 스트리밍 usage 포함 옵션을 보낸다', async () => {
  let sentBody;
  const fetchImpl = async (url, opts) => {
    sentBody = JSON.parse(opts.body);
    return { ok: false, status: 500, text: async () => 'x' };
  };

  await call({ method: 'POST', headers: {}, body: { prompt: 'x' } }, { fetchImpl });

  assert.deepEqual(sentBody.stream_options, { include_usage: true });
});

test('OpenAI 정상 종료도 usage와 실제 모델명을 본문 끝 통지로 전달한다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk([
    'data: {"choices":[{"delta":{"content":"정상본문"}}]}\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n',
    'data: {"choices":[],"usage":{"prompt_tokens":12,"completion_tokens":5,"completion_tokens_details":{"reasoning_tokens":3},"total_tokens":17}}\n',
    'data: [DONE]\n',
  ]);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }

  assert.deepEqual(splitFinishNotice(res.written.join('')), {
    content: '정상본문',
    finishReason: null,
    usage: {
      promptTokens: 12,
      completionTokens: 5,
      reasoningTokens: 3,
      totalTokens: 17,
      model: 'gpt-4.1-mini',
    },
  });
});

test('OpenAI 마지막 usage 줄에 개행이 없어도 종료 시 처리한다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk([
    'data: {"choices":[{"delta":{"content":"본문"}}]}\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n',
    'data: {"choices":[],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}',
  ]);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }

  assert.equal(splitFinishNotice(res.written.join('')).usage?.totalTokens, 6);
});

test('스트리밍: OpenAI stop 종료는 정상 응답 바이트를 바꾸지 않는다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk([
    'data: {"choices":[{"delta":{"content":"정상본문"}}]}\n',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n',
    'data: [DONE]\n',
  ]);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }

  const body = res.written.join('');
  assert.equal(body, '정상본문');
  assert.equal(body.includes(FINISH_MARK), false);
});

test('스트리밍: 정상 호출은 res.json을 쓰지 않는다(스트림만)', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  globalThis.fetch = sseOk(['data: {"choices":[{"delta":{"content":"OK"}}]}\n', 'data: [DONE]\n']);
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }
  assert.equal(res.body, null);          // json() 미사용
  assert.equal(res.written.join(''), 'OK');
});

test('스트리밍: ALLOWED_ORIGINS 허용 origin은 스트림 통과', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch; const origEnv = process.env.ALLOWED_ORIGINS;
  process.env.ALLOWED_ORIGINS = 'https://ok.example';
  globalThis.fetch = sseOk(['data: {"choices":[{"delta":{"content":"통과"}}]}\n', 'data: [DONE]\n']);
  try { await handler({ method: 'POST', headers: { origin: 'https://ok.example' }, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; if (origEnv === undefined) delete process.env.ALLOWED_ORIGINS; else process.env.ALLOWED_ORIGINS = origEnv; }
  assert.equal(res.written.join(''), '통과');
});

test('스트리밍: data 라인이 청크 경계로 쪼개져도 누적·파싱한다', async () => {
  const res = mockStreamRes();
  const orig = globalThis.fetch;
  const enc = new TextEncoder();
  // 한 data: 라인을 청크 경계로 분할(buffer가 미완성 라인을 보존해 다음 청크와 합쳐야 함)
  const chunks = ['data: {"choices":[{"del', 'ta":{"content":"쪼갬"}}]}\n', 'data: [DONE]\n'];
  let i = 0;
  globalThis.fetch = async () => ({
    ok: true, status: 200, text: async () => '',
    body: { getReader: () => ({ read: async () =>
      i < chunks.length ? { done: false, value: enc.encode(chunks[i++]) } : { done: true } }) },
  });
  try { await handler({ method: 'POST', headers: {}, body: { prompt: 'x' } }, res); }
  finally { globalThis.fetch = orig; }
  assert.equal(res.written.join(''), '쪼갬');
});

test('업스트림 401은 API 키 안내를 보내되 앱 키 게이트와 구분하도록 502를 유지한다', async () => {
  const res = await call(
    { method: 'POST', headers: {}, body: { prompt: 'x' } },
    { fetchImpl: async () => ({
      ok: false,
      status: 401,
      text: async () => JSON.stringify({ error: { code: 'invalid_api_key', message: 'Incorrect API key' } }),
    }) },
  );
  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /API 키/);
});

test('업스트림 429 크레딧 소진 본문은 크레딧 안내를 전달한다', async () => {
  const detail = '{"error":{"message":"You have no credits remaining. Add credits to continue using the API at https://platform.openai.com/settings/organization/billing/.","type":"insufficient_quota","param":null,"code":"credit_balance_exhausted"}}';
  const res = await call(
    { method: 'POST', headers: {}, body: { prompt: 'x' } },
    { fetchImpl: async () => ({ ok: false, status: 429, text: async () => detail }) },
  );

  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /크레딧/);
});

test('업스트림 429 속도 제한 본문은 크레딧이 아닌 재시도 안내를 전달한다', async () => {
  const detail = JSON.stringify({ error: { code: 'rate_limit_exceeded', message: 'Too many requests' } });
  const res = await call(
    { method: 'POST', headers: {}, body: { prompt: 'x' } },
    { fetchImpl: async () => ({ ok: false, status: 429, text: async () => detail }) },
  );

  assert.equal(res.statusCode, 502);
  assert.match(res.body.error, /다시 시도/);
  assert.doesNotMatch(res.body.error, /크레딧/);
});

test('generate: 허용 밖 tier는 400', async () => {
  const req = { method: 'POST', headers: {}, body: { prompt: 'p', tier: 'gpt-4-turbo' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

test('generate: 잘못된 타입 maxTokens는 400', async () => {
  const req = { method: 'POST', headers: {}, body: { prompt: 'p', maxTokens: 'many' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

test('generate: 잘못된 타입 temperature는 400', async () => {
  const req = { method: 'POST', headers: {}, body: { prompt: 'p', temperature: 'hot' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

test('generate: 프로토타입 체인 키(toString)는 tier 400', async () => {
  const req = { method: 'POST', headers: {}, body: { prompt: 'p', tier: 'toString' } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

test('generate: 비유한 temperature(Infinity 직접 주입)는 400', async () => {
  const req = { method: 'POST', headers: {}, body: { prompt: 'p', temperature: Infinity } };
  const res = mockRes();
  await handler(req, res);
  assert.equal(res.statusCode, 400);
});

// reasoning 계열(gpt-5*, o1/o3/o4*)은 max_tokens·temperature 커스텀을 지원하지 않는다.
// (max_completion_tokens 필수, temperature는 기본값 고정) — 실측 2026-07-10.
test('generate: reasoning 모델(gpt-5)은 max_completion_tokens·temperature 미전송', async (t) => {
  process.env.AI_MODEL_MAIN = 'gpt-5';
  const orig = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { ok: false, status: 500, text: async () => 'x' }; };
  t.after(() => { globalThis.fetch = orig; delete process.env.AI_MODEL_MAIN; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { prompt: 'p', tier: 'main', maxTokens: 2000, temperature: 0.4 } }, res);
  assert.equal(sent.model, 'gpt-5');
  assert.equal(sent.max_completion_tokens, 6000);
  assert.ok(!('max_tokens' in sent));
  assert.ok(!('temperature' in sent));
});

test('generate: reasoning 예산 3배 확장은 24000에서 캡', async (t) => {
  process.env.AI_MODEL_MAIN = 'gpt-5';
  const orig = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { ok: false, status: 500, text: async () => 'x' }; };
  t.after(() => { globalThis.fetch = orig; delete process.env.AI_MODEL_MAIN; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { prompt: 'p', tier: 'main', maxTokens: 8000 } }, res);
  assert.equal(sent.max_completion_tokens, 24000);
});

test('generate: 비-reasoning 모델은 기존 max_tokens+temperature 유지', async (t) => {
  const orig = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, opts) => { sent = JSON.parse(opts.body); return { ok: false, status: 500, text: async () => 'x' }; };
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { prompt: 'p', maxTokens: 2000, temperature: 0.4 } }, res);
  assert.equal(sent.max_tokens, 2000);
  assert.equal(sent.temperature, 0.4);
  assert.ok(!('max_completion_tokens' in sent));
});

// tier:profile — 프로필 요약 전용 모델 스위치 (env 미설정 시 MAIN 폴백).
// mockRes()는 setHeader가 없어 스트리밍 단계에서 500으로 빠질 수 있으므로
// fetchImpl이 캡처한 sentBody.model로 검증한다(응답 statusCode는 보지 않음).
test('tier:profile은 AI_MODEL_PROFILE 모델 사용', async () => {
  let sentBody = null;
  const fetchImpl = async (url, opts) => { sentBody = JSON.parse(opts.body); return { ok: true, status: 200, body: sseBody([]), text: async () => '' }; };
  await call(
    { method: 'POST', headers: {}, body: { prompt: 'x', tier: 'profile' } },
    { fetchImpl, env: { AI_MODEL_PROFILE: 'model-p', AI_MODEL_MAIN: 'model-m' } },
  );
  assert.equal(sentBody.model, 'model-p');
});

test('tier:profile은 AI_MODEL_PROFILE 미설정 시 AI_MODEL_MAIN 폴백', async () => {
  let sentBody = null;
  const fetchImpl = async (url, opts) => { sentBody = JSON.parse(opts.body); return { ok: true, status: 200, body: sseBody([]), text: async () => '' }; };
  await call(
    { method: 'POST', headers: {}, body: { prompt: 'x', tier: 'profile' } },
    { fetchImpl, env: { AI_MODEL_MAIN: 'model-m' } },
  );
  assert.equal(sentBody.model, 'model-m');
});

test('tier:profile은 이제 유효한 tier(400 아님)', async () => {
  const res = await call(
    { method: 'POST', headers: {}, body: { prompt: 'x', tier: 'profile' } },
    { fetchImpl: sseOk(['data: [DONE]\n']) },
  );
  assert.notEqual(res.statusCode, 400);
});

// Anthropic SSE 형식(줄 단위) — content_block_delta의 text_delta만 본문
const anthropicSse = [
  'event: content_block_delta\n',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"고민중"}}\n',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"안녕"}}\n',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"하세요"}}\n',
  'event: message_stop\ndata: {"type":"message_stop"}\n',
];

function anthropicEnvReq() {
  return { method: 'POST', headers: {}, body: { prompt: 'x', system: '시스템', tier: 'profile', maxTokens: 4000 } };
}

test('anthropic: 접두사 + ANTHROPIC_API_KEY 없음 → 502 JSON', async () => {
  const res = await call(anthropicEnvReq(), { env: { AI_MODEL_PROFILE: 'anthropic:claude-opus-4-8' } });
  assert.equal(res.statusCode, 502);
  assert.ok(res.body.error.includes('ANTHROPIC_API_KEY'));
});

test('anthropic 라우팅: URL·헤더·body 형식(temperature 없음·thinking·top-level system·3배 예산)', async () => {
  // written 누적을 확인하려면 setHeader/write/end를 갖춘 mockStreamRes가 필요 —
  // call()의 mockRes는 이를 갖추지 않아 이 테스트만 수동 fetch/env 격리로 작성한다.
  let sentUrl = null; let sentHeaders = null; let sentBody = null;
  const fetchImpl = async (url, opts) => {
    sentUrl = url; sentHeaders = opts.headers; sentBody = JSON.parse(opts.body);
    return { ok: true, status: 200, body: sseBody(anthropicSse), text: async () => '' };
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  process.env.AI_MODEL_PROFILE = 'anthropic:claude-opus-4-8';
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  const res = mockStreamRes();
  try { await handler(anthropicEnvReq(), res); } finally {
    globalThis.fetch = origFetch;
    delete process.env.AI_MODEL_PROFILE; delete process.env.ANTHROPIC_API_KEY;
  }
  assert.ok(sentUrl.includes('api.anthropic.com/v1/messages'));
  assert.equal(sentHeaders['x-api-key'], 'sk-ant-test');
  assert.equal(sentHeaders['anthropic-version'], '2023-06-01');
  assert.equal(sentBody.model, 'claude-opus-4-8', '접두사 제거된 모델명');
  assert.equal(sentBody.temperature, undefined, 'temperature 미전송(Opus 4.8 400 거부)');
  assert.deepEqual(sentBody.thinking, { type: 'adaptive' });
  assert.equal(sentBody.stream_options, undefined, 'Anthropic 요청에는 OpenAI 전용 옵션 미전송');
  assert.equal(sentBody.system, '시스템', 'system은 top-level');
  assert.equal(sentBody.max_tokens, 12000, '4000×3 (상한 24000)');
  assert.equal(res.written.join(''), '안녕하세요', 'text_delta만 스트림, thinking_delta 무시');
});

test('Anthropic의 분할 usage를 합쳐 정상 종료 통지로 전달한다', async () => {
  const origFetch = globalThis.fetch;
  process.env.AI_MODEL_PROFILE = 'anthropic:claude-opus-4-8';
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
  globalThis.fetch = sseOk([
    'data: {"type":"message_start","message":{"usage":{"input_tokens":30}}}\n',
    'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"본문"}}\n',
    'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":9}}\n',
  ]);
  const res = mockStreamRes();
  try { await handler(anthropicEnvReq(), res); } finally {
    globalThis.fetch = origFetch;
    delete process.env.AI_MODEL_PROFILE; delete process.env.ANTHROPIC_API_KEY;
  }

  assert.deepEqual(splitFinishNotice(res.written.join('')).usage, {
    promptTokens: 30,
    completionTokens: 9,
    reasoningTokens: 0,
    totalTokens: 39,
    model: 'claude-opus-4-8',
  });
});

test('접두사 없으면 기존 OpenAI 경로 그대로(회귀)', async () => {
  let sentUrl = null;
  const fetchImpl = async (url, opts) => { sentUrl = url; return { ok: true, status: 200, body: sseBody([]), text: async () => '' }; };
  await call(anthropicEnvReq(), { fetchImpl, env: { AI_MODEL_PROFILE: 'gpt-4.1' } });
  assert.ok(sentUrl.includes('api.openai.com'));
});
