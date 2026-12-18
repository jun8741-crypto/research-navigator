import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/scholar.js';

function mockRes() {
  return {
    statusCode: 200, body: null,
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; return this; },
  };
}

test('scholar: POST 아니면 405', async () => {
  const res = mockRes();
  await handler({ method: 'GET', headers: {} }, res);
  assert.equal(res.statusCode, 405);
});

test('scholar: query 없으면 400', async () => {
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test('scholar: 앱 키 게이트 - APP_KEY 설정 + 헤더 없음 → 401', async (t) => {
  process.env.APP_KEY = 'sekrit';
  t.after(() => { delete process.env.APP_KEY; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 401);
});

test('scholar: 앱 키 게이트 - APP_KEY 설정 + 올바른 헤더 → 401 아님(다음 검증까지 도달)', async (t) => {
  process.env.APP_KEY = 'sekrit';
  t.after(() => { delete process.env.APP_KEY; });
  const res = mockRes();
  // query 없는 body로 호출 — 게이트를 통과했다면 400(query required)까지 도달한다
  await handler({ method: 'POST', headers: { 'x-app-key': 'sekrit' }, body: {} }, res);
  assert.equal(res.statusCode, 400);
});

test('scholar: 정상 응답을 papers로 정리해 반환', async (t) => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ data: [{ title: 'T1', abstract: 'A1', year: 2024, citationCount: 10, url: 'https://x' }] }),
  });
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'TEM denoising', limit: 5 } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.papers.length, 1);
  assert.equal(res.body.papers[0].title, 'T1');
});

test('scholar: Semantic Scholar API 키가 설정되면 x-api-key 헤더로 전송', async (t) => {
  const orig = globalThis.fetch;
  const origKey = process.env.SEMANTIC_SCHOLAR_API_KEY;
  process.env.SEMANTIC_SCHOLAR_API_KEY = 'test-semantic-scholar-key';
  let fetchOptions;
  globalThis.fetch = async (_url, options) => {
    fetchOptions = options;
    return { ok: true, json: async () => ({ data: [] }) };
  };
  t.after(() => {
    globalThis.fetch = orig;
    if (origKey === undefined) delete process.env.SEMANTIC_SCHOLAR_API_KEY;
    else process.env.SEMANTIC_SCHOLAR_API_KEY = origKey;
  });

  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(fetchOptions.headers?.['x-api-key'], 'test-semantic-scholar-key');
});

test('scholar: Semantic Scholar API 키가 없으면 인증 헤더를 보내지 않음', async (t) => {
  const orig = globalThis.fetch;
  const origKey = process.env.SEMANTIC_SCHOLAR_API_KEY;
  delete process.env.SEMANTIC_SCHOLAR_API_KEY;
  let fetchOptions;
  globalThis.fetch = async (_url, options) => {
    fetchOptions = options;
    return { ok: true, json: async () => ({ data: [] }) };
  };
  t.after(() => {
    globalThis.fetch = orig;
    if (origKey === undefined) delete process.env.SEMANTIC_SCHOLAR_API_KEY;
    else process.env.SEMANTIC_SCHOLAR_API_KEY = origKey;
  });

  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(fetchOptions.headers?.['x-api-key'], undefined);
});

test('scholar: 업스트림 비-2xx → 502 JSON', async (t) => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 429, text: async () => 'rate' });
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 502);
});

test('scholar: ALLOWED_ORIGINS 설정 시 허용 밖 origin은 403', async (t) => {
  process.env.ALLOWED_ORIGINS = 'https://ok.example';
  t.after(() => { delete process.env.ALLOWED_ORIGINS; });
  const res = mockRes();
  await handler({ method: 'POST', headers: { origin: 'https://evil.example' }, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 403);
});

test('scholar: 500자 초과 query는 413', async () => {
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'q'.repeat(501) } }, res);
  assert.equal(res.statusCode, 413);
});

test('scholar: 업스트림 1차 실패 후 2차 성공하면 200(1회 재시도)', async (t) => {
  const orig = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return { ok: false, status: 502, text: async () => 'error' };
    }
    return {
      ok: true,
      json: async () => ({
        data: [{ title: 'T_retry', abstract: 'A_retry', year: 2024, citationCount: 5, url: 'https://retry' }],
      }),
    };
  };
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'retry test' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls, 2);
  assert.equal(res.body.papers.length, 1);
  assert.equal(res.body.papers[0].title, 'T_retry');
});

test('scholar: 429의 Retry-After 0을 존중해 즉시 재시도 후 200 반환', async (t) => {
  const orig = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 429,
        // 고정 대기였다면 테스트가 그만큼 느려지므로 0으로 즉시 재시도를 검증한다.
        headers: { get: (name) => name.toLowerCase() === 'retry-after' ? '0' : null },
        text: async () => 'rate',
      };
    }
    return { ok: true, json: async () => ({ data: [] }) };
  };
  t.after(() => { globalThis.fetch = orig; });

  const res = mockRes();
  const startedAt = Date.now();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  const elapsedMs = Date.now() - startedAt;

  assert.equal(res.statusCode, 200);
  assert.equal(calls, 2);
  assert.ok(elapsedMs < 300, `Retry-After 0인데 ${elapsedMs}ms 대기함`);
});

test('scholar: 큰 Retry-After 값은 재시도 대기 3000ms로 제한', async (t) => {
  const origFetch = globalThis.fetch;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const delays = [];
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) {
      return {
        ok: false,
        status: 429,
        headers: { get: (name) => name.toLowerCase() === 'retry-after' ? '3600' : null },
        text: async () => 'rate',
      };
    }
    return { ok: true, json: async () => ({ data: [] }) };
  };
  globalThis.setTimeout = (callback, delay) => {
    delays.push(delay);
    queueMicrotask(callback);
    return Symbol('timer');
  };
  globalThis.clearTimeout = () => {};
  t.after(() => {
    globalThis.fetch = origFetch;
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  });

  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(calls, 2);
  assert.deepEqual(delays, [8000, 3000, 8000]);
});

test('scholar: 업스트림 1차·2차 모두 실패하면 502', async (t) => {
  const orig = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: false, status: 502, text: async () => 'error' };
  };
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 502);
  assert.equal(calls, 2);
});

test('scholar: 1차 fetch 예외(throw) 후 2차 성공하면 200(예외도 재시도)', async (t) => {
  const orig = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (calls === 1) { const e = new Error('boom'); e.name = 'AbortError'; throw e; }
    return { ok: true, json: async () => ({ data: [] }) };
  };
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls, 2);
});

test('scholar: 양쪽 시도 모두 예외면 502 (재시도는 1회뿐)', async (t) => {
  const orig = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error('down'); };
  t.after(() => { globalThis.fetch = orig; });
  const res = mockRes();
  await handler({ method: 'POST', headers: {}, body: { query: 'x' } }, res);
  assert.equal(res.statusCode, 502);
  assert.equal(calls, 2);
});
