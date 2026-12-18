import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppKeyFetch } from '../src/net/appKeyFetch.js';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  };
}

function createFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return responses[calls.length - 1];
  };
  return { fetchImpl, calls };
}

function createPrompt(...answers) {
  const calls = [];
  const promptFn = (message) => {
    calls.push(message);
    return answers[calls.length - 1];
  };
  return { promptFn, calls };
}

test('200 응답이면 패스코드를 묻지 않고 원래 응답을 반환한다', async () => {
  const response = { status: 200 };
  const { fetchImpl } = createFetch([response]);
  const prompt = createPrompt('unused');
  const { apiFetch } = createAppKeyFetch({
    fetchImpl,
    storage: createStorage(),
    promptFn: prompt.promptFn,
  });

  const result = await apiFetch('/api/generate', { prompt: 'hello' });

  assert.strictEqual(result, response);
  assert.equal(prompt.calls.length, 0);
});

test('저장된 키가 없으면 빈 x-app-key 헤더를 보낸다', async () => {
  const request = createFetch([{ status: 200 }]);
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage: createStorage(),
    promptFn: createPrompt().promptFn,
  });

  await apiFetch('/api/generate', {});

  assert.equal(request.calls[0].init.headers['x-app-key'], '');
});

test('저장된 키가 있으면 묻지 않고 그 키를 헤더로 보낸다', async () => {
  const request = createFetch([{ status: 200 }]);
  const prompt = createPrompt('unused');
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage: createStorage({ app_key: 'saved-key' }),
    promptFn: prompt.promptFn,
  });

  await apiFetch('/api/generate', {});

  assert.equal(request.calls[0].init.headers['x-app-key'], 'saved-key');
  assert.equal(prompt.calls.length, 0);
});

test('401 뒤 입력에 성공하면 저장하고 입력값으로 한 번 재시도한다', async () => {
  const firstResponse = { status: 401 };
  const secondResponse = { status: 200 };
  const request = createFetch([firstResponse, secondResponse]);
  const storage = createStorage();
  const prompt = createPrompt('new-key');
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage,
    promptFn: prompt.promptFn,
  });

  const result = await apiFetch('/api/generate', {});

  assert.strictEqual(result, secondResponse);
  assert.equal(prompt.calls.length, 1);
  assert.equal(prompt.calls[0], '접근 패스코드를 입력하세요');
  assert.equal(request.calls[1].init.headers['x-app-key'], 'new-key');
  assert.equal(storage.getItem('app_key'), 'new-key');
});

test('재시도도 401이면 두 번째 응답을 반환하고 더 시도하지 않는다', async () => {
  const firstResponse = { status: 401 };
  const secondResponse = { status: 401 };
  const request = createFetch([firstResponse, secondResponse]);
  const storage = createStorage();
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage,
    promptFn: createPrompt('wrong-key').promptFn,
  });

  const result = await apiFetch('/api/generate', {});

  assert.strictEqual(result, secondResponse);
  assert.equal(request.calls.length, 2);
  assert.equal(storage.getItem('app_key'), null);
});

test('401 뒤 입력을 취소하면 원래 응답을 반환하고 거절 상태를 남긴다', async () => {
  const response = { status: 401 };
  const request = createFetch([response]);
  const storage = createStorage();
  const { apiFetch, isDeclined } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage,
    promptFn: createPrompt(null).promptFn,
  });

  const result = await apiFetch('/api/generate', {});

  assert.strictEqual(result, response);
  assert.equal(isDeclined(), true);
  assert.equal(storage.getItem('app_key'), null);
});

test('공백만 입력하면 취소와 동일하게 처리한다', async () => {
  const response = { status: 401 };
  const request = createFetch([response]);
  const storage = createStorage();
  const { apiFetch, isDeclined } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage,
    promptFn: createPrompt('   ').promptFn,
  });

  const result = await apiFetch('/api/generate', {});

  assert.strictEqual(result, response);
  assert.equal(isDeclined(), true);
  assert.equal(storage.getItem('app_key'), null);
});

test('입력값 앞뒤 공백을 제거해 저장하고 전송한다', async () => {
  const request = createFetch([{ status: 401 }, { status: 200 }]);
  const storage = createStorage();
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage,
    promptFn: createPrompt('  trimmed-key  ').promptFn,
  });

  await apiFetch('/api/generate', {});

  assert.equal(storage.getItem('app_key'), 'trimmed-key');
  assert.equal(request.calls[1].init.headers['x-app-key'], 'trimmed-key');
});

test('입력 취소 뒤 다음 401에서는 다시 묻지 않는다', async () => {
  const firstResponse = { status: 401 };
  const secondResponse = { status: 401 };
  const request = createFetch([firstResponse, secondResponse]);
  const prompt = createPrompt(null, 'should-not-be-used');
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage: createStorage(),
    promptFn: prompt.promptFn,
  });

  await apiFetch('/api/scholar', {});
  const secondResult = await apiFetch('/api/generate', {});

  assert.strictEqual(secondResult, secondResponse);
  assert.equal(request.calls.length, 2);
  assert.equal(prompt.calls.length, 1);
});

test('401을 받으면 저장돼 있던 틀린 키를 지운다', async () => {
  const storage = createStorage({ app_key: 'wrong-key' });
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: createFetch([{ status: 401 }]).fetchImpl,
    storage,
    promptFn: createPrompt(null).promptFn,
  });

  await apiFetch('/api/generate', {});

  assert.equal(storage.getItem('app_key'), null);
});

test('거절 상태는 팩토리 인스턴스마다 격리된다', async () => {
  const first = createAppKeyFetch({
    fetchImpl: createFetch([{ status: 401 }]).fetchImpl,
    storage: createStorage(),
    promptFn: createPrompt(null).promptFn,
  });
  const second = createAppKeyFetch({
    fetchImpl: createFetch([{ status: 200 }]).fetchImpl,
    storage: createStorage(),
    promptFn: createPrompt().promptFn,
  });

  await first.apiFetch('/api/generate', {});

  assert.equal(first.isDeclined(), true);
  assert.equal(second.isDeclined(), false);
});

test('POST JSON 요청 형식을 보존한다', async () => {
  const request = createFetch([{ status: 200 }]);
  const body = { query: 'TEM', limit: 5 };
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: request.fetchImpl,
    storage: createStorage(),
    promptFn: createPrompt().promptFn,
  });

  await apiFetch('/api/scholar', body);

  assert.equal(request.calls[0].url, '/api/scholar');
  assert.equal(request.calls[0].init.method, 'POST');
  assert.equal(request.calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(request.calls[0].init.body, '{"query":"TEM","limit":5}');
});

test('상태코드 판정 중 응답 본문에 접근하지 않는다', async () => {
  const response = {
    status: 200,
    get body() { throw new Error('본문에 접근하면 안 됨'); },
    json() { throw new Error('본문에 접근하면 안 됨'); },
    text() { throw new Error('본문에 접근하면 안 됨'); },
  };
  const { apiFetch } = createAppKeyFetch({
    fetchImpl: createFetch([response]).fetchImpl,
    storage: createStorage(),
    promptFn: createPrompt().promptFn,
  });

  const result = await apiFetch('/api/generate', {});

  assert.strictEqual(result, response);
});
