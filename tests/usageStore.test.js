import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createUsageStore, formatUsageSummary } from '../src/ai/usageStore.js';

class MemoryStorage {
  constructor(initial = {}) { this.values = new Map(Object.entries(initial)); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const usage = (promptTokens, completionTokens, reasoningTokens = 0) => ({
  promptTokens,
  completionTokens,
  reasoningTokens,
  totalTokens: promptTokens + completionTokens,
});

test('record는 오늘과 모델별 토큰·호출 수를 누적한다', () => {
  const storage = new MemoryStorage();
  const store = createUsageStore({ storage, today: () => '2026-08-04' });

  store.record(usage(10, 5, 3), 'gpt-5');
  store.record(usage(4, 2), 'gpt-5');
  store.record(usage(7, 1), 'claude');

  assert.deepEqual(store.summary().today, {
    calls: 3,
    promptTokens: 21,
    completionTokens: 8,
    reasoningTokens: 3,
    totalTokens: 29,
    byModel: {
      'gpt-5': { calls: 2, promptTokens: 14, completionTokens: 7, reasoningTokens: 3, totalTokens: 21 },
      claude: { calls: 1, promptTokens: 7, completionTokens: 1, reasoningTokens: 0, totalTokens: 8 },
    },
  });
});

test('summary total은 저장된 모든 날짜와 모델별 합계를 합친다', () => {
  const storage = new MemoryStorage();
  let date = '2026-08-03';
  const store = createUsageStore({ storage, today: () => date });
  store.record(usage(3, 2), 'gpt-5');
  date = '2026-08-04';
  store.record(usage(8, 4, 2), 'gpt-5');

  assert.deepEqual(store.summary().total, {
    calls: 2,
    promptTokens: 11,
    completionTokens: 6,
    reasoningTokens: 2,
    totalTokens: 17,
    byModel: {
      'gpt-5': { calls: 2, promptTokens: 11, completionTokens: 6, reasoningTokens: 2, totalTokens: 17 },
    },
  });
});

test('usage가 없거나 모든 값이 0이면 저장하거나 호출 수를 늘리지 않는다', () => {
  const storage = new MemoryStorage();
  const store = createUsageStore({ storage, today: () => '2026-08-04' });

  store.record(null, 'gpt-5');
  store.record(usage(0, 0), 'gpt-5');

  assert.equal(storage.getItem('ai_usage_db'), null);
  assert.equal(store.summary().today.calls, 0);
});

test('깨진 JSON과 숫자가 아닌 저장값은 예외 없이 빈 상태에서 복구한다', () => {
  const storage = new MemoryStorage({ ai_usage_db: '{broken' });
  const store = createUsageStore({ storage, today: () => '2026-08-04' });

  assert.doesNotThrow(() => store.summary());
  store.record({ promptTokens: 'bad', completionTokens: 2, reasoningTokens: NaN, totalTokens: undefined }, '');
  assert.equal(store.summary().today.completionTokens, 2);
  assert.equal(store.summary().today.totalTokens, 2);
});

test('record할 때 최근 60개 날짜만 남긴다', () => {
  const days = {};
  for (let day = 1; day <= 60; day += 1) {
    const key = `2026-06-${String(day).padStart(2, '0')}`;
    days[key] = { calls: 1, promptTokens: 1, completionTokens: 0, reasoningTokens: 0, totalTokens: 1, byModel: {} };
  }
  const storage = new MemoryStorage({ ai_usage_db: JSON.stringify({ days }) });
  const store = createUsageStore({ storage, today: () => '2026-08-04' });

  store.record(usage(1, 1), 'gpt-5');

  const saved = JSON.parse(storage.getItem('ai_usage_db'));
  assert.equal(Object.keys(saved.days).length, 60);
  assert.ok(saved.days['2026-08-04']);
  assert.equal(saved.days['2026-06-01'], undefined);
});

test('reset은 저장 상태를 지우고 빈 요약을 반환한다', () => {
  const storage = new MemoryStorage();
  const store = createUsageStore({ storage, today: () => '2026-08-04' });
  store.record(usage(2, 1), 'gpt-5');

  store.reset();

  assert.equal(storage.getItem('ai_usage_db'), null);
  assert.equal(store.summary().total.totalTokens, 0);
});

test('사이드바 문구는 오늘·추론·누적 토큰을 천 단위로 표시한다', () => {
  assert.equal(formatUsageSummary({
    today: { totalTokens: 12345, reasoningTokens: 3210 },
    total: { totalTokens: 98765 },
  }), '오늘 토큰 12,345 (추론 3,210) · 누적 98,765');
});

test('오늘 토큰이 0이면 빈 문자열로 숨긴다', () => {
  assert.equal(formatUsageSummary({
    today: { totalTokens: 0, reasoningTokens: 0 },
    total: { totalTokens: 100 },
  }), '');
});

test('특수 모델명도 프로토타입을 오염시키지 않고 자체 모델 키로 저장한다', () => {
  const storage = new MemoryStorage();
  const store = createUsageStore({ storage, today: () => '2026-08-04' });
  let prototypePolluted = false;

  try {
    store.record(usage(3, 1), '__proto__');
    prototypePolluted = Object.hasOwn(Object.prototype, 'calls');
  } finally {
    for (const key of ['calls', 'promptTokens', 'completionTokens', 'reasoningTokens', 'totalTokens']) {
      delete Object.prototype[key];
    }
  }

  const saved = JSON.parse(storage.getItem('ai_usage_db'));
  assert.equal(prototypePolluted, false);
  assert.deepEqual(saved.days['2026-08-04'].byModel.__proto__, {
    calls: 1,
    promptTokens: 3,
    completionTokens: 1,
    reasoningTokens: 0,
    totalTokens: 4,
  });
});
